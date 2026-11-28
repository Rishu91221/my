/**
 * End-to-end checks for the session 25 and session 22 features (blueprint sections 22, 24, 30, 12, 26).
 *
 * Needs a running API and its database, like e2e-crm-sales-portal.cjs. Run from apps/api after the API starts:
 *   NODE_PATH=$PWD/node_modules node scripts/e2e-session25.cjs
 *
 * Environment (all optional):
 *   API_BASE           default http://127.0.0.1:4000/v1
 *   ADMIN_USERNAME     default rishabh. Its 2FA must not be enrolled yet (POST /auth/setup runs once per user),
 *                      unless ADMIN_TOTP_SECRET is set. In CI use a separate user such as qa-owner, because the
 *                      CRM script already enrolls rishabh.
 *   ADMIN_PASSWORD     default a-long-passphrase-123 (same as the CRM script)
 *   ADMIN_SETUP_KEY    default setup-key-for-testing-only-123 (same as the CI env)
 *   ADMIN_TOTP_SECRET  base32 secret of an admin who already has 2FA. Skips POST /auth/setup.
 *   QA_TURNSTILE_TOKEN a token the API accepts. Set it only when the API runs with the Turnstile provider's
 *                      documented test secret. The script never sets, changes or bypasses Turnstile. Without it,
 *                      the checks that need Turnstile to pass are skipped and listed at the end.
 *
 * Contact for the privacy checks: created by POST /v1/admin/crm/contacts (the endpoint the CRM script uses).
 * The erase success path runs last and removes only that contact.
 *
 * CMS publish check: saves a draft of one content key (the key 'announcement' if it exists) that is the live
 * content plus one field, qaSession25, and publishes it. The other fields stay as they were.
 *
 * Skipped here, with the reason printed:
 *   - Turnstile-passing checks (privacy 202 and same-body, feedback 201) unless QA_TURNSTILE_TOKEN is set.
 *   - The query string is stored without the query: the admin summary has no path field, so this can only be
 *     read from the database. The pure rule is covered by unit-phase13.cjs (normalisePath).
 *   - R2 image uploads and the AI provider: not part of this script.
 */
const O = require('otpauth');

const B = (process.env.API_BASE || 'http://127.0.0.1:4000/v1').replace(/\/$/, '');
const USERNAME = process.env.ADMIN_USERNAME || 'rishabh';
const PASSWORD = process.env.ADMIN_PASSWORD || 'a-long-passphrase-123';
const SETUP_KEY = process.env.ADMIN_SETUP_KEY || 'setup-key-for-testing-only-123';
const TURNSTILE = process.env.QA_TURNSTILE_TOKEN || '';
const FAKE_TOKEN = 'qa-session25-not-a-turnstile-token';
const STAMP = Date.now().toString(36);
const FIELD = 'qaSession25';

const results = [];
const skipped = [];
const check = (name, ok, extra = '') => {
  results.push(!!ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
};
const skip = (name, why) => {
  skipped.push(name);
  console.log(`SKIP  ${name}  (${why})`);
};
const jar = (r) => (r.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');

async function call(method, path, { cookie, body } = {}) {
  const r = await fetch(B + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* not JSON: keep the text */ }
  return { status: r.status, data, text, headers: r.headers, cookies: jar(r) };
}

const totp = (label, secret) =>
  new O.TOTP({ issuer: 'Nova Horizon', label, algorithm: 'SHA1', digits: 6, period: 30, secret: O.Secret.fromBase32(secret) });

/** Same login as the CRM script: setup once for a new admin, then log in with a TOTP code. */
async function adminLogin() {
  let secret = process.env.ADMIN_TOTP_SECRET || '';
  if (!secret) {
    const boot = await call('POST', '/auth/setup', { body: { username: USERNAME, setupKey: SETUP_KEY } });
    if (boot.status < 200 || boot.status >= 300) {
      throw new Error(`2FA setup for ${USERNAME} returned ${boot.status}. Use a fresh admin or set ADMIN_TOTP_SECRET.`);
    }
    secret = boot.data.secret;
  }
  const T = totp(USERNAME, secret);
  const r = await call('POST', '/auth/login', { body: { username: USERNAME, password: PASSWORD, totpCode: T.generate() } });
  if (r.status !== 200 || !r.cookies.includes('admin_session=')) throw new Error(`admin login returned ${r.status}`);
  return { cookie: r.cookies, T };
}

const summary = (cookie) => call('GET', '/admin/telemetry/summary?days=7', { cookie });
const samplesFor = (s, metric) => (s.data?.vitals || []).find((v) => v.metric === metric)?.samples ?? 0;
const plainObject = (v) => v && typeof v === 'object' && !Array.isArray(v);

(async () => {
  // ---- Admin session
  const { cookie: A, T } = await adminLogin();
  check('admin logs in and gets an admin_session cookie', !!A.includes('admin_session='));

  // ---- Web vitals beacon (public, no session)
  let r = await call('POST', '/public/vitals', { body: { metric: 'LCP', value: 1800, path: '/services' } });
  check('vitals beacon with a valid body returns 204', r.status === 204, `status ${r.status}`);
  r = await call('POST', '/public/vitals', { body: { metric: 'XYZ', value: 1, path: '/' } });
  check('vitals beacon with an unknown metric returns 400', r.status === 400, `status ${r.status}`);
  const lcpBefore = samplesFor(await summary(A), 'LCP');
  r = await call('POST', '/public/vitals', { body: { metric: 'LCP', value: 2100, path: `/services/web-development?token=${STAMP}` } });
  check('vitals beacon with a query string in the path returns 204', r.status === 204, `status ${r.status}`);
  const lcpAfter = samplesFor(await summary(A), 'LCP');
  check('the query-string beacon is counted in the LCP samples', lcpAfter >= lcpBefore + 1, `${lcpBefore} to ${lcpAfter}`);
  skip('the stored path has no query string', 'the admin summary has no path field; check in the database or rely on unit-phase13');

  // ---- Telemetry summary
  r = await call('GET', '/admin/telemetry/summary?days=7');
  check('telemetry summary without a session returns 401', r.status === 401, `status ${r.status}`);
  const s = await summary(A);
  check('telemetry summary with a session returns 200', s.status === 200, `status ${s.status}`);
  const metrics = (s.data?.vitals || []).map((v) => v.metric).sort().join(',');
  check('telemetry summary has the five vitals', metrics === ['CLS', 'FCP', 'INP', 'LCP', 'TTFB'].join(','), metrics);
  check('telemetry summary has an api array', Array.isArray(s.data?.api));

  // ---- Public forms: validation and Turnstile required (no bypass)
  r = await call('POST', '/public/feedback', { body: { type: 'praise', title: 'QA check', details: 'Automated check.', turnstileToken: FAKE_TOKEN } });
  check('feedback with a bad type returns 400', r.status === 400, `status ${r.status}`);
  r = await call('POST', '/public/feedback', { body: { type: 'bug', title: 'QA check', details: 'Automated check.', turnstileToken: FAKE_TOKEN } });
  check('feedback with a fake Turnstile token returns 403', r.status === 403, `status ${r.status}`);
  r = await call('POST', '/public/privacy/requests', { body: { kind: 'delete', email: 'nobody@example.test', turnstileToken: FAKE_TOKEN } });
  check('privacy request with a bad kind returns 400', r.status === 400, `status ${r.status}`);
  r = await call('POST', '/public/privacy/requests', { body: { kind: 'export', email: 'nobody@example.test', turnstileToken: FAKE_TOKEN } });
  check('privacy request with a fake Turnstile token returns 403', r.status === 403, `status ${r.status}`);

  // ---- Admin privacy flow, on a contact this script creates
  const email = `qa25-${STAMP}@example.test`;
  const name = `QA Session 25 ${STAMP}`;
  r = await call('POST', '/admin/crm/contacts', { cookie: A, body: { name, email } });
  const contactId = r.data?.id;
  if (!Number.isInteger(contactId)) throw new Error(`could not create the QA contact (status ${r.status})`);
  check('create a contact for the privacy checks (POST /admin/crm/contacts)', contactId > 0, `id ${contactId}`);

  r = await call('GET', '/admin/privacy/requests');
  check('privacy request list without a session returns 401', r.status === 401, `status ${r.status}`);
  r = await call('GET', '/admin/privacy/requests', { cookie: A });
  check('privacy request list returns an array', r.status === 200 && Array.isArray(r.data), `status ${r.status}`);

  const contactBefore = await call('GET', `/admin/crm/contacts/${contactId}`, { cookie: A });
  check('the QA contact can be read before the privacy actions', contactBefore.status === 200 && JSON.stringify(contactBefore.data).includes(name), `status ${contactBefore.status}`);

  r = await call('GET', `/admin/privacy/contacts/${contactId}/export`, { cookie: A });
  const disposition = r.headers.get('content-disposition') || '';
  const contentType = r.headers.get('content-type') || '';
  check('export returns 200 with a JSON attachment header', r.status === 200 && /attachment/i.test(disposition) && /json/i.test(contentType), `status ${r.status}, ${disposition}`);
  check('export contains the contact email', JSON.stringify(r.data).includes(email));

  r = await call('POST', `/admin/privacy/contacts/${contactId}/erase`, { body: { totpCode: '000000', confirm: 'ERASE' } });
  check('erase without a session returns 401', r.status === 401, `status ${r.status}`);
  r = await call('POST', `/admin/privacy/contacts/${contactId}/erase`, { cookie: A, body: { totpCode: '000000', confirm: 'ERASE' } });
  check('erase without a valid 2FA code returns 401', r.status === 401, `status ${r.status}`);
  const contactAfterRefusal = await call('GET', `/admin/crm/contacts/${contactId}`, { cookie: A });
  check('the refused erase changed nothing', contactAfterRefusal.status === 200 && JSON.stringify(contactAfterRefusal.data) === JSON.stringify(contactBefore.data));

  if (TURNSTILE) {
    r = await call('POST', '/public/privacy/requests', { body: { kind: 'export', email: `unknown-${STAMP}@example.test`, turnstileToken: TURNSTILE } });
    const unknown = r;
    r = await call('POST', '/public/privacy/requests', { body: { kind: 'export', email, turnstileToken: TURNSTILE } });
    const known = r;
    check('privacy request for an unknown email returns 202', unknown.status === 202 && unknown.data?.ok === true, `status ${unknown.status}`);
    check('privacy requests for known and unknown emails get the same body', known.status === 202 && JSON.stringify(known.data) === JSON.stringify(unknown.data), `status ${known.status}`);
    r = await call('POST', '/public/feedback', { body: { type: 'bug', title: `QA check ${STAMP}`, details: 'Automated check from e2e-session25.cjs.', turnstileToken: TURNSTILE } });
    check('feedback with a valid body returns 201 and a SUP reference', r.status === 201 && /^SUP-\d+$/.test(r.data?.reference || ''), `status ${r.status}`);
  } else {
    skip('privacy request for an unknown email returns 202', 'needs QA_TURNSTILE_TOKEN');
    skip('privacy requests for known and unknown emails get the same body', 'needs QA_TURNSTILE_TOKEN');
    skip('feedback with a valid body returns 201 and a SUP reference', 'needs QA_TURNSTILE_TOKEN');
  }

  r = await call('POST', `/admin/privacy/contacts/${contactId}/erase`, { cookie: A, body: { totpCode: T.generate(), confirm: 'ERASE' } });
  check('erase with a valid 2FA code returns 200 with ok and erased', r.status === 200 && r.data?.ok === true && plainObject(r.data?.erased), `status ${r.status}`);
  const contactGone = await call('GET', `/admin/crm/contacts/${contactId}`, { cookie: A });
  check('after erase the QA contact name is no longer returned', !JSON.stringify(contactGone.data).includes(name), `status ${contactGone.status}`);

  // ---- Support analytics
  r = await call('GET', '/admin/support/analytics?days=30');
  check('support analytics without a session returns 401', r.status === 401, `status ${r.status}`);
  r = await call('GET', '/admin/support/analytics?days=30', { cookie: A });
  const sa = r.data || {};
  check('support analytics returns 200 with byCategory, byStatus, sla and csatAverage',
    r.status === 200 && 'byCategory' in sa && 'byStatus' in sa && 'csatAverage' in sa && plainObject(sa.sla) && 'breached' in sa.sla && 'atRisk' in sa.sla && 'onTrack' in sa.sla,
    `status ${r.status}`);

  // ---- CMS publish writes a before and after audit event with only the changed keys
  r = await call('GET', '/admin/cms/keys', { cookie: A });
  const keys = Array.isArray(r.data) ? r.data : [];
  const key = keys.includes('announcement') ? 'announcement' : keys[0];
  check('CMS key list is not empty', !!key, `key ${key}`);
  const live = await call('GET', `/content/${key}`);
  const liveContent = plainObject(live.data?.content) ? live.data.content : {};
  r = await call('POST', `/admin/cms/${key}/drafts`, { cookie: A, body: { data: { ...liveContent, [FIELD]: STAMP } } });
  const rev = r.data;
  check('save a draft with one added field', (r.status === 200 || r.status === 201) && Number.isInteger(rev?.id), `status ${r.status}`);
  r = await call('POST', `/admin/cms/revisions/${rev?.id}/publish`, { cookie: A, body: { totpCode: T.generate() } });
  const pub = r.data;
  check('publish reports only the changed key', r.status === 200 && JSON.stringify(pub?.changed) === JSON.stringify([FIELD]), `changed ${JSON.stringify(pub?.changed)}`);
  const changed = Array.isArray(pub?.changed) ? pub.changed : [];
  const audit = await call('GET', `/admin/security/audit?action=${encodeURIComponent(`cms.publish:${key}`)}&limit=50`, { cookie: A });
  const wanted = `cms.publish:${key}:${rev?.revisionNo}:changed=${changed.join(',')}`;
  const ev = (audit.data?.events || []).find((e) => e.action === wanted);
  check('audit list has the publish event', !!ev, wanted);
  const onlyChanged = (obj) => plainObject(obj) && Object.keys(obj).length > 0 && Object.keys(obj).every((k) => changed.includes(k));
  check('publish audit event has before and after with only the changed keys',
    !!ev && onlyChanged(ev.before) && onlyChanged(ev.after) && ev.after[FIELD] === STAMP,
    ev ? `before ${JSON.stringify(ev.before)}` : '');

  const n = results.filter(Boolean).length;
  console.log(`\n${n}/${results.length} checks passed`);
  if (skipped.length) console.log(`${skipped.length} skipped: ${skipped.join('; ')}`);
  process.exitCode = n === results.length ? 0 : 1;
})().catch((e) => { console.error('TEST CRASH', e); process.exit(1); });
