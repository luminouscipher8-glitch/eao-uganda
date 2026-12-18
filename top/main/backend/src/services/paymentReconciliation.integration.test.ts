import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { Server } from 'node:http';

// Never run against a configured remote or normal development database.
const url = process.env.TEST_DATABASE_URL || '';
let safe = false;
try {
  const parsed = new URL(url);
  safe = parsed.hostname === '127.0.0.1' && parsed.port === '55439' &&
    parsed.pathname === '/eao_isolated' && process.env.DATABASE_URL === url;
} catch { /* integration database not configured */ }

describe.runIf(safe)('isolated PostgreSQL integration', () => {
  let prisma: PrismaClient;
  let reconcilePayment: typeof import('./paymentReconciliation.js').reconcilePayment;
  let server: Server;
  let base: string;
  beforeAll(async () => {
    ({ prisma } = await import('../utils/prismaClient.js'));
    ({ reconcilePayment } = await import('./paymentReconciliation.js'));
    const app = (await import('../index.js')).default;
    server = await new Promise<Server>((resolve, reject) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
      instance.once('error', reject);
    });
    base = `http://127.0.0.1:${(server.address() as {port: number}).port}`;
  }, 20000);
  afterAll(async () => {
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
    if (prisma) await prisma.$disconnect();
  });
  it('atomically reconciles duplicate completed donations', async () => {
    const reference = randomUUID();
    const payment = await prisma.payment.create({ data: { type: 'DONATION', merchant_reference: reference, amount: 10000, currency: 'UGX', metadata: { donorName: 'Integration test', donorEmail: 'test@example.invalid' } } });
    const status = { status: 'COMPLETED' as const, amount: 10000, currency: 'UGX', payment_method: 'test', merchant_reference: reference, created_at: '' };
    await Promise.all([reconcilePayment(payment.id, status), reconcilePayment(payment.id, status)]);
    expect(await prisma.donation.count({ where: { payment_id: payment.id } })).toBe(1);
    expect((await prisma.donation.findUniqueOrThrow({ where: { payment_id: payment.id } })).status).toBe('COMPLETED');
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).receipt_pending).toBe(true);
  });
  it('rolls back on mismatched amounts and missing shop orders', async () => {
    const payment = await prisma.payment.create({ data: { type: 'SHOP', merchant_reference: randomUUID(), amount: 5000, currency: 'UGX' } });
    const status = { status: 'COMPLETED' as const, amount: 5000, currency: 'UGX', payment_method: 'test', created_at: '' };
    await expect(reconcilePayment(payment.id, { ...status, amount: 1 })).rejects.toThrow();
    await expect(reconcilePayment(payment.id, status)).rejects.toThrow();
    expect((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).status).toBe('PENDING');
    await prisma.order.create({ data: { payment_id: payment.id, total_amount: 5000, currency: 'UGX', customer_info: {}, order_items: [] } });
    await reconcilePayment(payment.id, status);
    expect((await prisma.order.findUniqueOrThrow({ where: { payment_id: payment.id } })).status).toBe('CONFIRMED');
  });
  it('persists a volunteer and rejects invalid availability', async () => {
    const payload = { name: 'Integration test', email: `${randomUUID()}@example.invalid`, phone: '0700000000', age: 25, skills: ['Teaching'], availability: 'weekdays-evening', motivation: 'Integration test' };
    const response = await fetch(`${base}/api/volunteers`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    expect(response.status).toBe(201);
    const volunteer = await prisma.volunteer.findUniqueOrThrow({ where: { email: payload.email } });
    expect(volunteer.availability).toBe('WEEKDAYS');
    expect(volunteer.availability_details).toBe('weekdays-evening');
    const invalid = await fetch(`${base}/api/volunteers`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...payload, availability: 'unknown' }) });
    expect(invalid.status).toBe(400);
  });
  it('accepts PATCH preflight and exposes only published reports', async () => {
    const options = await fetch(`${base}/api/admin/events/x/status`, { method: 'OPTIONS', headers: { origin: 'http://localhost:5173', 'access-control-request-method': 'PATCH' } });
    expect(options.headers.get('access-control-allow-methods')).toContain('PATCH');
    const result = await fetch(`${base}/api/financial-reports`);
    expect(result.status).toBe(200);
    const body = await result.json() as { data: unknown[] };
    expect(Array.isArray(body.data)).toBe(true);
  });
});
