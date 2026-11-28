const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const b = load('telemetry/latency-budget.rules');

test('routes are classified into the five budget classes', () => {
  assert.equal(b.classifyRoute('GET', '/v1/content/homepage'), 'public_read');
  assert.equal(b.classifyRoute('GET', '/v1/admin/catalogue/services'), 'admin_read');
  assert.equal(b.classifyRoute('PUT', '/v1/admin/catalogue/services/seo'), 'admin_write');
  assert.equal(b.classifyRoute('POST', '/v1/webhooks/razorpay'), 'webhook');
  assert.equal(b.classifyRoute('POST', '/v1/admin/ai/requests'), 'ai_call');
  assert.equal(b.classifyRoute('GET', '/v1/admin/ai/requests'), 'admin_read');
});

test('query strings do not change the class', () => {
  assert.equal(b.classifyRoute('GET', '/v1/admin/search?q=acme'), 'admin_read');
});

test('a class with too few samples never reports a breach', () => {
  const slow = Array(5).fill(5000);
  const r = b.evaluateBudget('public_read', slow);
  assert.equal(r.enoughSamples, false);
  assert.equal(r.breached, false);
});

test('a p95 over budget with enough samples is a breach', () => {
  const samples = Array(30).fill(100);
  samples[29] = 900;
  samples[28] = 900;
  const r = b.evaluateBudget('public_read', samples);
  assert.equal(r.breached, true);
  assert.equal(r.p95Ms, 900);
});

test('a p95 within budget is not a breach', () => {
  const r = b.evaluateBudget('admin_write', Array(25).fill(400));
  assert.equal(r.breached, false);
  assert.equal(r.p95Ms, 400);
});

test('empty input gives a null p95, not a made-up number', () => {
  const r = b.evaluateBudget('webhook', []);
  assert.equal(r.p95Ms, null);
  assert.equal(r.breached, false);
});

test('the alert text names only the class and the numbers', () => {
  const r = b.evaluateBudget('public_read', Array(25).fill(900));
  const msg = b.budgetAlertMessage(r);
  assert.match(msg, /public_read/);
  assert.match(msg, /budget 300 ms/);
  assert.equal(b.budgetAlertMessage(b.evaluateBudget('public_read', Array(25).fill(10))), null);
});

test('budget alerts respect the cooldown', () => {
  const r = b.evaluateBudget('public_read', Array(25).fill(900));
  const now = 10_000_000;
  assert.equal(b.shouldSendBudgetAlert(r, now - 1000, now), false);
  assert.equal(b.shouldSendBudgetAlert(r, now - b.BUDGET_ALERT_COOLDOWN_MS - 1, now), true);
});
