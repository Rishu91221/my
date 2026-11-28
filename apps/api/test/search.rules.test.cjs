const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const s = load('search/search.rules');

test('query is trimmed and internal spaces collapse', () => {
  assert.deepEqual(s.normaliseQuery('  acme   corp  '), { ok: true, value: 'acme corp' });
});

test('control characters become spaces', () => {
  assert.deepEqual(s.normaliseQuery('acme\u0000\tcorp'), { ok: true, value: 'acme corp' });
});

test('too-short and too-long queries are refused', () => {
  assert.equal(s.normaliseQuery(' a ').ok, false);
  assert.equal(s.normaliseQuery('x'.repeat(s.MAX_QUERY_LENGTH + 1)).ok, false);
  assert.equal(s.normaliseQuery('x'.repeat(s.MAX_QUERY_LENGTH)).ok, true);
});

test('non-string input is refused', () => {
  assert.equal(s.normaliseQuery(undefined).ok, false);
  assert.equal(s.normaliseQuery(42).ok, false);
});

test('LIKE wildcards in the query are escaped so they match literally', () => {
  assert.equal(s.likePattern('50%_off'), '%50\\%\\_off%');
  assert.equal(s.likePattern('a\\b'), '%a\\\\b%');
});

test('email detection needs an @ and a dotted domain', () => {
  assert.equal(s.looksLikeEmail('priya@example.com'), true);
  assert.equal(s.looksLikeEmail('priya@example'), false);
  assert.equal(s.looksLikeEmail('priya example@x.com'), false);
  assert.equal(s.looksLikeEmail('acme corp'), false);
});

test('every search group has a result cap and a known name', () => {
  assert.ok(s.RESULTS_PER_GROUP > 0);
  assert.ok(s.SEARCH_GROUPS.includes('contacts'));
  assert.equal(s.SEARCH_GROUPS.length, 7);
});
