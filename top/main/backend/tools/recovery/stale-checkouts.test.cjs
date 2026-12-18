'use strict';
// This test refuses anything except the dedicated disposable local database.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Client } = require('pg');

const url = process.env.TEST_DATABASE_URL || '';
let safe = false;
try {
  const u = new URL(url);
  safe = u.protocol === 'postgresql:' && u.hostname === '127.0.0.1' && u.port === '55439' &&
    u.pathname === '/eao_checkout' && process.env.DATABASE_URL === url;
} catch { /* Refuse missing or invalid URLs. */ }

test('stale checkout report is read-only, complete, and ordered', async () => {
  assert.ok(safe, 'Set both database URLs to the dedicated local eao_checkout on 127.0.0.1:55439');
  const client = new Client({ connectionString: url });
  await client.connect();
  const prefix = `report-${randomUUID()}`;
  const ids = {};
  try {
    await client.query('BEGIN');
    const fixtures = [
      ['don-submitting', 'DONATION', 'SUBMITTING', 90, 'pesapal', null],
      ['shop-unknown', 'SHOP', 'UNKNOWN', 60, 'pesapal', null],
      ['don-unknown-tracked', 'DONATION', 'UNKNOWN', 45, 'pesapal', randomUUID()],
      ['shop-submitting', 'SHOP', 'SUBMITTING', 30, 'pesapal', null],
      ['recovery-required', 'SHOP', 'RECOVERY_REQUIRED', 31, 'pesapal', null],
      ['too-recent', 'DONATION', 'UNKNOWN', 29, 'pesapal', null],
      ['ready', 'SHOP', 'READY', 90, 'pesapal', null],
      ['other-provider', 'SHOP', 'UNKNOWN', 90, 'other', null],
    ];
    for (const [name, type, state, age, provider, tracking] of fixtures) {
      const id = `${prefix}-${name}`;
      ids[name] = id;
      await client.query(`INSERT INTO public.payments
        (id, type, merchant_reference, tracking_id, amount, currency, status, provider, checkout_state, created_at, updated_at)
        VALUES ($1, $2::"PaymentType", $1, $3, 25000, 'UGX', 'PENDING', $4, $5,
          (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - interval '2 hours',
          date_trunc('milliseconds', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - $6 * interval '1 minute')`,
      [id, type, tracking, provider, state, age]);
      if (type === 'SHOP') await client.query(`INSERT INTO public.orders
        (id, payment_id, status, total_amount, currency, customer_info, order_items, created_at, updated_at)
        VALUES ($1, $2, 'PAYMENT_OUTCOME_UNKNOWN', 25000, 'UGX', '{}', '[]', NOW(), NOW())`, [`${id}-order`, id]);
    }
    const before = await client.query('SELECT id, checkout_state, tracking_id, status, updated_at FROM public.payments WHERE id LIKE $1 ORDER BY id', [`${prefix}%`]);
    const sql = readFileSync(join(__dirname, 'stale-checkouts.sql'), 'utf8');
    const result = await client.query(sql);
    const rows = result.rows.filter(row => row.payment_id.startsWith(prefix));
    assert.deepEqual(rows.map(row => row.payment_id), [ids['don-submitting'], ids['shop-unknown'], ids['don-unknown-tracked'], ids['recovery-required'], ids['shop-submitting']]);
    assert.ok(rows.every(row => row.disposition === 'MANUAL_REVIEW'));
    assert.equal(rows[1].order_status, 'PAYMENT_OUTCOME_UNKNOWN');
    assert.ok(rows[2].tracking_id);
    assert.equal(rows[0].order_id, null);
    const after = await client.query('SELECT id, checkout_state, tracking_id, status, updated_at FROM public.payments WHERE id LIKE $1 ORDER BY id', [`${prefix}%`]);
    assert.deepEqual(after.rows, before.rows);
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }
});
