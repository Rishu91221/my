// Board refusal list: how many blocked moves a request may ask for (blueprint section 9).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const { blockedListLimit, BLOCKED_LIST_DEFAULT, BLOCKED_LIST_MAX } = load('project-ops/wip.rules');

test('missing or non-numeric request uses the default', () => {
  assert.equal(blockedListLimit(undefined), BLOCKED_LIST_DEFAULT);
  assert.equal(blockedListLimit('50'), BLOCKED_LIST_DEFAULT);
  assert.equal(blockedListLimit(NaN), BLOCKED_LIST_DEFAULT);
});

test('zero, negative and fractional requests fall back to the default', () => {
  assert.equal(blockedListLimit(0), BLOCKED_LIST_DEFAULT);
  assert.equal(blockedListLimit(-5), BLOCKED_LIST_DEFAULT);
  assert.equal(blockedListLimit(2.5), BLOCKED_LIST_DEFAULT);
});

test('valid requests pass through, and huge requests are clamped to the maximum', () => {
  assert.equal(blockedListLimit(1), 1);
  assert.equal(blockedListLimit(BLOCKED_LIST_MAX), BLOCKED_LIST_MAX);
  assert.equal(blockedListLimit(BLOCKED_LIST_MAX + 1), BLOCKED_LIST_MAX);
  assert.equal(blockedListLimit(1e9), BLOCKED_LIST_MAX);
});
