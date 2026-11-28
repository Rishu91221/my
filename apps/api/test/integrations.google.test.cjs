const { test } = require('node:test');
const assert = require('node:assert/strict');
const { generateKeyPairSync, createVerify } = require('node:crypto');
const { load } = require('./load-ts.cjs');

const auth = load('integrations/google/google-auth.rules');
const dates = load('integrations/google/google-dates.rules');
const ga = load('integrations/google/google-analytics.rules');
const gsc = load('integrations/google/search-console.rules');

const NOW = new Date('2026-11-28T06:00:00Z'); // 11:30 in India
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const account = { clientEmail: 'reports@nova-test.iam.gserviceaccount.com', privateKey };
const SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';

test('assertion is a three-part RS256 JWT with the right claims', () => {
  const jwt = auth.buildAssertion(account, SCOPE, 1_800_000_000);
  const [h, c, s] = jwt.split('.');
  assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url').toString()), { alg: 'RS256', typ: 'JWT' });
  const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
  assert.equal(claims.iss, account.clientEmail);
  assert.equal(claims.scope, SCOPE);
  assert.equal(claims.aud, auth.TOKEN_URL);
  assert.equal(claims.exp - claims.iat, 3600);
  const v = createVerify('RSA-SHA256');
  v.update(`${h}.${c}`);
  assert.equal(v.verify(publicKey, Buffer.from(s, 'base64url')), true);
});

test('assertion lifetime is capped at one hour', () => {
  const claims = JSON.parse(Buffer.from(auth.buildAssertion(account, SCOPE, 0, 99999).split('.')[1], 'base64url').toString());
  assert.equal(claims.exp, 3600);
});

test('assertion refuses a bad email, a non-PEM key and an empty scope', () => {
  assert.throws(() => auth.buildAssertion({ ...account, clientEmail: 'nope' }, SCOPE, 0));
  assert.throws(() => auth.buildAssertion({ ...account, privateKey: 'abc' }, SCOPE, 0));
  assert.throws(() => auth.buildAssertion(account, '  ', 0));
});

test('token response must carry a token and a lifetime', () => {
  assert.deepEqual(auth.parseTokenResponse({ access_token: 'ya29.abcdefghijk', expires_in: 3599 }, 100), {
    accessToken: 'ya29.abcdefghijk',
    expiresAtSec: 3699,
  });
  assert.throws(() => auth.parseTokenResponse({ expires_in: 10 }, 0));
  assert.throws(() => auth.parseTokenResponse({ access_token: 'ya29.abcdefghijk' }, 0));
  assert.throws(() => auth.parseTokenResponse(null, 0));
});

test('cached token is reused only while more than a minute remains', () => {
  assert.equal(auth.tokenStillValid(1000, 900), true);
  assert.equal(auth.tokenStillValid(1000, 950), false);
});

test('reporting days run to today in India time and are clamped', () => {
  assert.deepEqual(dates.istDateRange(7, NOW), { startDate: '2026-11-22', endDate: '2026-11-28' });
  assert.equal(dates.istDateRange(0, NOW).startDate, dates.istDateRange(28, NOW).startDate);
  assert.equal(dates.istDateRange(9999, NOW).startDate, '2025-11-29');
});

test('isIsoDate rejects impossible dates', () => {
  assert.equal(dates.isIsoDate('2026-02-28'), true);
  assert.equal(dates.isIsoDate('2026-02-30'), false);
  assert.equal(dates.isIsoDate('28/11/2026'), false);
});

test('GA request body uses listed dimensions and metrics only', () => {
  const body = ga.buildRunReportBody({ startDate: '2026-11-01', endDate: '2026-11-28', dimensions: ['date'], metrics: ['sessions'] });
  assert.equal(body.ok, true);
  assert.deepEqual(body.value.dimensions, [{ name: 'date' }]);
  assert.equal(ga.buildRunReportBody({ startDate: '2026-11-01', endDate: '2026-11-28', dimensions: ['country'], metrics: ['sessions'] }).ok, false);
  assert.equal(ga.buildRunReportBody({ startDate: '2026-11-01', endDate: '2026-11-28', dimensions: ['date'], metrics: ['revenue'] }).ok, false);
});

test('GA request refuses reversed and over-long ranges and clamps row limits', () => {
  assert.equal(ga.buildRunReportBody({ startDate: '2026-11-28', endDate: '2026-11-01', dimensions: ['date'], metrics: ['sessions'] }).ok, false);
  assert.equal(ga.buildRunReportBody({ startDate: '2025-01-01', endDate: '2026-11-28', dimensions: ['date'], metrics: ['sessions'] }).ok, false);
  const big = ga.buildRunReportBody({ startDate: '2026-11-01', endDate: '2026-11-02', dimensions: ['date'], metrics: ['sessions'], limit: 99999 });
  assert.equal(big.value.limit, ga.GA_MAX_ROWS);
});

test('GA response parses rows and refuses bad metrics', () => {
  const good = { rows: [{ dimensionValues: [{ value: '20261127' }], metricValues: [{ value: '42' }, { value: '30' }, { value: '99' }] }] };
  assert.deepEqual(ga.parseRunReport(good, 1, 3).value, [{ dimensions: ['20261127'], metrics: [42, 30, 99] }]);
  assert.deepEqual(ga.parseRunReport({}, 1, 3).value, []);
  const bad = { rows: [{ dimensionValues: [{ value: 'x' }], metricValues: [{ value: 'abc' }, { value: '1' }, { value: '1' }] }] };
  assert.equal(ga.parseRunReport(bad, 1, 3).ok, false);
  assert.equal(ga.parseRunReport({ rows: [{ dimensionValues: [], metricValues: [] }] }, 1, 3).ok, false);
});

test('Search Console body refuses future end dates and data older than 16 months', () => {
  assert.equal(gsc.buildSearchAnalyticsBody({ startDate: '2026-11-01', endDate: '2026-12-01', dimensions: ['query'] }, NOW).ok, false);
  assert.equal(gsc.buildSearchAnalyticsBody({ startDate: '2024-01-01', endDate: '2024-02-01', dimensions: ['query'] }, NOW).ok, false);
  assert.equal(gsc.buildSearchAnalyticsBody({ startDate: '2026-11-01', endDate: '2026-11-28', dimensions: ['query'] }, NOW).ok, true);
});

test('Search Console body limits dimensions and row count', () => {
  assert.equal(gsc.buildSearchAnalyticsBody({ startDate: '2026-11-01', endDate: '2026-11-28', dimensions: ['email'] }, NOW).ok, false);
  const body = gsc.buildSearchAnalyticsBody({ startDate: '2026-11-01', endDate: '2026-11-28', dimensions: ['page'], rowLimit: 5000 }, NOW);
  assert.equal(body.value.rowLimit, gsc.GSC_MAX_ROWS);
  assert.equal(Object.prototype.hasOwnProperty.call(body.value, 'dimension'), false);
});

test('Search Console response parses rows and rejects non-numeric metrics', () => {
  const good = { rows: [{ keys: ['/services'], clicks: 12, impressions: 340, ctr: 0.035, position: 4.2 }] };
  assert.deepEqual(gsc.parseSearchAnalytics(good, 1).value, [{ keys: ['/services'], clicks: 12, impressions: 340, ctr: 0.035, position: 4.2 }]);
  assert.equal(gsc.parseSearchAnalytics({ rows: [{ keys: ['a'], clicks: 'x', impressions: 1, ctr: 0, position: 1 }] }, 1).ok, false);
  assert.equal(gsc.parseSearchAnalytics({ rows: [{ keys: ['a', 'b'], clicks: 1, impressions: 1, ctr: 0, position: 1 }] }, 1).ok, false);
});
