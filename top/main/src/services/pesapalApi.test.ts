import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { createDonationPayment, createShopPayment } from './pesapalApi.js';

beforeEach(() => { sessionStorage.clear(); vi.stubGlobal('crypto', webcrypto); });
afterEach(() => vi.unstubAllGlobals());

describe('checkout requests', () => {
  for (const type of ['donation', 'shop'] as const) {
    it(`reuses the ${type} key after a lost network response`, async () => {
      const fetcher = vi.fn().mockRejectedValueOnce(new TypeError('network lost')).mockResolvedValueOnce({
        ok: true, text: async () => JSON.stringify({ success: true, data: { tracking_id: 'tracking-1', redirect_url: 'https://example.invalid/', merchant_reference: 'ref' } }),
      });
      vi.stubGlobal('fetch', fetcher);
      const call = () => type === 'donation'
        ? createDonationPayment({ amount: 25000, donorEmail: 'test@example.invalid' })
        : createShopPayment({ cartItems: [{ id: 1, quantity: 1 }], customerInfo: { firstName: 'Test', lastName: 'User', email: 'test@example.invalid' } });
      await expect(call()).rejects.toThrow('network lost');
      await expect(call()).resolves.toMatchObject({ success: true });
      expect(fetcher.mock.calls[0][1].headers['Idempotency-Key']).toBe(fetcher.mock.calls[1][1].headers['Idempotency-Key']);
    });
  }
});
