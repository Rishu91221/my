/**
 * Unit checks for blueprint section 26 (personal data requests, rules only) and section 12
 * (bug and feature requests, support analytics rules).
 * Run: NODE_PATH=<node_modules with typescript> node scripts/unit-phase16.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const cache = new Map();
function load(relative) {
  const file = path.resolve(__dirname, '..', 'src', relative) + '.ts';
  if (cache.has(file)) return cache.get(file).exports;
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const m = { exports: {} };
  cache.set(file, m);
  const dir = path.dirname(file);
  const req = (request) => {
    if (!request.startsWith('.')) return require(request);
    return load(path.relative(path.resolve(__dirname, '..', 'src'), path.resolve(dir, request)));
  };
  new Function('module', 'exports', 'require', js)(m, m.exports, req);
  return m.exports;
}

const p = load('privacy/privacy.rules');
const f = load('feedback/feedback.rules');
let passed = 0;
const check = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
};

check('public privacy request accepts export and erase, lower-cases the email, refuses other kinds', () => {
  const ok = p.publicRequestSchema.safeParse({ kind: 'export', email: ' Asha@Example.COM ', turnstileToken: 't' });
  assert.equal(ok.success, true);
  assert.equal(ok.data.email, 'asha@example.com');
  assert.equal(p.publicRequestSchema.safeParse({ kind: 'delete', email: 'a@b.co', turnstileToken: 't' }).success, false);
  assert.equal(p.publicRequestSchema.safeParse({ kind: 'erase', email: 'not-an-email', turnstileToken: 't' }).success, false);
});

check('erasure needs the literal confirmation word', () => {
  assert.equal(p.eraseSchema.safeParse({ confirm: 'ERASE' }).success, true);
  assert.equal(p.eraseSchema.safeParse({ confirm: 'erase' }).success, false);
  assert.equal(p.eraseSchema.safeParse({}).success, false);
});

check('replacement lookup hash and email can never be a real email hash', () => {
  assert.equal(p.erasedEmailHash(42), 'erased:42');
  assert.equal(p.erasedEmail(42), 'erased-42@erased.invalid');
  assert.equal(/^[0-9a-f]{64}$/.test(p.erasedEmailHash(42)), false);
});

check('the erasure plan keeps tax records and consent history, and replaces identity', () => {
  const byArea = Object.fromEntries(p.ERASURE_PLAN.map((i) => [i.area, i.action]));
  assert.equal(byArea['Contact name, email and phone'], 'replaced');
  assert.equal(byArea['Invoices and payments'], 'kept');
  assert.equal(byArea['Consent history'], 'kept');
  assert.equal(p.ERASURE_PLAN.every((i) => i.reason.length > 0), true);
});

check('an erased contact is recognised so it cannot be erased twice', () => {
  assert.equal(p.isAlreadyErased(p.ERASED_NAME, 'abc'), true);
  assert.equal(p.isAlreadyErased('Asha', 'erased:7'), true);
  assert.equal(p.isAlreadyErased('Asha', 'abc'), false);
});

check('export filename carries the contact id and the date only', () => {
  assert.equal(p.exportFilename(9, new Date('2026-11-28T10:00:00Z')), 'nova-personal-data-contact-9-2026-11-28.json');
});

check('feedback form needs a type from the list, a real title and details, and an optional valid email', () => {
  const base = { type: 'bug', title: 'Login page is blank', details: 'It shows nothing after I press enter.', turnstileToken: 't' };
  assert.equal(f.feedbackSchema.safeParse(base).success, true);
  assert.equal(f.feedbackSchema.safeParse({ ...base, type: 'praise' }).success, false);
  assert.equal(f.feedbackSchema.safeParse({ ...base, title: 'hi' }).success, false);
  assert.equal(f.feedbackSchema.safeParse({ ...base, details: 'short' }).success, false);
  assert.equal(f.feedbackSchema.safeParse({ ...base, email: 'bad' }).success, false);
  assert.equal(f.feedbackSchema.safeParse({ ...base, email: '' }).success, true);
  assert.equal(f.feedbackSchema.parse({ ...base, email: 'Dev@Example.com' }).email, 'dev@example.com');
});

check('feedback ticket body keeps the reply address next to the details', () => {
  const body = f.feedbackBody({ type: 'feature', details: 'Add dark mode.', email: 'x@y.co' });
  assert.equal(body, 'Type: feature\nReply to: x@y.co\n\nAdd dark mode.');
  assert.equal(f.feedbackBody({ type: 'bug', details: 'Broken.' }), 'Type: bug\n\nBroken.');
});

check('analytics window defaults to 30 days and is capped at a year', () => {
  assert.equal(f.clampDays(undefined), 30);
  assert.equal(f.clampDays('7'), 7);
  assert.equal(f.clampDays('9999'), 365);
  assert.equal(f.clampDays('0'), 30);
});

check('SLA counts only open tickets, with breached and at-risk separated', () => {
  const now = new Date('2026-11-28T10:00:00Z');
  const h = (n) => new Date(now.getTime() + n * 3_600_000);
  const sla = f.slaSummary(
    [
      { status: 'open', resolutionDueAt: h(-1) },
      { status: 'pending', resolutionDueAt: h(2) },
      { status: 'open', resolutionDueAt: h(10) },
      { status: 'resolved', resolutionDueAt: h(-5) },
      { status: 'closed', resolutionDueAt: h(-5) },
    ],
    now,
  );
  assert.deepEqual(sla, { breached: 1, atRisk: 1, onTrack: 1 });
});

check('averages return null with no data and round to one decimal', () => {
  assert.equal(f.averageHours([]), null);
  const t = new Date('2026-11-28T00:00:00Z');
  const pair = (hours) => ({ from: t, to: new Date(t.getTime() + hours * 3_600_000) });
  assert.equal(f.averageHours([pair(1), pair(2)]), 1.5);
  assert.equal(f.averageHours([pair(1), pair(1), pair(2)]), 1.3);
});

check('CSAT average is null with no responses, and rounds to two decimals', () => {
  assert.deepEqual(f.csatSummary([]), { average: null, responses: 0 });
  assert.deepEqual(f.csatSummary([5, 4, 4]), { average: 4.33, responses: 3 });
});

check('counts ignore values outside the known list', () => {
  assert.deepEqual(f.countBy(['bug', 'bug', 'alien'], ['bug', 'feature']), { bug: 2, feature: 0 });
});

console.log(`\n${passed} checks passed`);
