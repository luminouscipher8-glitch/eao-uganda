type CheckoutKind = 'donation' | 'shop';
type Pending = { key: string; fingerprint: string; trackingId?: string };
const storageKey = (kind: CheckoutKind) => `eao-checkout-${kind}`;

function read(kind: CheckoutKind): Pending | null {
  try { return JSON.parse(sessionStorage.getItem(storageKey(kind)) || 'null') as Pending | null; }
  catch { return null; }
}

// Keep no customer data in storage, only a digest and a random key. A reload or
// network retry of the same checkout must send the same key.
export async function checkoutKey(kind: CheckoutKind, payload: unknown): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload)));
  const fingerprint = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
  const pending = read(kind);
  if (pending?.fingerprint === fingerprint && pending.key) return pending.key;
  const key = crypto.randomUUID();
  sessionStorage.setItem(storageKey(kind), JSON.stringify({ key, fingerprint }));
  return key;
}

export function recordCheckoutTracking(kind: CheckoutKind, key: string, trackingId: string) {
  const pending = read(kind);
  if (pending?.key === key) sessionStorage.setItem(storageKey(kind), JSON.stringify({ ...pending, trackingId }));
}

export function finishCheckout(kind: CheckoutKind, trackingId: string) {
  if (read(kind)?.trackingId === trackingId) sessionStorage.removeItem(storageKey(kind));
}
