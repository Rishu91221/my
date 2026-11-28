/**
 * HTTP integration checks against a running API (the same server the CI api-e2e job starts).
 * Set INTEGRATION_API_URL, for example http://localhost:4000/v1. Without it, every check is skipped.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');

const BASE = process.env.INTEGRATION_API_URL;
const skip = BASE ? false : 'INTEGRATION_API_URL is not set';
const call = (path, init = {}) => fetch(BASE + path, { redirect: 'manual', ...init });

test('health answers and echoes a safe request id', { skip }, async () => {
  const r = await call('/health', { headers: { 'x-request-id': 'qa-req-0001' } });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-request-id'), 'qa-req-0001');
});

test('the database readiness check answers when the database is up', { skip }, async () => {
  const r = await call('/health/db');
  assert.equal(r.status, 200);
});

test('an unsafe client request id is replaced, not echoed', { skip }, async () => {
  const r = await call('/health', { headers: { 'x-request-id': '<script>x</script>' } });
  assert.notEqual(r.headers.get('x-request-id'), '<script>x</script>');
  assert.ok(r.headers.get('x-request-id'));
});

test('unknown routes return a JSON error with no stack trace', { skip }, async () => {
  const r = await call('/no-such-route-qa');
  assert.equal(r.status, 404);
  const body = await r.text();
  assert.doesNotMatch(body, /at \w+ \(|\.ts:\d+|stack/i);
});

test('an unknown content key is refused with a clear message', { skip }, async () => {
  const r = await call('/content/not-a-real-key');
  assert.equal(r.status, 404);
  const body = await r.json();
  assert.equal(body.message, 'Unknown content key');
});

test('admin endpoints refuse anonymous callers', { skip }, async () => {
  for (const path of ['/admin/analytics/overview', '/admin/webhooks', '/admin/ai/requests', '/admin/executive/alerts', '/admin/search?q=test']) {
    const r = await call(path);
    assert.ok([401, 403].includes(r.status), `${path} returned ${r.status}`);
  }
});

test('signed webhooks refuse unsigned requests', { skip }, async () => {
  const body = JSON.stringify({ event: 'payment.captured' });
  const headers = { 'Content-Type': 'application/json' };
  for (const path of ['/public/integrations/razorpay/webhook', '/public/integrations/github/webhook', '/public/integrations/whatsapp/webhook']) {
    const r = await call(path, { method: 'POST', headers, body });
    assert.notEqual(r.status, 200, `${path} accepted an unsigned request`);
  }
});

test('the WhatsApp verification handshake refuses a wrong token', { skip }, async () => {
  const r = await call('/public/integrations/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wrong-token&hub.challenge=123');
  assert.notEqual(r.status, 200);
});

test('the public consultant refuses a message without a verification token', { skip }, async () => {
  const r = await call('/public/ai/consultant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'Hello' }) });
  assert.equal(r.status, 400);
});

test('the public consultant refuses an empty body before any AI call', { skip }, async () => {
  const r = await call('/public/ai/consultant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(r.status, 400);
});

test('an oversized JSON body is refused', { skip }, async () => {
  const big = JSON.stringify({ message: 'x'.repeat(2 * 1024 * 1024) });
  const r = await call('/public/ai/consultant', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: big });
  assert.ok(r.status >= 400);
});
