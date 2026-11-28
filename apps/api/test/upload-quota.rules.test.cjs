// Upload quota gate (blueprint section 19).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const s = load('documents/storage.rules');

test('an upload that fits under the quota is allowed', () => {
  assert.equal(s.uploadWithinQuota({ totalBytes: 100, sizeBytes: 50, quotaBytes: 200 }).ok, true);
});

test('an upload that lands exactly on the quota is allowed', () => {
  assert.equal(s.uploadWithinQuota({ totalBytes: 150, sizeBytes: 50, quotaBytes: 200 }).ok, true);
});

test('an upload that would go over the quota is refused', () => {
  const r = s.uploadWithinQuota({ totalBytes: 151, sizeBytes: 50, quotaBytes: 200 });
  assert.equal(r.ok, false);
});

test('a quota already full refuses even a zero-byte upload', () => {
  assert.equal(s.uploadWithinQuota({ totalBytes: 200, sizeBytes: 0, quotaBytes: 200 }).ok, false);
});

test('a zero or negative quota refuses every upload', () => {
  assert.equal(s.uploadWithinQuota({ totalBytes: 0, sizeBytes: 1, quotaBytes: 0 }).ok, false);
  assert.equal(s.uploadWithinQuota({ totalBytes: 0, sizeBytes: 1, quotaBytes: -5 }).ok, false);
});
