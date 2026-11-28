const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const h = load('common/host.rules');

test('a plain hostname is lower-cased and kept', () => {
  assert.equal(h.normalizeHost('WWW.Example.com'), 'www.example.com');
});

test('the port and a trailing dot are removed', () => {
  assert.equal(h.normalizeHost('example.com:3000'), 'example.com');
  assert.equal(h.normalizeHost('example.com.'), 'example.com');
});

test('a forwarded list uses the first host the visitor typed', () => {
  assert.equal(h.normalizeHost('acme.test, proxy.internal'), 'acme.test');
});

test('IPv6 literals, empty values and anything with odd characters are refused', () => {
  assert.equal(h.normalizeHost('[::1]:4000'), null);
  assert.equal(h.normalizeHost(''), null);
  assert.equal(h.normalizeHost(undefined), null);
  assert.equal(h.normalizeHost('evil.com/path'), null);
  assert.equal(h.normalizeHost("a'b.com"), null);
});
