// Admin quota settings (blueprint section 19).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const s = load('documents/storage.rules');

test('a whole positive byte count is accepted', () => {
  assert.deepEqual(s.validateQuotaBytes(5 * 1024 ** 3), { ok: true, value: 5 * 1024 ** 3 });
});

test('zero, negative, fractional and non-numeric quotas are refused', () => {
  assert.equal(s.validateQuotaBytes(0).ok, false);
  assert.equal(s.validateQuotaBytes(-1).ok, false);
  assert.equal(s.validateQuotaBytes(1.5).ok, false);
  assert.equal(s.validateQuotaBytes('10').ok, false);
});

test('the ceiling is accepted and one byte above it is refused', () => {
  assert.equal(s.validateQuotaBytes(s.MAX_QUOTA_BYTES).ok, true);
  assert.equal(s.validateQuotaBytes(s.MAX_QUOTA_BYTES + 1).ok, false);
});

test('a stored quota overrides the environment default', () => {
  assert.equal(s.effectiveQuota(2048, '999'), 2048);
});

test('with no stored quota the environment value is used, then the default', () => {
  assert.equal(s.effectiveQuota(null, '4096'), 4096);
  assert.equal(s.effectiveQuota(null, undefined), s.DEFAULT_QUOTA_BYTES);
});
