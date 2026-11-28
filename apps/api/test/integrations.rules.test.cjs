const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash, createHmac } = require('node:crypto');
const { load } = require('./load-ts.cjs');

const common = load('integrations/common.rules');
const cal = load('integrations/google/google-calendar.rules');
const graph = load('integrations/microsoft/graph.rules');
const wa = load('integrations/whatsapp/whatsapp.rules');
const rzp = load('integrations/payments/razorpay.rules');
const tally = load('integrations/accounting/tally.rules');
const tracker = load('integrations/trackers/tracker.rules');
const oauth = load('integrations/oauth/oauth.rules');

const d = (s) => new Date(s);

// common
test('safeEqual matches only identical strings', () => {
  assert.equal(common.safeEqual('abc', 'abc'), true);
  assert.equal(common.safeEqual('abc', 'abd'), false);
  assert.equal(common.safeEqual('abc', 'abcd'), false);
});
test('checkWindow refuses reversed, empty and over-long windows', () => {
  assert.equal(common.checkWindow(d('2026-11-01'), d('2026-11-05'), 31).ok, true);
  assert.equal(common.checkWindow(d('2026-11-05'), d('2026-11-01'), 31).ok, false);
  assert.equal(common.checkWindow(d('2026-11-05'), d('2026-11-05'), 31).ok, false);
  assert.equal(common.checkWindow(d('2026-01-01'), d('2026-11-05'), 31).ok, false);
});

// Google Calendar
test('free/busy request needs a valid calendar id and a window of at most 31 days', () => {
  const r = cal.buildFreeBusyBody('team@example.com', d('2026-11-01T00:00:00Z'), d('2026-11-03T00:00:00Z'));
  assert.equal(r.ok, true);
  assert.equal(r.value.timeZone, 'Asia/Kolkata');
  assert.equal(cal.buildFreeBusyBody('a b', d('2026-11-01'), d('2026-11-02')).ok, false);
  assert.equal(cal.buildFreeBusyBody('team@example.com', d('2026-01-01'), d('2026-11-02')).ok, false);
});
test('free/busy response yields busy intervals and refuses inaccessible calendars', () => {
  const json = { calendars: { 'team@example.com': { busy: [{ start: '2026-11-02T04:00:00Z', end: '2026-11-02T05:00:00Z' }] } } };
  const r = cal.parseFreeBusy(json, 'team@example.com');
  assert.equal(r.ok, true);
  assert.equal(r.value.length, 1);
  assert.equal(cal.parseFreeBusy({ calendars: { x: { errors: [{ reason: 'notFound' }] } } }, 'x').ok, false);
  assert.equal(cal.parseFreeBusy({ calendars: {} }, 'x').ok, false);
  assert.equal(cal.parseFreeBusy({ calendars: { x: { busy: [{ start: 'bad', end: 'bad' }] } } }, 'x').ok, false);
});
test('a window is free unless a busy period overlaps it; touching edges do not count', () => {
  const busy = [{ start: d('2026-11-02T10:00:00Z'), end: d('2026-11-02T11:00:00Z') }];
  assert.equal(cal.isWindowFree(busy, d('2026-11-02T09:00:00Z'), d('2026-11-02T10:00:00Z')), true);
  assert.equal(cal.isWindowFree(busy, d('2026-11-02T10:30:00Z'), d('2026-11-02T12:00:00Z')), false);
});
test('event body checks title, duration, attendee count and email format', () => {
  const base = { title: 'Discovery call', start: d('2026-11-02T10:00:00Z'), end: d('2026-11-02T10:30:00Z') };
  assert.equal(cal.buildEventBody(base).ok, true);
  assert.equal(cal.buildEventBody({ ...base, title: 'x' }).ok, false);
  assert.equal(cal.buildEventBody({ ...base, end: d('2026-11-02T20:00:00Z') }).ok, false);
  assert.equal(cal.buildEventBody({ ...base, attendees: ['not-an-email'] }).ok, false);
  assert.equal(cal.buildEventBody({ ...base, attendees: Array.from({ length: 21 }, (_, i) => `a${i}@x.com`) }).ok, false);
});

// Microsoft Graph
test('token endpoint accepts a tenant GUID or domain and refuses anything else', () => {
  assert.equal(graph.tokenUrl('11111111-2222-3333-4444-555555555555').ok, true);
  assert.equal(graph.tokenUrl('novahorizon.onmicrosoft.com').ok, true);
  assert.equal(graph.tokenUrl('../evil').ok, false);
  assert.equal(graph.tokenUrl('a b').ok, false);
});
test('calendarView URL needs a GUID or email user and encodes it', () => {
  const r = graph.calendarViewUrl('priya@novahorizon.in', d('2026-11-01T00:00:00Z'), d('2026-11-03T00:00:00Z'));
  assert.equal(r.ok, true);
  assert.match(r.value, /users\/priya%40novahorizon\.in\/calendarView/);
  assert.match(r.value, /\$select=start,end,showAs,isCancelled&\$top=200$/);
  assert.equal(graph.calendarViewUrl('bad user', d('2026-11-01'), d('2026-11-02')).ok, false);
});
test('Graph date-times must be UTC; other zones are refused', () => {
  assert.equal(graph.parseGraphDateTime({ dateTime: '2026-11-02T10:00:00.0000000', timeZone: 'UTC' }).toISOString(), '2026-11-02T10:00:00.000Z');
  assert.equal(graph.parseGraphDateTime({ dateTime: '2026-11-02T15:30:00.0000000', timeZone: 'India Standard Time' }), null);
});
test('calendarView skips cancelled and free items and refuses bad times', () => {
  const json = {
    value: [
      { start: { dateTime: '2026-11-02T10:00:00', timeZone: 'UTC' }, end: { dateTime: '2026-11-02T11:00:00', timeZone: 'UTC' }, showAs: 'busy', isCancelled: false },
      { start: { dateTime: '2026-11-02T12:00:00', timeZone: 'UTC' }, end: { dateTime: '2026-11-02T13:00:00', timeZone: 'UTC' }, showAs: 'free', isCancelled: false },
      { start: { dateTime: '2026-11-02T14:00:00', timeZone: 'UTC' }, end: { dateTime: '2026-11-02T15:00:00', timeZone: 'UTC' }, showAs: 'busy', isCancelled: true },
    ],
  };
  assert.equal(graph.parseCalendarView(json).value.length, 1);
  assert.equal(graph.parseCalendarView({ value: [{ start: { dateTime: 'x', timeZone: 'UTC' }, end: { dateTime: 'y', timeZone: 'UTC' } }] }).ok, false);
});
test('Graph token response needs a token and a lifetime', () => {
  assert.equal(graph.parseGraphToken({ access_token: 'eyJ0eXAiOiJKV1QiLCJhbGciOi', expires_in: 3599 }, 100).expiresAtSec, 3699);
  assert.throws(() => graph.parseGraphToken({ expires_in: 10 }, 0));
});

// WhatsApp
test('phone numbers are normalised to digits and need a country code', () => {
  assert.deepEqual(wa.normalisePhone('+91 98765-43210'), { ok: true, value: '919876543210' });
  assert.equal(wa.normalisePhone('9876543210').ok, false);
  assert.equal(wa.normalisePhone('+12').ok, false);
});
test('template body validates name, language, count and parameter length', () => {
  const ok = wa.buildTemplateBody('919876543210', 'order_update', 'en_IN', ['INV-1']);
  assert.equal(ok.ok, true);
  assert.equal(ok.value.template.components[0].parameters[0].text, 'INV-1');
  assert.equal(wa.buildTemplateBody('919876543210', 'order_update', 'en', []).value.template.components.length, 0);
  assert.equal(wa.buildTemplateBody('919876543210', 'Bad Name', 'en', []).ok, false);
  assert.equal(wa.buildTemplateBody('919876543210', 'x', 'english', []).ok, false);
  assert.equal(wa.buildTemplateBody('919876543210', 'x', 'en', Array(11).fill('a')).ok, false);
  assert.equal(wa.buildTemplateBody('919876543210', 'x', 'en', ['']).ok, false);
});
test('handshake returns the challenge only for the right mode and token', () => {
  const q = { 'hub.mode': 'subscribe', 'hub.verify_token': 'secret-token', 'hub.challenge': '1158201444' };
  assert.deepEqual(wa.verifyChallenge(q, 'secret-token'), { ok: true, value: '1158201444' });
  assert.equal(wa.verifyChallenge(q, 'other').ok, false);
  assert.equal(wa.verifyChallenge({ ...q, 'hub.mode': 'ping' }, 'secret-token').ok, false);
});
test('Meta signature is checked over the raw bytes', () => {
  const raw = Buffer.from('{"object":"whatsapp_business_account"}');
  const sig = 'sha256=' + createHmac('sha256', 'app-secret').update(raw).digest('hex');
  assert.equal(wa.verifyMetaSignature(raw, sig, 'app-secret'), true);
  assert.equal(wa.verifyMetaSignature(raw, sig, 'wrong'), false);
  assert.equal(wa.verifyMetaSignature(raw, sig.slice(7), 'app-secret'), false);
  assert.equal(wa.verifyMetaSignature(raw, undefined, 'app-secret'), false);
});
test('inbound parsing keeps text messages and ignores status updates', () => {
  const payload = { entry: [{ changes: [{ value: { messages: [{ id: 'wamid.1', from: '919876543210', timestamp: '1', type: 'text', text: { body: 'Hi' } }] } }] }] };
  assert.deepEqual(wa.parseInbound(payload).value, [{ messageId: 'wamid.1', from: '919876543210', timestamp: '1', text: 'Hi' }]);
  assert.deepEqual(wa.parseInbound({ entry: [{ changes: [{ value: { statuses: [{ id: 'x' }] } }] }] }).value, []);
  assert.equal(wa.parseInbound({ entry: [{ changes: [{ value: { messages: [{ from: 'x' }] } }] }] }).ok, false);
});

// Razorpay
test('order body is whole paise between Rs 1 and Rs 1 crore with a safe receipt', () => {
  assert.equal(rzp.buildOrderBody(118000, 'INV-2026-0001').value.amount, 118000);
  assert.equal(rzp.buildOrderBody(118000, 'INV-2026-0001').value.currency, 'INR');
  assert.equal(rzp.buildOrderBody(10.5, 'INV').ok, false);
  assert.equal(rzp.buildOrderBody(99, 'INV').ok, false);
  assert.equal(rzp.buildOrderBody(1_000_000_001, 'INV').ok, false);
  assert.equal(rzp.buildOrderBody(100, 'bad receipt!').ok, false);
});
test('checkout signature is HMAC of order|payment', () => {
  const sig = createHmac('sha256', 'key-secret').update('order_1|pay_1').digest('hex');
  assert.equal(rzp.verifyCheckoutSignature('order_1', 'pay_1', sig, 'key-secret'), true);
  assert.equal(rzp.verifyCheckoutSignature('order_1', 'pay_2', sig, 'key-secret'), false);
});
test('webhook signature is HMAC of the raw body', () => {
  const raw = Buffer.from('{"event":"payment.captured"}');
  const sig = createHmac('sha256', 'hook').update(raw).digest('hex');
  assert.equal(rzp.verifyWebhookSignature(raw, sig, 'hook'), true);
  assert.equal(rzp.verifyWebhookSignature(raw, sig, 'nope'), false);
  assert.equal(rzp.verifyWebhookSignature(raw, undefined, 'hook'), false);
});
test('webhook event needs the event id header and reads the payment', () => {
  const body = { event: 'payment.captured', payload: { payment: { entity: { id: 'pay_9', amount: 118000, description: 'INV-2026-0001' } } } };
  const r = rzp.parseWebhookEvent(body, 'evt_ABCD1234');
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, { id: 'evt_ABCD1234', event: 'payment.captured', paymentId: 'pay_9', amountMinor: 118000, receipt: 'INV-2026-0001' });
  assert.equal(rzp.parseWebhookEvent(body, undefined).ok, false);
  assert.equal(rzp.parseWebhookEvent({ payload: {} }, 'evt_ABCD1234').ok, false);
});

// Tally
test('xml escaping covers the five markup characters', () => {
  assert.equal(tally.xmlEscape(`a&b<c>"d"'e'`), 'a&amp;b&lt;c&gt;&quot;d&quot;&apos;e&apos;');
});
const voucher = {
  company: 'Nova Horizon Pvt Ltd', voucherNumber: 'INV-2026-0001', date: d('2026-11-28T06:00:00Z'), partyName: 'Acme & Sons',
  lines: [{ description: 'Website build', amountMinor: 100000 }], subtotalMinor: 100000, taxMinor: 18000, totalMinor: 118000,
};
test('sales voucher balances and carries the right date, amounts and escaped names', () => {
  const r = tally.buildSalesVoucherXml(voucher);
  assert.equal(r.ok, true);
  const xml = r.value;
  assert.match(xml, /<DATE>20261128<\/DATE>/);
  assert.match(xml, /<AMOUNT>-1180\.00<\/AMOUNT>/);
  assert.match(xml, /<LEDGERNAME>Output GST<\/LEDGERNAME>/);
  assert.match(xml, /Acme &amp; Sons/);
  assert.match(xml, /<SVCURRENTCOMPANY>Nova Horizon Pvt Ltd<\/SVCURRENTCOMPANY>/);
});
test('sales voucher without tax has no GST ledger', () => {
  const xml = tally.buildSalesVoucherXml({ ...voucher, taxMinor: 0, totalMinor: 100000 }).value;
  assert.doesNotMatch(xml, /Output GST/);
});
test('sales voucher refuses lines that do not add up, unbalanced totals and odd numbers', () => {
  assert.equal(tally.buildSalesVoucherXml({ ...voucher, subtotalMinor: 99999 }).ok, false);
  assert.equal(tally.buildSalesVoucherXml({ ...voucher, totalMinor: 117999 }).ok, false);
  assert.equal(tally.buildSalesVoucherXml({ ...voucher, voucherNumber: 'INV 1 <x>' }).ok, false);
});

// Trackers
test('only bugs and feature requests become issues', () => {
  assert.deepEqual(tracker.labelsFor('bug'), ['bug']);
  assert.deepEqual(tracker.labelsFor('feature'), ['enhancement']);
  assert.equal(tracker.labelsFor('billing'), null);
  assert.equal(tracker.githubIssuePayload({ number: 'SUP-1', subject: 's', category: 'billing', priority: 'normal' }).ok, false);
});
test('issue body carries no personal details', () => {
  const body = tracker.buildIssueBody({ number: 'SUP-42', subject: 'Login fails', category: 'bug', priority: 'high' });
  assert.match(body, /SUP-42/);
  assert.doesNotMatch(body, /@/);
});
test('GitLab payload uses a comma-separated label string', () => {
  const p = tracker.gitlabIssuePayload({ number: 'SUP-1', subject: 'Crash', category: 'bug', priority: 'urgent' });
  assert.equal(p.value.labels, 'bug');
  assert.equal(p.value.title, '[SUP-1] Crash');
});
test('GitHub signature and GitLab token are checked, not just compared as text', () => {
  const raw = Buffer.from('{"action":"opened"}');
  const sig = 'sha256=' + createHmac('sha256', 'gh-secret').update(raw).digest('hex');
  assert.equal(tracker.verifyGithubSignature(raw, sig, 'gh-secret'), true);
  assert.equal(tracker.verifyGithubSignature(raw, sig, 'other'), false);
  assert.equal(tracker.verifyGitlabToken('gl-token', 'gl-token'), true);
  assert.equal(tracker.verifyGitlabToken('gl-tok', 'gl-token'), false);
  assert.equal(tracker.verifyGitlabToken(undefined, 'gl-token'), false);
});
test('repository must be owner/name, and delivery ids are checked', () => {
  assert.equal(tracker.repoIsValid('nova/website'), true);
  assert.equal(tracker.repoIsValid('nova'), false);
  assert.equal(tracker.repoIsValid('../etc/passwd'), false);
  assert.equal(tracker.deliveryId('abcd-1234').ok, true);
  assert.equal(tracker.deliveryId('').ok, false);
});

// OAuth
test('providers are known and the verifier and challenge match S256', () => {
  assert.equal(oauth.isProvider('google'), true);
  assert.equal(oauth.isProvider('yahoo'), false);
  const pkce = oauth.newPkce(() => Buffer.alloc(32, 7));
  assert.equal(pkce.verifier.length, 43);
  assert.equal(pkce.challenge, createHash('sha256').update(pkce.verifier).digest('base64url'));
});
test('authorize URL carries PKCE and refuses non-https redirects', () => {
  const r = oauth.buildAuthorizeUrl('google', 'client-1', 'https://api.example.com/cb', 'state-abc1234', 'chal');
  assert.equal(r.ok, true);
  const u = new URL(r.value);
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(u.searchParams.get('code_challenge'), 'chal');
  assert.equal(u.searchParams.get('response_type'), 'code');
  assert.equal(oauth.buildAuthorizeUrl('google', 'client-1', 'http://api.example.com/cb', 's', 'c').ok, false);
  assert.equal(oauth.buildAuthorizeUrl('google', '', 'https://api.example.com/cb', 's', 'c').ok, false);
});
test('token form includes the PKCE verifier', () => {
  const form = oauth.buildTokenForm('c', 's', 'https://x.example.com/cb', 'code1', 'verifier1');
  assert.equal(form.get('code_verifier'), 'verifier1');
  assert.equal(form.get('grant_type'), 'authorization_code');
});
test('state must match and be used within ten minutes', () => {
  const now = d('2026-11-28T06:00:00Z');
  assert.equal(oauth.stateIsValid({ createdAt: d('2026-11-28T05:55:00Z') }, 'abc12345', 'abc12345', now).ok, true);
  assert.equal(oauth.stateIsValid({ createdAt: d('2026-11-28T05:55:00Z') }, 'abc12345', 'xyz12345', now).ok, false);
  assert.equal(oauth.stateIsValid({ createdAt: d('2026-11-28T05:00:00Z') }, 'abc12345', 'abc12345', now).ok, false);
});
test('token response yields tokens and an expiry, and refuses a missing access token', () => {
  const now = d('2026-11-28T06:00:00Z');
  const r = oauth.parseOAuthTokens({ access_token: 'ya29.abcdefghijk', refresh_token: '1//r', expires_in: 3600, scope: 'openid' }, now);
  assert.equal(r.ok, true);
  assert.equal(r.value.expiresAt.toISOString(), '2026-11-28T07:00:00.000Z');
  assert.equal(r.value.refreshToken, '1//r');
  assert.equal(oauth.parseOAuthTokens({ expires_in: 60 }, now).ok, false);
});
