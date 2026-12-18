import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import { PesapalPreSubmissionError, type PesapalPaymentRequest, type PesapalTransactionResponse } from './pesapalService.js';

const url = process.env.TEST_DATABASE_URL || '';
let safe = false;
try {
  const parsed = new URL(url);
  safe = parsed.hostname === '127.0.0.1' && parsed.port === '55439' && parsed.pathname === '/eao_checkout' && process.env.DATABASE_URL === url;
} catch { /* Do not connect unless the disposable local database is explicitly selected. */ }

describe.runIf(safe)('checkout idempotency with isolated PostgreSQL', () => {
  let prisma: PrismaClient;
  let create: typeof import('./checkoutIdempotency.js').createIdempotentCheckout;
  let server: Server;
  let base: string;
  beforeAll(async () => {
    ({ prisma } = await import('../utils/prismaClient.js'));
    ({ createIdempotentCheckout: create } = await import('./checkoutIdempotency.js'));
    const app = (await import('../index.js')).default;
    server = await new Promise<Server>((resolve, reject) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
      instance.once('error', reject);
    });
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  }, 20000);
  afterAll(async () => {
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
    if (prisma) await prisma.$disconnect();
  });
  function input(type: 'DONATION' | 'SHOP') {
    return { key: randomUUID(), type, request: { amount: 25000, email: 'test@example.invalid' },
      amount: 25000, currency: 'UGX', metadata: {},
      ...(type === 'SHOP' ? { order: { customerInfo: {}, items: [{ id: 1, quantity: 1 }] } } : {}),
      providerRequest: { amount: 25000, currency: 'UGX', email: 'test@example.invalid', callback_url: 'http://localhost/callback', description: 'test' } };
  }
  function response(): PesapalTransactionResponse {
    return { order_tracking_id: randomUUID(), redirect_url: 'https://example.invalid/checkout', payment_method: '', currency: 'UGX', amount: 25000, status: 'PENDING', created_at: '' };
  }
  for (const type of ['DONATION', 'SHOP'] as const) {
    it(`${type}: concurrent and lost-response retries create one payment and provider order`, async () => {
      const data = input(type);
      let submissions = 0;
      let release!: () => void;
      let started!: () => void;
      const waiting = new Promise<void>(resolve => { release = resolve; });
      const entered = new Promise<void>(resolve => { started = resolve; });
      const submit = async (_request: PesapalPaymentRequest) => { submissions++; started(); await waiting; return response(); };
      const first = create(data, submit);
      await entered;
      await expect(create(data, submit)).rejects.toMatchObject({ statusCode: 409 });
      release();
      const result = await first;
      const replay = await create(data, submit);
      expect(replay).toEqual(result);
      expect(submissions).toBe(1);
      expect(await prisma.payment.count({ where: { merchant_reference: result.merchant_reference } })).toBe(1);
      if (type === 'SHOP') expect(await prisma.order.count({ where: { payment: { merchant_reference: result.merchant_reference } } })).toBe(1);
      await expect(create({ ...data, request: { ...data.request, amount: 50000 } }, submit)).rejects.toMatchObject({ statusCode: 409 });
    });
  }
  for (const type of ['DONATION', 'SHOP'] as const) it(`${type}: an ambiguous provider failure is traceable and never resubmitted`, async () => {
    const data = input(type);
    let submissions = 0, reference = '';
    const submit = async (request: PesapalPaymentRequest) => { submissions++; reference = request.reference; throw new Error('connection lost after submission'); };
    await expect(create(data, submit)).rejects.toMatchObject({ statusCode: 503 });
    await expect(create(data, submit)).rejects.toMatchObject({ statusCode: 409 });
    expect(submissions).toBe(1);
    const payment = await prisma.payment.findUniqueOrThrow({ where: { merchant_reference: reference }, include: { orders: true } });
    expect(payment.checkout_state).toBe('UNKNOWN');
    if (type === 'SHOP') expect(payment.orders?.status).toBe('PAYMENT_OUTCOME_UNKNOWN');
  });
  for (const type of ['DONATION', 'SHOP'] as const) {
    it(`${type}: a known pre-submission failure is recorded and safely retried`, async () => {
      const data = input(type);
      await expect(create(data, async () => { throw new PesapalPreSubmissionError(); })).rejects.toMatchObject({ statusCode: 503 });
      const { createHash } = await import('node:crypto');
      const keyHash = createHash('sha256').update(data.key).digest('hex');
      let payment = await prisma.payment.findUniqueOrThrow({ where: { checkout_key_hash: keyHash }, include: { orders: true } });
      expect(payment.checkout_state).toBe('SETUP_FAILED');
      expect(payment.status).toBe('FAILED');
      if (payment.orders) expect(payment.orders.status).toBe('SETUP_FAILED');
      let calls = 0;
      const result = await create(data, async () => { calls++; return response(); });
      payment = await prisma.payment.findUniqueOrThrow({ where: { checkout_key_hash: keyHash }, include: { orders: true } });
      expect(payment.checkout_state).toBe('READY');
      expect(payment.status).toBe('PENDING');
      expect(payment.merchant_reference).toBe(result.merchant_reference);
      if (payment.orders) expect(payment.orders.status).toBe('AWAITING_PAYMENT');
      expect(calls).toBe(1);
    });
    it(`${type}: retries a failed tracking save without resubmitting`, async () => {
      const data = input(type);
      const original = prisma.payment.updateMany.bind(prisma.payment);
      let failures = 0, submissions = 0;
      const spy = vi.spyOn(prisma.payment, 'updateMany').mockImplementation(((args: any) => {
        if (args.data.checkout_state === 'READY' && failures++ < 2) throw new Error('transient DB failure');
        return original(args);
      }) as any);
      try {
        const result = await create(data, async () => { submissions++; return response(); });
        const payment = await prisma.payment.findUniqueOrThrow({ where: { merchant_reference: result.merchant_reference } });
        expect(payment.checkout_state).toBe('READY');
        expect(payment.tracking_id).toBe(result.tracking_id);
        expect(submissions).toBe(1);
        expect(failures).toBe(3);
      } finally { spy.mockRestore(); }
    });
    it(`${type}: persistent save failure stays traceable and can be provider-verified`, async () => {
      const data = input(type);
      const provider = response();
      let submissions = 0;
      const original = prisma.payment.updateMany.bind(prisma.payment);
      const spy = vi.spyOn(prisma.payment, 'updateMany').mockImplementation(((args: any) => {
        if (args.data.checkout_state === 'READY') throw new Error('DB write failed');
        return original(args);
      }) as any);
      const logs = vi.spyOn(console, 'error').mockImplementation(() => {});
      let reference = '';
      try {
        await expect(create(data, async req => { submissions++; reference = req.reference; return provider; })).rejects.toMatchObject({ statusCode: 503 });
      } finally { spy.mockRestore(); logs.mockRestore(); }
      let payment = await prisma.payment.findUniqueOrThrow({ where: { merchant_reference: reference }, include: { orders: true } });
      expect(payment.checkout_state).toBe('RECOVERY_REQUIRED');
      expect(payment.tracking_id).toBeNull();
      await expect(create(data, async () => { submissions++; return provider; })).rejects.toMatchObject({ statusCode: 409 });
      expect(submissions).toBe(1);
      const { recoverCheckoutTracking } = await import('./checkoutRecovery.js');
      const verified = { merchant_reference: reference, amount: 25000, currency: 'UGX', status: 'COMPLETED' as const, payment_method: 'test', created_at: '' };
      await expect(recoverCheckoutTracking(reference, provider.order_tracking_id, async () => ({ ...verified, merchant_reference: 'wrong' }))).rejects.toThrow();
      await expect(recoverCheckoutTracking(reference, provider.order_tracking_id, async () => ({ ...verified, amount: 1 }))).rejects.toThrow();
      await expect(recoverCheckoutTracking(reference, provider.order_tracking_id, async () => ({ ...verified, currency: '' }))).rejects.toThrow();
      await recoverCheckoutTracking(reference, provider.order_tracking_id, async () => verified);
      payment = await prisma.payment.findUniqueOrThrow({ where: { merchant_reference: reference }, include: { orders: true } });
      expect(payment.checkout_state).toBe('RECOVERED');
      expect(payment.tracking_id).toBe(provider.order_tracking_id);
      const { reconcilePayment } = await import('./paymentReconciliation.js');
      await reconcilePayment(payment.id, verified);
      if (payment.orders) expect((await prisma.order.findUniqueOrThrow({ where: { payment_id: payment.id } })).status).toBe('CONFIRMED');
      else expect(await prisma.donation.count({ where: { payment_id: payment.id } })).toBe(1);
      await expect(recoverCheckoutTracking(reference, randomUUID(), async () => verified)).rejects.toThrow();
    });
  }
  it('rejects missing keys before creating a payment', async () => {
    await expect(create({ ...input('DONATION'), key: undefined }, async () => response())).rejects.toMatchObject({ statusCode: 400 });
  });
  it('leaves a traceable locked reservation during a complete database outage', async () => {
    const data = input('DONATION');
    let reference = '', calls = 0;
    const writes = vi.spyOn(prisma.payment, 'updateMany').mockImplementation((() => { throw new Error('database unavailable'); }) as any);
    const transactions = vi.spyOn(prisma, '$transaction').mockImplementation((() => { throw new Error('database unavailable'); }) as any);
    const logs = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expect(create(data, async req => { reference = req.reference; calls++; return response(); })).rejects.toMatchObject({ statusCode: 503 });
      expect(logs).toHaveBeenCalledWith('Checkout provider response could not be persisted', expect.objectContaining({ merchant_reference: reference, tracking_id: expect.any(String) }));
    } finally { writes.mockRestore(); transactions.mockRestore(); logs.mockRestore(); }
    const payment = await prisma.payment.findUniqueOrThrow({ where: { merchant_reference: reference } });
    expect(payment.checkout_state).toBe('SUBMITTING');
    await expect(create(data, async () => { calls++; return response(); })).rejects.toMatchObject({ statusCode: 409 });
    expect(calls).toBe(1);
  });
  it('allows only one simultaneous retry after a known setup failure', async () => {
    const data = input('SHOP');
    await expect(create(data, async () => { throw new PesapalPreSubmissionError(); })).rejects.toMatchObject({ statusCode: 503 });
    let submissions = 0, release!: () => void, started!: () => void;
    const waiting = new Promise<void>(r => { release = r; });
    const entered = new Promise<void>(r => { started = r; });
    const submit = async () => { submissions++; started(); await waiting; return response(); };
    const first = create(data, submit);
    await entered;
    await expect(create(data, submit)).rejects.toMatchObject({ statusCode: 409 });
    release();
    await first;
    expect(submissions).toBe(1);
  });
  it('recovers an unknown checkout through a verified Pesapal IPN', async () => {
    const data = input('SHOP');
    let reference = '';
    const trackingId = randomUUID();
    await expect(create(data, async req => { reference = req.reference; throw new Error('response lost'); })).rejects.toMatchObject({ statusCode: 503 });
    const { DatabaseService } = await import('./database.js');
    const { pesapalService } = await import('./pesapalService.js');
    const dbSpy = vi.spyOn(DatabaseService.prototype, 'getPaymentByTrackingId').mockResolvedValue(null);
    const providerSpy = vi.spyOn(pesapalService, 'getTransactionStatus').mockResolvedValue({
      merchant_reference: reference, amount: 25000, currency: 'UGX', status: 'COMPLETED', payment_method: 'test', created_at: '',
    });
    try {
      const ipn = await fetch(`${base}/api/payments/pesapal/ipn`, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ OrderTrackingId: trackingId, OrderMerchantReference: reference, OrderNotificationType: 'IPNCHANGE' }) });
      expect(await ipn.json()).toMatchObject({ status: 200 });
      const payment = await prisma.payment.findUniqueOrThrow({ where: { merchant_reference: reference }, include: { orders: true } });
      expect(payment.tracking_id).toBe(trackingId);
      expect(payment.checkout_state).toBe('RECOVERED');
      expect(payment.orders?.status).toBe('CONFIRMED');
      const callback = await fetch(`${base}/api/payments/pesapal/callback?OrderTrackingId=${trackingId}&OrderMerchantReference=${reference}`, { redirect: 'manual' });
      expect(callback.status).toBe(303);
    } finally { dbSpy.mockRestore(); providerSpy.mockRestore(); }
  });
  it('protects both HTTP checkout routes and the legacy donation alias', async () => {
    const { pesapalService } = await import('./pesapalService.js');
    const stub = vi.spyOn(pesapalService, 'submitPayment').mockImplementation(async () => response());
    process.env.ENABLE_PESAPAL = 'true';
    try {
      const donation = { amount: 25000, currency: 'UGX', donorEmail: 'test@example.invalid' };
      const shop = { cartItems: [{ id: 1, quantity: 1 }], currency: 'UGX', customerInfo: { firstName: 'Test', lastName: 'User', email: 'test@example.invalid' } };
      const post = (path: string, key: string, body: unknown) => fetch(`${base}${path}`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': key }, body: JSON.stringify(body),
      });
      const key = randomUUID();
      const a = await post('/api/payments/donations/create', key, donation);
      expect(a.status).toBe(200);
      const first = await a.json();
      const alias = await post('/api/donations', key, donation);
      expect(alias.status).toBe(200);
      expect(await alias.json()).toEqual(first);
      const mismatch = await post('/api/donations', key, { ...donation, amount: 26000 });
      expect(mismatch.status).toBe(409);
      const shopKey = randomUUID();
      const b = await post('/api/payments/shop/create', shopKey, shop);
      expect(b.status).toBe(200);
      const shopFirst = await b.json();
      const bRetry = await post('/api/payments/shop/create', shopKey, shop);
      expect(await bRetry.json()).toEqual(shopFirst);
      expect(stub).toHaveBeenCalledTimes(2);
      const preflight = await fetch(`${base}/api/payments/shop/create`, { method: 'OPTIONS', headers: {
        origin: 'http://localhost:5173', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type,idempotency-key',
      } });
      expect(preflight.headers.get('access-control-allow-headers')?.toLowerCase()).toContain('idempotency-key');
    } finally {
      process.env.ENABLE_PESAPAL = 'false';
      stub.mockRestore();
    }
  });
});
