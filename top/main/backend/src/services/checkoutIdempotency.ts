import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prismaClient.js';
import { AppError } from '../middleware/errorHandler.js';
import { pesapalService, PesapalPreSubmissionError, type PesapalPaymentRequest, type PesapalTransactionResponse } from './pesapalService.js';

const digest = (value: string) => createHash('sha256').update(value).digest('hex');

// Canonical JSON makes object property order irrelevant while preserving array order.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object).filter(k => object[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${canonical(object[k])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

type Checkout = {
  key: string | undefined;
  type: 'DONATION' | 'SHOP';
  request: unknown;
  amount: number;
  currency: string;
  metadata: Prisma.InputJsonValue;
  order?: { customerInfo: Prisma.InputJsonValue; items: Prisma.InputJsonValue };
  providerRequest: Omit<PesapalPaymentRequest, 'reference'>;
};

/** One reservation per key. Once provider submission starts, never resubmit blindly:
 * a timeout or process crash may mean Pesapal accepted the first submission. */
export async function createIdempotentCheckout(
  input: Checkout,
  submit: (request: PesapalPaymentRequest) => Promise<PesapalTransactionResponse> = request => pesapalService.submitPayment(request),
) {
  if (!input.key || !/^[A-Za-z0-9_-]{20,128}$/.test(input.key)) {
    throw new AppError('A valid Idempotency-Key is required', 400);
  }
  const keyHash = digest(input.key);
  const requestHash = digest(canonical({ type: input.type, request: input.request }));
  let payment: Prisma.PaymentGetPayload<{ include: { orders: true } }>;
  try {
    payment = await prisma.payment.create({
      data: {
        type: input.type, merchant_reference: pesapalService.generateReference(),
        amount: input.amount, currency: input.currency, provider: 'pesapal',
        metadata: input.metadata, checkout_key_hash: keyHash,
        checkout_request_hash: requestHash, checkout_state: 'SUBMITTING',
        ...(input.order ? { orders: { create: {
          status: 'AWAITING_PAYMENT', total_amount: input.amount, currency: input.currency,
          customer_info: input.order.customerInfo, order_items: input.order.items,
        } } } : {}),
      },
      include: { orders: true },
    });
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
    const existing = await prisma.payment.findUnique({ where: { checkout_key_hash: keyHash }, include: { orders: true } });
    if (!existing) throw error;
    if (existing.checkout_request_hash !== requestHash) throw new AppError('Idempotency key already used for a different checkout', 409);
    if (existing.checkout_state === 'READY' && existing.tracking_id && existing.checkout_redirect_url) {
      return { redirect_url: existing.checkout_redirect_url, tracking_id: existing.tracking_id, merchant_reference: existing.merchant_reference, ...(existing.orders ? { order_id: existing.orders.id } : {}) };
    }
    if (existing.checkout_state !== 'SETUP_FAILED') {
      throw new AppError('Checkout is processing or its outcome is unknown. Do not start another payment; contact support if it does not resolve.', 409);
    }
    // Only pre-submission failures are retryable; claim the existing reservation
    // atomically so competing retries cannot both submit.
    const claimed = await prisma.$transaction(async tx => {
      const result = await tx.payment.updateMany({ where: { id: existing.id, checkout_state: 'SETUP_FAILED', tracking_id: null },
        data: { checkout_state: 'SUBMITTING', status: 'PENDING' } });
      if (result.count && existing.orders) await tx.order.update({ where: { payment_id: existing.id }, data: { status: 'AWAITING_PAYMENT' } });
      return result.count;
    });
    if (!claimed) throw new AppError('Checkout is already processing; retry with the same key.', 409);
    payment = existing;
  }

  let providerResponse: PesapalTransactionResponse;
  try {
    providerResponse = await submit({ ...input.providerRequest, reference: payment.merchant_reference });
  } catch (error) {
    const definitelyNotSubmitted = error instanceof PesapalPreSubmissionError;
    // Update both records together, but never overwrite a verified callback
    // that raced with this error handler.
    await prisma.$transaction(async tx => {
      const updated = await tx.payment.updateMany({
        where: { id: payment.id, checkout_state: 'SUBMITTING', tracking_id: null },
        data: definitelyNotSubmitted ? { checkout_state: 'SETUP_FAILED', status: 'FAILED' } : { checkout_state: 'UNKNOWN' },
      });
      if (updated.count && payment.orders) await tx.order.update({ where: { payment_id: payment.id },
        data: { status: definitelyNotSubmitted ? 'SETUP_FAILED' : 'PAYMENT_OUTCOME_UNKNOWN' } });
    });
    if (definitelyNotSubmitted) throw new AppError('Checkout setup failed before submission. Retry the same checkout.', 503);
    throw new AppError('Payment outcome is unknown. Do not start another payment; contact support.', 503);
  }
  // Only persistence is retried, never the provider submission. A timeout may
  // also mean the database committed, so the update is safe to repeat.
  let saved = false;
  for (let attempt = 0; attempt < 3 && !saved; attempt++) {
    try {
      const result = await prisma.payment.updateMany({ where: { id: payment.id,
        checkout_state: { in: ['SUBMITTING', 'UNKNOWN', 'RECOVERY_REQUIRED', 'RECOVERED', 'READY'] },
        OR: [{ tracking_id: null }, { tracking_id: providerResponse.order_tracking_id }],
      }, data: { tracking_id: providerResponse.order_tracking_id,
        checkout_redirect_url: providerResponse.redirect_url, checkout_state: 'READY' } });
      if (!result.count) break;
      saved = true;
    } catch { /* bounded retry of the same database write */ }
  }
  if (!saved) {
    // Operational logs preserve the two identifiers, never the redirect URL or
    // customer data. The reservation remains and forbids resubmission.
    console.error('Checkout provider response could not be persisted', { merchant_reference: payment.merchant_reference, tracking_id: providerResponse.order_tracking_id });
    try {
      await prisma.$transaction(async tx => {
        const marked = await tx.payment.updateMany({ where: { id: payment.id, checkout_state: 'SUBMITTING', tracking_id: null }, data: { checkout_state: 'RECOVERY_REQUIRED' } });
        if (marked.count && payment.orders) await tx.order.update({ where: { payment_id: payment.id }, data: { status: 'PAYMENT_OUTCOME_UNKNOWN' } });
      });
    } catch { /* DB outage: SUBMITTING remains a traceable, fail-closed reservation. */ }
    throw new AppError('Checkout was accepted but needs recovery. Do not start another payment; contact support.', 503);
  }
  return { redirect_url: providerResponse.redirect_url, tracking_id: providerResponse.order_tracking_id,
    merchant_reference: payment.merchant_reference, ...(payment.orders ? { order_id: payment.orders.id } : {}) };
}
