const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const w = load('telemetry/budget-watch');
const lb = load('telemetry/latency-budget.rules');

test('a breach is sent once per cooldown, however many ticks see it', async () => {
  const sent = [];
  const watch = new w.BudgetWatch(new w.MemorySampleStore(), async (t) => sent.push(t));
  const t0 = 1_000_000;
  for (let i = 0; i < lb.EVALUATE_EVERY; i += 1) await watch.observe('GET', '/v1/content/:key', 900, t0);
  assert.equal(sent.length, 1, 'first tick sends');
  for (let i = 0; i < lb.EVALUATE_EVERY; i += 1) await watch.observe('GET', '/v1/content/:key', 900, t0 + 1000);
  assert.equal(sent.length, 1, 'inside the cooldown nothing is sent');
  for (let i = 0; i < lb.EVALUATE_EVERY; i += 1) await watch.observe('GET', '/v1/content/:key', 900, t0 + lb.BUDGET_ALERT_COOLDOWN_MS + 1);
  assert.equal(sent.length, 2, 'after the cooldown it alerts again');
  assert.match(sent[0], /public_read/);
});

test('no alert is sent when the budget is met', async () => {
  const sent = [];
  const watch = new w.BudgetWatch(new w.MemorySampleStore(), async (t) => sent.push(t));
  for (let i = 0; i < lb.EVALUATE_EVERY * 2; i += 1) await watch.observe('GET', '/v1/content/:key', 40, 1_000_000);
  assert.equal(sent.length, 0);
});

test('a store that fails never throws into the request path', async () => {
  const broken = {
    push: async () => { throw new Error('down'); },
    read: async () => { throw new Error('down'); },
    tick: async () => { throw new Error('down'); },
    claimAlert: async () => { throw new Error('down'); },
  };
  const watch = new w.BudgetWatch(broken, async () => {});
  await assert.doesNotReject(() => watch.observe('GET', '/v1/x', 10));
});

test('only the first claim for a class wins', async () => {
  const store = new w.MemorySampleStore();
  const cool = lb.BUDGET_ALERT_COOLDOWN_MS;
  assert.equal(await store.claimAlert('public_read', cool, 5_000_000), true);
  assert.equal(await store.claimAlert('public_read', cool, 5_000_001), false);
  assert.equal(await store.claimAlert('admin_read', cool, 5_000_001), true);
});
