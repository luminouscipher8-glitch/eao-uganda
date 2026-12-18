import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

const url = process.env.TEST_DATABASE_URL || '';
let safe = false;
try {
  const u = new URL(url);
  safe = u.protocol === 'postgresql:' && u.hostname === '127.0.0.1' && u.port === '55439' &&
    u.pathname === '/eao_checkout' && process.env.DATABASE_URL === url;
} catch { /* Never connect to any other database. */ }

describe.runIf(safe)('stale checkout operator recovery', () => {
  let prisma: PrismaClient;
  let create: typeof import('./checkoutIdempotency.js').createIdempotentCheckout;
  let recover: typeof import('./checkoutRecovery.js').recoverCheckoutTracking;
  let reconcile: typeof import('./paymentReconciliation.js').reconcilePayment;
  beforeAll(async () => {
    ({ prisma } = await import('../utils/prismaClient.js'));
    ({ createIdempotentCheckout: create } = await import('./checkoutIdempotency.js'));
    ({ recoverCheckoutTracking: recover } = await import('./checkoutRecovery.js'));
    ({ reconcilePayment: reconcile } = await import('./paymentReconciliation.js'));
  });
  afterAll(async () => { if (prisma) await prisma.$disconnect(); });

  for (const type of ['DONATION', 'SHOP'] as const) for (const state of ['SUBMITTING', 'UNKNOWN'] as const) {
    it(`${type} ${state}: no evidence means no change or resubmission; verified recovery fulfills`, async () => {
      const key = randomUUID();
      const input = { key, type, request: { amount: 25000 }, amount: 25000, currency: 'UGX', metadata: {},
        ...(type === 'SHOP' ? { order: { customerInfo: {}, items: [] } } : {}),
        providerRequest: { amount: 25000, currency: 'UGX', email: 'test@example.invalid', callback_url: 'http://localhost/callback', description: 'test' } };
      const hash = createHash('sha256').update(key).digest('hex');
      let submissions = 0;
      const submit = async () => { submissions++; throw new Error('uncertain provider response'); };
      let paymentId: string | undefined;
      try {
        await expect(create(input, submit)).rejects.toMatchObject({ statusCode: 503 });
        let payment = await prisma.payment.findUniqueOrThrow({ where: { checkout_key_hash: hash }, include: { orders: true } });
        paymentId = payment.id;
        if (state === 'SUBMITTING') {
          // Simulate a crash after reserving and before an outcome can be recorded.
          await prisma.payment.update({ where: { id: payment.id }, data: { checkout_state: state } });
        }
        await expect(create(input, submit)).rejects.toMatchObject({ statusCode: 409 });
        expect(submissions).toBe(1);
        const tracking = randomUUID();
        const verified = { merchant_reference: payment.merchant_reference, amount: 25000, currency: 'UGX',
          status: 'COMPLETED' as const, payment_method: 'test', created_at: '' };
        const before = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id }, include: { orders: true } });
        await expect(recover(payment.merchant_reference, tracking, async () => { throw new Error('provider unavailable'); })).rejects.toThrow();
        for (const evidence of [ { ...verified, merchant_reference: 'wrong' }, { ...verified, amount: 1 }, { ...verified, currency: '' } ]) {
          await expect(recover(payment.merchant_reference, tracking, async () => evidence)).rejects.toThrow();
        }
        expect(await prisma.payment.findUniqueOrThrow({ where: { id: payment.id }, include: { orders: true } })).toEqual(before);
        const restored = await recover(payment.merchant_reference, tracking, async () => verified);
        expect(restored.payment.checkout_state).toBe('RECOVERED');
        expect(restored.payment.tracking_id).toBe(tracking);
        await reconcile(payment.id, restored.status);
        payment = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id }, include: { orders: true } });
        expect(payment.status).toBe('COMPLETED');
        if (type === 'SHOP') expect(payment.orders?.status).toBe('CONFIRMED');
        else expect(await prisma.donation.count({ where: { payment_id: payment.id } })).toBe(1);
        expect(submissions).toBe(1);
      } finally {
        if (paymentId) {
          await prisma.donation.deleteMany({ where: { payment_id: paymentId } });
          await prisma.payment.deleteMany({ where: { id: paymentId } });
        }
      }
    });
  }
});
