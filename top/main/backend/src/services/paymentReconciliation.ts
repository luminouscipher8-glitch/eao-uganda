import { Prisma, PaymentStatus } from '@prisma/client';
import { prisma } from '../utils/prismaClient.js';
import type { PesapalTransactionStatus } from './pesapalStatus.js';

/** Persist the provider transition and its fulfillment together, so a retry can repair
 * older partial records and concurrent IPN/poll requests cannot lose fulfillment. */
export async function reconcilePayment(paymentId: string, status: PesapalTransactionStatus) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (payment.status === PaymentStatus.COMPLETED && status.status === 'FAILED') {
      throw new Error('Provider reports a failed or reversed completed payment; manual reconciliation required');
    }
    if (status.status === 'COMPLETED') {
      if (!Number.isFinite(status.amount) || status.amount <= 0 ||
          Math.abs(status.amount - payment.amount) > 0.00001 ||
          !status.currency || status.currency.toUpperCase() !== payment.currency.toUpperCase() ||
          (status.merchant_reference && status.merchant_reference !== payment.merchant_reference)) {
        throw new Error('Provider payment details do not match the payment record');
      }
    }

    // Only newly completed donations enqueue receipts; existing records are not emailed retroactively.
    const initialMetadata = payment.metadata && typeof payment.metadata === 'object' && !Array.isArray(payment.metadata)
      ? payment.metadata as Record<string, Prisma.JsonValue> : {};
    const receiptPending = status.status === 'COMPLETED' && payment.type === 'DONATION' &&
      typeof initialMetadata.donorEmail === 'string' && initialMetadata.donorEmail.length > 0;
    // The conditional update serializes concurrent fulfillment of the same payment.
    await tx.payment.updateMany({
      where: { id: paymentId, status: PaymentStatus.PENDING },
      data: { status: status.status, pesapal_status: status.status, payment_method: status.payment_method || null, ...(receiptPending && { receipt_pending: true }) },
    });
    const current = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (current.status !== PaymentStatus.COMPLETED) return current;

    const metadata = (current.metadata && typeof current.metadata === 'object' && !Array.isArray(current.metadata)
      ? current.metadata : {}) as Record<string, Prisma.JsonValue>;
    const value = (name: string): string | null => typeof metadata[name] === 'string' ? metadata[name] as string : null;
    if (current.type === 'DONATION') {
      const donation = {
        amount: current.amount,
        currency: current.currency,
        status: 'COMPLETED' as const,
        donor_name: value('donorName'),
        donor_email: value('donorEmail'),
        donor_phone: value('donorPhone'),
        message: value('message'),
        payment_method: current.payment_method || 'pesapal',
        is_recurring: false,
      };
      await tx.donation.upsert({
        where: { payment_id: current.id },
        create: { ...donation, payment_id: current.id },
        update: donation,
      });
    } else if (current.type === 'SHOP') {
      const result = await tx.order.updateMany({
        where: { payment_id: current.id, status: 'AWAITING_PAYMENT' },
        data: { status: 'CONFIRMED' },
      });
      if (!result.count) {
        const existingOrder = await tx.order.findUnique({ where: { payment_id: current.id } });
        if (!existingOrder) throw new Error('Order missing for completed payment');
      }
    }
    return current;
  });
}
