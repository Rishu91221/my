const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const c = load('security/csrf.rules');

const base = { allowedOrigins: ['https://www.novahorizon.example'] };
const cookie = 'admin_session=abc';

test('safe methods are never blocked', () => {
  assert.equal(c.csrfDecision({ ...base, method: 'GET', cookieHeader: cookie, origin: 'https://evil.example' }).allowed, true);
});

test('a request with no session cookie is allowed, since it has no authority to forge', () => {
  assert.equal(c.csrfDecision({ ...base, method: 'POST', origin: 'https://evil.example' }).allowed, true);
});

test('a cookie-carrying POST from an allowed origin is allowed', () => {
  assert.equal(c.csrfDecision({ ...base, method: 'POST', cookieHeader: cookie, origin: 'https://www.novahorizon.example' }).allowed, true);
});

test('origin matching ignores case and a trailing slash', () => {
  assert.equal(c.csrfDecision({ ...base, method: 'PUT', cookieHeader: cookie, origin: 'https://WWW.novahorizon.example/' }).allowed, true);
});

test('a sibling subdomain (same site, other origin) is refused', () => {
  const d = c.csrfDecision({ ...base, method: 'POST', cookieHeader: cookie, origin: 'https://blog.novahorizon.example' });
  assert.equal(d.allowed, false);
  assert.equal(d.reason, 'origin not allowed');
});

test('an opaque null origin is refused', () => {
  assert.equal(c.csrfDecision({ ...base, method: 'DELETE', cookieHeader: cookie, origin: 'null' }).allowed, false);
});

test('without Origin, only same-origin fetch metadata passes', () => {
  assert.equal(c.csrfDecision({ ...base, method: 'POST', cookieHeader: cookie, secFetchSite: 'same-origin' }).allowed, true);
  assert.equal(c.csrfDecision({ ...base, method: 'POST', cookieHeader: cookie, secFetchSite: 'same-site' }).allowed, false);
  assert.equal(c.csrfDecision({ ...base, method: 'POST', cookieHeader: cookie, secFetchSite: 'cross-site' }).allowed, false);
  assert.equal(c.csrfDecision({ ...base, method: 'POST', cookieHeader: cookie }).allowed, false);
});

test('the client portal cookie counts as a session cookie', () => {
  assert.equal(c.hasSessionCookie('theme=dark; client_session=xyz'), true);
  assert.equal(c.csrfDecision({ ...base, method: 'POST', cookieHeader: 'client_session=xyz', origin: 'https://evil.example' }).allowed, false);
});

test('a look-alike cookie name does not count', () => {
  assert.equal(c.hasSessionCookie('xadmin_session=1'), false);
});

test('an unparseable allowlist entry is ignored, not trusted', () => {
  assert.equal(c.normalizeOrigin('not a url'), null);
  assert.equal(c.normalizeOrigin('javascript:alert(1)'), null);
});
