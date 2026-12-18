import { beforeEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { checkoutKey, finishCheckout, recordCheckoutTracking } from './checkoutKey.js';

beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal('crypto', webcrypto);
});

describe('checkout retry keys', () => {
  it('reuses a key for retries and page reloads without storing customer data', async () => {
    const payload = { amount: 5000, donorEmail: 'test@example.invalid' };
    const first = await checkoutKey('donation', payload);
    expect(await checkoutKey('donation', { ...payload })).toBe(first);
    expect(sessionStorage.getItem('eao-checkout-donation')).not.toContain(payload.donorEmail);
    expect(await checkoutKey('donation', { ...payload, amount: 10000 })).not.toBe(first);
  });
  it('keeps shop and donation independent and clears only the matching terminal checkout', async () => {
    const first = await checkoutKey('shop', { cart: [1] });
    expect(await checkoutKey('donation', { cart: [1] })).not.toBe(first);
    recordCheckoutTracking('shop', first, 'tracking-1');
    finishCheckout('shop', 'different');
    expect(await checkoutKey('shop', { cart: [1] })).toBe(first);
    finishCheckout('shop', 'tracking-1');
    expect(await checkoutKey('shop', { cart: [1] })).not.toBe(first);
  });
});
