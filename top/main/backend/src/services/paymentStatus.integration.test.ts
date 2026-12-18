import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { PrismaClient, PaymentStatus } from '@prisma/client';

// The only writable database for this suite is the explicitly selected,
// disposable local checkout test database. Never use a configured remote DB.
const url = process.env.TEST_DATABASE_URL || '';
let safe = false;
try {
  const parsed = new URL(url);
  safe = process.env.NODE_ENV === 'test' && parsed.hostname === '127.0.0.1' && parsed.port === '55439' &&
    parsed.pathname === '/eao_checkout' && process.env.DATABASE_URL === url;
} catch { /* no isolated test database */ }

describe.runIf(safe)('payment status against isolated PostgreSQL', () => {
  let prisma: PrismaClient;
  let server: Server;
  let base: string;
  let dbSpy: ReturnType<typeof vi.spyOn>;
  let providerSpy: ReturnType<typeof vi.spyOn>;
  let pesapal: typeof import('./pesapalService.js').pesapalService;

  beforeAll(async () => {
    ({ prisma } = await import('../utils/prismaClient.js'));
    const { DatabaseService } = await import('./database.js');
    ({ pesapalService: pesapal } = await import('./pesapalService.js'));
    // The app's Supabase Data API is not running locally: route its existing
    // read adapter to the same real local PostgreSQL database, not remote data.
    dbSpy = vi.spyOn(DatabaseService.prototype, 'getPaymentByTrackingId').mockImplementation(
      async tracking_id => prisma.payment.findUnique({ where: { tracking_id } }) as any,
    );
    const app = (await import('../index.js')).default;
    server = await new Promise<Server>((resolve, reject) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
      instance.once('error', reject);
    });
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  }, 20000);
  afterAll(async () => {
    providerSpy?.mockRestore();
    dbSpy?.mockRestore();
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
    if (prisma) await prisma.$disconnect();
  });
  async function payment(status: PaymentStatus, type: 'DONATION' | 'SHOP' = 'DONATION') {
    return prisma.payment.create({ data: { status, type, tracking_id: randomUUID(), merchant_reference: randomUUID(),
      amount: 25000, currency: 'UGX', payment_method: 'test', metadata: { donorName: 'Integration test' },
      ...(type === 'SHOP' ? { orders: { create: { status: 'AWAITING_PAYMENT', total_amount: 25000, currency: 'UGX', customer_info: {}, order_items: [] } } } : {}),
    } });
  }
  for (const state of ['COMPLETED', 'FAILED', 'CANCELLED'] as const) {
    for (const route of ['/api/payments/status', '/api/donations/status']) {
      it(`${route}: returns persisted ${state} even when Pesapal is unavailable`, async () => {
        const row = await payment(state);
        providerSpy = vi.spyOn(pesapal, 'getTransactionStatus').mockRejectedValue(new Error('Pesapal unavailable'));
        try {
          const result = await fetch(`${base}${route}?tracking_id=${row.tracking_id}`);
          expect(result.status).toBe(200);
          expect(await result.json()).toEqual({ success: true, data: {
            status: row.status, amount: row.amount, currency: row.currency, type: row.type,
            merchant_reference: row.merchant_reference, tracking_id: row.tracking_id,
            payment_method: row.payment_method, created_at: row.created_at.toISOString(),
          } });
          expect(providerSpy).not.toHaveBeenCalled();
        } finally { providerSpy.mockRestore(); }
      });
    }
  }
  for (const type of ['DONATION', 'SHOP'] as const) {
    it(`reconciles a pending ${type} once with verified provider data`, async () => {
      const row = await payment('PENDING', type);
      providerSpy = vi.spyOn(pesapal, 'getTransactionStatus').mockResolvedValue({ status: 'COMPLETED',
        amount: row.amount, currency: row.currency, merchant_reference: row.merchant_reference,
        payment_method: 'test', created_at: '' });
      try {
        const first = await fetch(`${base}/api/payments/status?tracking_id=${row.tracking_id}`);
        expect(first.status).toBe(200);
        expect(await first.json()).toMatchObject({ success: true, data: { status: 'COMPLETED', tracking_id: row.tracking_id } });
        expect((await prisma.payment.findUniqueOrThrow({ where: { id: row.id } })).status).toBe('COMPLETED');
        if (type === 'SHOP') expect((await prisma.order.findUniqueOrThrow({ where: { payment_id: row.id } })).status).toBe('CONFIRMED');
        else expect(await prisma.donation.count({ where: { payment_id: row.id } })).toBe(1);
        const repeat = await fetch(`${base}/api/payments/status?tracking_id=${row.tracking_id}`);
        expect(repeat.status).toBe(200);
        expect(providerSpy).toHaveBeenCalledTimes(1);
      } finally { providerSpy.mockRestore(); }
    });
  }
  it('does not invent a pending result when Pesapal is unavailable', async () => {
    const row = await payment('PENDING');
    providerSpy = vi.spyOn(pesapal, 'getTransactionStatus').mockRejectedValue(new Error('Pesapal unavailable'));
    try {
      const response = await fetch(`${base}/api/payments/status?tracking_id=${row.tracking_id}`);
      expect(response.status).toBe(500);
      expect((await prisma.payment.findUniqueOrThrow({ where: { id: row.id } })).status).toBe('PENDING');
      expect(await prisma.donation.count({ where: { payment_id: row.id } })).toBe(0);
    } finally { providerSpy.mockRestore(); }
  });
  it('does not reconcile a mismatched provider amount', async () => {
    const row = await payment('PENDING');
    providerSpy = vi.spyOn(pesapal, 'getTransactionStatus').mockResolvedValue({ status: 'COMPLETED', amount: 1,
      currency: row.currency, merchant_reference: row.merchant_reference, payment_method: 'test', created_at: '' });
    try {
      const response = await fetch(`${base}/api/payments/status?tracking_id=${row.tracking_id}`);
      expect(response.status).toBe(500);
      expect((await prisma.payment.findUniqueOrThrow({ where: { id: row.id } })).status).toBe('PENDING');
      expect(await prisma.donation.count({ where: { payment_id: row.id } })).toBe(0);
    } finally { providerSpy.mockRestore(); }
  });
  for (const method of ['GET', 'POST'] as const) {
    it(`treats ${method} IPN fields as a notification and verifies with Pesapal`, async () => {
      const row = await payment('PENDING');
      providerSpy = vi.spyOn(pesapal, 'getTransactionStatus').mockResolvedValue({ status: 'PENDING',
        amount: row.amount, currency: row.currency, merchant_reference: row.merchant_reference,
        payment_method: 'test', created_at: '' });
      const params = { OrderTrackingId: row.tracking_id!, OrderMerchantReference: row.merchant_reference,
        OrderNotificationType: 'IPNCHANGE', status: 'COMPLETED' };
      try {
        const response = await fetch(`${base}/api/payments/pesapal/ipn${method === 'GET' ? `?${new URLSearchParams(params)}` : ''}`,
          method === 'POST' ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params) } : {});
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ status: 200, orderTrackingId: row.tracking_id });
        expect(providerSpy).toHaveBeenCalledWith(row.tracking_id);
        expect((await prisma.payment.findUniqueOrThrow({ where: { id: row.id } })).status).toBe('PENDING');
        expect(await prisma.donation.count({ where: { payment_id: row.id } })).toBe(0);
      } finally { providerSpy.mockRestore(); }
    });
  }
  it('does not fulfill an IPN when provider verification fails', async () => {
    const row = await payment('PENDING');
    providerSpy = vi.spyOn(pesapal, 'getTransactionStatus').mockRejectedValue(new Error('provider unavailable'));
    try {
      const query = new URLSearchParams({ OrderTrackingId: row.tracking_id!, OrderMerchantReference: row.merchant_reference });
      const response = await fetch(`${base}/api/payments/pesapal/ipn?${query}`);
      expect(await response.json()).toMatchObject({ status: 500 });
      expect((await prisma.payment.findUniqueOrThrow({ where: { id: row.id } })).status).toBe('PENDING');
      expect(await prisma.donation.count({ where: { payment_id: row.id } })).toBe(0);
    } finally { providerSpy.mockRestore(); }
  });
  it('does not fulfill an IPN with a mismatched verified amount', async () => {
    const row = await payment('PENDING');
    providerSpy = vi.spyOn(pesapal, 'getTransactionStatus').mockResolvedValue({ status: 'COMPLETED', amount: 1,
      currency: row.currency, merchant_reference: row.merchant_reference, payment_method: 'test', created_at: '' });
    try {
      const query = new URLSearchParams({ OrderTrackingId: row.tracking_id!, OrderMerchantReference: row.merchant_reference });
      const response = await fetch(`${base}/api/payments/pesapal/ipn?${query}`);
      expect(await response.json()).toMatchObject({ status: 500 });
      expect((await prisma.payment.findUniqueOrThrow({ where: { id: row.id } })).status).toBe('PENDING');
      expect(await prisma.donation.count({ where: { payment_id: row.id } })).toBe(0);
    } finally { providerSpy.mockRestore(); }
  });
  it('preserves missing and unknown tracking ID errors', async () => {
    providerSpy = vi.spyOn(pesapal, 'getTransactionStatus');
    try {
      expect((await fetch(`${base}/api/payments/status`)).status).toBe(400);
      expect((await fetch(`${base}/api/payments/status?tracking_id=${randomUUID()}`)).status).toBe(404);
      expect(providerSpy).not.toHaveBeenCalled();
    } finally { providerSpy.mockRestore(); }
  });
});
