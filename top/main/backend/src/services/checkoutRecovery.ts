import { prisma } from '../utils/prismaClient.js';
import { pesapalService } from './pesapalService.js';
import type { PesapalTransactionStatus } from './pesapalStatus.js';

/** Restore a lost tracking ID only after independently verifying the provider's
 * merchant reference, amount and currency. A callback's parameters alone are
 * not trusted. This cannot reconstruct a lost redirect URL. */
export async function recoverCheckoutTracking(reference: string, trackingId: string,
  lookup: (trackingId: string) => Promise<PesapalTransactionStatus> = id => pesapalService.getTransactionStatus(id)) {
  const payment = await prisma.payment.findUnique({ where: { merchant_reference: reference } });
  if (!payment || payment.provider !== 'pesapal' ||
      !['SUBMITTING', 'UNKNOWN', 'RECOVERY_REQUIRED', 'RECOVERED', 'READY'].includes(payment.checkout_state || '') ||
      (payment.tracking_id && payment.tracking_id !== trackingId)) throw new Error('Checkout is not eligible for recovery');
  const status = await lookup(trackingId);
  if (!status.merchant_reference || status.merchant_reference !== reference ||
      !Number.isFinite(status.amount) || status.amount <= 0 || Math.abs(status.amount - payment.amount) > 0.00001 ||
      !status.currency || status.currency.toUpperCase() !== payment.currency.toUpperCase()) {
    throw new Error('Provider verification did not match the checkout');
  }
  const updated = await prisma.$transaction(async tx => {
    const claim = await tx.payment.updateMany({ where: { id: payment.id,
      checkout_state: { in: ['SUBMITTING', 'UNKNOWN', 'RECOVERY_REQUIRED'] }, tracking_id: null },
      data: { tracking_id: trackingId, checkout_state: 'RECOVERED' } });
    if (claim.count && payment.type === 'SHOP') {
      await tx.order.updateMany({ where: { payment_id: payment.id, status: 'PAYMENT_OUTCOME_UNKNOWN' }, data: { status: 'AWAITING_PAYMENT' } });
    }
    const current = await tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
    if (current.tracking_id !== trackingId) throw new Error('Checkout tracking ID conflicts with existing record');
    return current;
  });
  return { payment: updated, status };
}
