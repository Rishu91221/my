const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const rz = load('integrations/payments/razorpay.rules');
const wa = load('integrations/whatsapp/whatsapp.rules');
const ou = load('integrations/oauth/oauth.rules');

test('only a captured payment with an amount and an invoice receipt is applied', () => {
  const good = { id: 'evt_ABCD1234', event: 'payment.captured', paymentId: 'pay_9', amountMinor: 118000, receipt: 'INV-2026-0001' };
  assert.equal(rz.shouldApplyCapture(good), true);
  assert.equal(rz.shouldApplyCapture({ ...good, event: 'payment.failed' }), false);
  assert.equal(rz.shouldApplyCapture({ ...good, receipt: null }), false);
  assert.equal(rz.shouldApplyCapture({ ...good, paymentId: null }), false);
  assert.equal(rz.shouldApplyCapture({ ...good, amountMinor: 0 }), false);
});

test('phone numbers compare on digits, so spacing and plus signs do not matter', () => {
  assert.equal(wa.phoneDigits('+91 98765-43210'), '919876543210');
  assert.equal(wa.phoneDigits('919876543210'), wa.phoneDigits('+91 (98765) 43210'));
});

test('refresh form renews a token with the refresh_token grant', () => {
  const f = ou.buildRefreshForm('client', 'secret', 'refresh-1');
  assert.equal(f.get('grant_type'), 'refresh_token');
  assert.equal(f.get('refresh_token'), 'refresh-1');
  assert.equal(f.get('client_secret'), 'secret');
});
