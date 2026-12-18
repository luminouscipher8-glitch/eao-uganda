'use strict';
// One invocation per scheduler tick; this process never schedules itself.
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { Client } = require('pg');

const types = ['DONATION', 'SHOP'];
const states = ['SUBMITTING', 'UNKNOWN', 'RECOVERY_REQUIRED'];

async function run({ env = process.env, makeClient = config => new Client(config), send = globalThis.fetch } = {}) {
  const enabled = env.EAO_CHECKOUT_ALERT_ENABLED || '';
  if (enabled === '' || enabled === 'false') return 'disabled';
  if (enabled !== 'true') throw new Error('Checkout alert configuration invalid');
  const databaseUrl = env.EAO_CHECKOUT_ALERT_DATABASE_URL;
  const webhookUrl = env.EAO_CHECKOUT_ALERT_WEBHOOK_URL;
  try {
    const database = new URL(databaseUrl);
    const webhook = new URL(webhookUrl);
    if (!['postgres:', 'postgresql:'].includes(database.protocol) ||
        webhook.protocol !== 'https:' || webhook.username || webhook.password || webhook.hash) throw new Error();
  } catch { throw new Error('Checkout alert configuration invalid'); }

  let rows;
  let client;
  try {
    const sql = await readFile(join(__dirname, 'stale-checkouts.sql'), 'utf8');
    client = makeClient({ connectionString: databaseUrl, connectionTimeoutMillis: 10000 });
    await client.connect();
    await client.query('BEGIN READ ONLY');
    await client.query("SET LOCAL statement_timeout = '15s'");
    rows = (await client.query(sql)).rows;
    await client.query('ROLLBACK');
  } catch {
    throw new Error('Checkout alert database check failed');
  } finally {
    if (client) { try { await client.end(); } catch { /* Preserve the safe error. */ } }
  }

  const counts = Object.fromEntries(types.map(type => [type, Object.fromEntries(states.map(state => [state, 0]))]));
  for (const row of rows) {
    if (!types.includes(row.type) || !states.includes(row.checkout_state)) throw new Error('Checkout alert report unexpected');
    counts[row.type][row.checkout_state]++;
  }
  if (!rows.length) return 'clear';
  // Only fixed labels and aggregate integers leave the process. No report rows,
  // identifiers, metadata, credential-bearing URLs, provider response or errors.
  const payload = {
    text: `EAO: ${rows.length} stale checkout(s) need manual review. Run tools/recovery/stale-checkouts.sql and follow docs/checkout-recovery.md. Do not resubmit.`,
    total: rows.length,
    counts,
  };
  try {
    const response = await send(webhookUrl, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload), redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error();
  } catch { throw new Error('Checkout alert delivery failed'); }
  return 'alerted';
}

module.exports = { run };
if (require.main === module) {
  run().then(result => console.log(`Checkout alert: ${result}`))
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}
