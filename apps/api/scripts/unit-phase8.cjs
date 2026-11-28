/**
 * Unit checks for session 15: email requests, skill normalisation, review rules, maintenance
 * contracts and content locales.
 * Run: node scripts/unit-phase8.cjs   (needs the devDependency "typescript" from npm ci)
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

const email = load('outbox/email.rules');
const skills = load('workforce/skills.rules');
const mc = load('maintenance/maintenance.rules');
const loc = load('content/locale.rules');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

check('email: request carries the recipient as a list and a trimmed subject', () => {
  const r = email.resendRequest({ to: 'a@b.co', from: 'hello@nova.example', subject: '  Hi  ', text: 'Body' });
  assert.equal(r.url, 'https://api.resend.com/emails');
  const body = JSON.parse(r.body);
  assert.deepEqual(body.to, ['a@b.co']);
  assert.equal(body.subject, 'Hi');
});

check('email: bad recipients, senders, subjects and empty bodies are refused', () => {
  const ok = { to: 'a@b.co', from: 'hello@nova.example', subject: 'Hi', text: 'x' };
  assert.throws(() => email.resendRequest({ ...ok, to: 'not-an-address' }), /recipient/);
  assert.throws(() => email.resendRequest({ ...ok, from: 'nope' }), /EMAIL_FROM/);
  assert.throws(() => email.resendRequest({ ...ok, subject: '   ' }), /subject/);
  assert.throws(() => email.resendRequest({ ...ok, text: '  ' }), /empty/);
});

check('skills: normalised, de-duplicated, sorted', () => {
  const r = skills.normalizeSkills(['  React ', 'react', 'Node.js', 'C++', 'node.js']);
  assert.deepEqual(r, { ok: true, skills: ['c++', 'node.js', 'react'] });
});

check('skills: refuses non-text, long, empty and unusual characters', () => {
  assert.equal(skills.normalizeSkills('react').ok, false);
  assert.equal(skills.normalizeSkills([42]).ok, false);
  assert.equal(skills.normalizeSkills(['']).ok, false);
  assert.equal(skills.normalizeSkills(['x'.repeat(41)]).ok, false);
  assert.equal(skills.normalizeSkills(['<script>']).ok, false);
});

check('reviews: period formats and rating bounds', () => {
  const base = { period: '2026-Q3', rating: 4 };
  assert.equal(skills.validReview(base).ok, true);
  assert.equal(skills.validReview({ ...base, period: '2026-H1' }).ok, true);
  assert.equal(skills.validReview({ ...base, period: '2026' }).ok, true);
  assert.equal(skills.validReview({ ...base, period: '2026-Q5' }).ok, false);
  assert.equal(skills.validReview({ ...base, rating: 0 }).ok, false);
  assert.equal(skills.validReview({ ...base, rating: 3.5 }).ok, false);
});

check('contracts: dates, fee and hours are checked', () => {
  const good = { name: 'Care plan', tier: 'standard', startDate: '2026-01-01', endDate: '2027-01-01', monthlyFeeMinor: 500000, hoursPerMonth: 10 };
  assert.equal(mc.validateContract(good).ok, true);
  assert.equal(mc.validateContract({ ...good, endDate: '2025-12-31' }).ok, false);
  assert.equal(mc.validateContract({ ...good, tier: 'gold' }).ok, false);
  assert.equal(mc.validateContract({ ...good, monthlyFeeMinor: 1.5 }).ok, false);
  assert.equal(mc.validateContract({ ...good, monthlyFeeMinor: -1 }).ok, false);
  assert.equal(mc.validateContract({ ...good, hoursPerMonth: 745 }).ok, false);
});

check('contracts: expiring window counts whole days and ignores past ends', () => {
  assert.equal(mc.daysBetween('2026-11-27', '2026-12-07'), 10);
  assert.equal(mc.isExpiringSoon('2026-12-07', '2026-11-27', 30), true);
  assert.equal(mc.isExpiringSoon('2026-12-31', '2026-11-27', 30), false);
  assert.equal(mc.isExpiringSoon('2026-11-01', '2026-11-27', 30), false);
});

check('locales: region tags map to base languages; unknown locales fall back to English', () => {
  assert.equal(loc.normalizeLocale('fr-CA'), 'fr');
  assert.equal(loc.normalizeLocale('DE_at'), 'de');
  assert.equal(loc.normalizeLocale('xx'), 'en');
  assert.equal(loc.normalizeLocale(undefined), 'en');
});

check('locales: translations use their own key; English keeps the bare key', () => {
  assert.equal(loc.localizedKey('homepage', 'fr'), 'homepage@fr');
  assert.equal(loc.localizedKey('homepage', 'en'), 'homepage');
});

console.log(`\n${passed} checks passed`);
