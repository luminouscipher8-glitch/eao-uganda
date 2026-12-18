'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');
const { Client } = require('pg');
const { run } = require('./stale-checkout-alert.cjs');

const webhook = 'https://alerts.example.invalid/hook/secret-canary';
const config = { EAO_CHECKOUT_ALERT_ENABLED: 'true', EAO_CHECKOUT_ALERT_DATABASE_URL: 'postgresql://user:private@127.0.0.1:55439/eao_checkout', EAO_CHECKOUT_ALERT_WEBHOOK_URL: webhook };
function fakeDb(rows, queries = []) {
  return () => ({ connect: async () => {}, query: async sql => { queries.push(sql); return { rows }; }, end: async () => {} });
}

test('disabled by default; explicit malformed or incomplete configuration fails closed', async () => {
  let touched = false;
  const deps = { makeClient: () => { touched = true; throw new Error(); }, send: () => { touched = true; throw new Error(); } };
  assert.equal(await run({ env: {}, ...deps }), 'disabled');
  assert.equal(await run({ env: { EAO_CHECKOUT_ALERT_ENABLED: 'false' }, ...deps }), 'disabled');
  await assert.rejects(run({ env: { EAO_CHECKOUT_ALERT_ENABLED: 'yes' }, ...deps }), /configuration invalid/);
  await assert.rejects(run({ env: { EAO_CHECKOUT_ALERT_ENABLED: 'true' }, ...deps }), /configuration invalid/);
  await assert.rejects(run({ env: { ...config, EAO_CHECKOUT_ALERT_WEBHOOK_URL: 'http://example.invalid' }, ...deps }), /configuration invalid/);
  assert.equal(touched, false);
});

test('clear runs use the report in a read-only transaction and do not notify', async () => {
  const queries = [];
  const result = await run({ env: config, makeClient: fakeDb([], queries), send: () => { throw new Error('unexpected delivery'); } });
  assert.equal(result, 'clear');
  assert.equal(queries[0], 'BEGIN READ ONLY');
  assert.match(queries[2], /FROM public\.payments AS p/);
  assert.equal(queries[3], 'ROLLBACK');
});

test('failures are nonzero and do not disclose provider or credential errors', async () => {
  const db = () => ({ connect: async () => { throw new Error('secret-canary'); }, end: async () => {} });
  await assert.rejects(run({ env: config, makeClient: db }), { message: 'Checkout alert database check failed' });
  const rows = [{ type: 'DONATION', checkout_state: 'UNKNOWN' }];
  await assert.rejects(run({ env: config, makeClient: fakeDb(rows), send: async () => { throw new Error('secret-canary'); } }), { message: 'Checkout alert delivery failed' });
  await assert.rejects(run({ env: config, makeClient: fakeDb(rows), send: async () => ({ ok: false }) }), { message: 'Checkout alert delivery failed' });
  await assert.rejects(run({ env: config, makeClient: fakeDb([{ type: 'OTHER', checkout_state: 'UNKNOWN' }]) }), { message: 'Checkout alert report unexpected' });
});

test('oneshot exit status and inert timer template are explicit', () => {
  const env = { ...process.env, EAO_CHECKOUT_ALERT_ENABLED: 'true' };
  delete env.EAO_CHECKOUT_ALERT_DATABASE_URL;
  delete env.EAO_CHECKOUT_ALERT_WEBHOOK_URL;
  const result = spawnSync(process.execPath, [join(__dirname, 'stale-checkout-alert.cjs')], { env, encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /configuration invalid/);
  const timer = readFileSync(join(__dirname, 'eao-checkout-alert.timer'), 'utf8');
  const service = readFileSync(join(__dirname, 'eao-checkout-alert.service'), 'utf8');
  assert.match(timer, /OnCalendar=\*-\*-\* \*:00,15,30,45:00/);
  assert.match(service, /Type=oneshot/);
  assert.match(service, /stale-checkout-alert\.cjs/);
});

test('isolated PostgreSQL report produces redacted repeat alerts without state changes', async () => {
  const url = process.env.TEST_DATABASE_URL || '';
  let safe = false;
  try { const u = new URL(url); safe = u.protocol === 'postgresql:' && u.hostname === '127.0.0.1' && u.port === '55439' && u.pathname === '/eao_checkout' && process.env.DATABASE_URL === url; } catch {}
  assert.ok(safe, 'Use only the dedicated loopback eao_checkout test database');
  const db = new Client({ connectionString: url });
  await db.connect();
  const id = `alert-test-${randomUUID()}`;
  const marker = `private-customer-${randomUUID()}`;
  const env = { ...config, EAO_CHECKOUT_ALERT_DATABASE_URL: url };
  const messages = [];
  const send = async (target, request) => { assert.equal(target, webhook); messages.push(request); return { ok: true }; };
  try {
    for (const [suffix, type, state] of [['d', 'DONATION', 'UNKNOWN'], ['s', 'SHOP', 'SUBMITTING']]) {
      await db.query(`INSERT INTO public.payments (id, type, merchant_reference, amount, currency, status, provider, checkout_state, metadata, created_at, updated_at)
        VALUES ($1, $2::"PaymentType", $3, 25000, 'UGX', 'PENDING', 'pesapal', $4, $5::jsonb, (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - interval '2 hours', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - interval '1 hour')`,
      [`${id}-${suffix}`, type, `${marker}-${suffix}`, state, JSON.stringify({ customer: marker })]);
    }
    const before = await db.query('SELECT * FROM public.payments WHERE id LIKE $1 ORDER BY id', [`${id}%`]);
    await db.query('BEGIN READ ONLY');
    await assert.rejects(db.query('UPDATE public.payments SET status = status WHERE id = $1', [`${id}-d`]));
    await db.query('ROLLBACK');
    assert.equal(await run({ env, send }), 'alerted');
    assert.equal(await run({ env, send }), 'alerted');
    assert.equal(messages.length, 2);
    const body = JSON.parse(messages[0].body);
    assert.ok(body.total >= 2);
    assert.ok(body.counts.DONATION.UNKNOWN >= 1);
    assert.ok(body.counts.SHOP.SUBMITTING >= 1);
    assert.match(body.text, /manual review/);
    assert.match(body.text, /Do not resubmit/);
    for (const secret of [id, marker, webhook, url, '25000', 'UGX']) assert.ok(!messages[0].body.includes(secret), `leaked ${secret}`);
    assert.equal(messages[0].redirect, 'error');
    const after = await db.query('SELECT * FROM public.payments WHERE id LIKE $1 ORDER BY id', [`${id}%`]);
    assert.deepEqual(after.rows, before.rows);
  } finally {
    await db.query('DELETE FROM public.payments WHERE id LIKE $1', [`${id}%`]);
    await db.end();
  }
});
