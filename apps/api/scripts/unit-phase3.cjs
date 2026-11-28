/**
 * Unit checks for blueprint sections 9, 10, 13 and 22. Pure rules only.
 * Run: node scripts/unit-phase3.cjs   (needs the devDependency "typescript" from npm ci)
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

const cms = load('cms/cms.rules');
const gov = load('projects/governance.rules');
const people = load('workforce/people.rules');
const ip = load('security/ip.rules');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}
const d = (s) => new Date(s);

check('cms: schedule must be future and within a year', () => {
  const now = d('2026-11-27T10:00:00Z');
  assert.equal(cms.canSchedule(d('2026-11-27T09:00:00Z'), now).ok, false);
  assert.equal(cms.canSchedule(d('2026-12-01T10:00:00Z'), now).ok, true);
  assert.equal(cms.canSchedule(d('2028-01-01T00:00:00Z'), now).ok, false);
  assert.equal(cms.canSchedule(new Date('nope'), now).ok, false);
});
check('cms: only drafts and scheduled revisions can go live', () => {
  assert.equal(cms.canPublish('draft'), true);
  assert.equal(cms.canPublish('scheduled'), true);
  assert.equal(cms.canPublish('published'), false);
  assert.equal(cms.canPublish('superseded'), false);
});
check('cms: a scheduled revision is due only once its time has passed', () => {
  const now = d('2026-12-01T10:00:00Z');
  assert.equal(cms.isDueForPublish({ status: 'scheduled', scheduledAt: d('2026-12-01T09:59:00Z') }, now), true);
  assert.equal(cms.isDueForPublish({ status: 'scheduled', scheduledAt: d('2026-12-01T10:01:00Z') }, now), false);
  assert.equal(cms.isDueForPublish({ status: 'draft', scheduledAt: d('2026-11-01T00:00:00Z') }, now), false);
});
check('cms: revision numbers count up from the highest existing', () => {
  assert.equal(cms.nextRevisionNumber([]), 1);
  assert.equal(cms.nextRevisionNumber([1, 2, 7]), 8);
});
check('cms: changed keys list only what differs, sorted; first publish lists everything', () => {
  assert.deepEqual(cms.changedKeys({ a: 1, b: { x: 1 } }, { a: 1, b: { x: 2 }, c: 'new' }), ['b', 'c']);
  assert.deepEqual(cms.changedKeys(null, { z: 1, a: 2 }), ['a', 'z']);
  assert.deepEqual(cms.changedKeys({ a: 1 }, { a: 1 }), []);
});
check('cms: oversized payloads are refused', () => {
  assert.equal(cms.payloadTooLarge({ small: true }), false);
  assert.equal(cms.payloadTooLarge('x'.repeat(cms.MAX_PAYLOAD_BYTES + 1)), true);
});

check('governance: risk scores and levels', () => {
  assert.equal(gov.riskScore(5, 4), 20);
  assert.equal(gov.riskLevel(20), 'critical');
  assert.equal(gov.riskLevel(12), 'high');
  assert.equal(gov.riskLevel(6), 'medium');
  assert.equal(gov.riskLevel(5), 'low');
  assert.equal(gov.validScale(0), false);
  assert.equal(gov.validScale(3.5), false);
  assert.equal(gov.validScale(5), true);
});
check('governance: four-eyes on change requests and only approved changes apply', () => {
  assert.equal(gov.canDecideChange('requested', 'rishabh', 'rishabh').ok, false);
  assert.equal(gov.canDecideChange('requested', 'rishabh', 'sara').ok, true);
  assert.equal(gov.canDecideChange('approved', 'rishabh', 'sara').ok, false, 'already decided');
  assert.equal(gov.canApplyChange('approved').ok, true);
  assert.equal(gov.canApplyChange('requested').ok, false);
  assert.equal(gov.canApplyChange('applied').ok, false, 'no double apply');
});
check('governance: completion report counts open risks and approved budget impact only', () => {
  const r = gov.completion({
    tasksTotal: 8,
    tasksDone: 3,
    risks: [
      { status: 'open', level: 'critical' },
      { status: 'open', level: 'low' },
      { status: 'mitigated', level: 'high' },
    ],
    changes: [
      { status: 'applied', budgetImpactMinor: 50000 },
      { status: 'approved', budgetImpactMinor: 20000 },
      { status: 'requested', budgetImpactMinor: 90000 },
      { status: 'rejected', budgetImpactMinor: 70000 },
    ],
  });
  assert.equal(r.percentComplete, 38);
  assert.deepEqual(r.openRisksByLevel, { low: 1, medium: 0, high: 0, critical: 1 });
  assert.equal(r.approvedBudgetImpactMinor, 70000);
  assert.equal(r.appliedChanges, 1);
  assert.equal(gov.completion({ tasksTotal: 0, tasksDone: 0, risks: [], changes: [] }).percentComplete, 0);
});

check('people: offboarding needs every checklist item', () => {
  assert.equal(people.canOffboard(people.OFFBOARDING_ITEMS.slice(0, -1)).ok, false);
  assert.match(people.canOffboard(['access_revoked']).error, /exit_interview_done/);
  assert.equal(people.canOffboard([...people.OFFBOARDING_ITEMS]).ok, true);
});
check('people: punches alternate in and out, and cannot go backward or into the future', () => {
  const now = d('2026-11-27T12:00:00Z');
  assert.equal(people.canPunch(null, 'in', d('2026-11-27T09:00:00Z'), now).ok, true);
  assert.equal(people.canPunch(null, 'out', d('2026-11-27T09:00:00Z'), now).ok, false, 'clock in first');
  const last = { kind: 'in', at: d('2026-11-27T09:00:00Z') };
  assert.equal(people.canPunch(last, 'in', d('2026-11-27T10:00:00Z'), now).ok, false, 'already in');
  assert.equal(people.canPunch(last, 'out', d('2026-11-27T08:00:00Z'), now).ok, false, 'earlier than last');
  assert.equal(people.canPunch(last, 'out', d('2026-11-27T13:00:00Z'), now).ok, false, 'future');
  assert.equal(people.canPunch(last, 'out', d('2026-11-27T11:00:00Z'), now).ok, true);
});
check('people: worked minutes pair in and out, ignore an open session, and cap runaway sessions', () => {
  const punches = [
    { kind: 'in', at: d('2026-11-26T09:00:00Z') },
    { kind: 'out', at: d('2026-11-26T17:30:00Z') },
    { kind: 'in', at: d('2026-11-27T09:00:00Z') },
    { kind: 'out', at: d('2026-11-27T10:00:00Z') },
    { kind: 'in', at: d('2026-11-27T11:00:00Z') },
  ];
  assert.deepEqual(people.dailyMinutes(punches), { '2026-11-26': 510, '2026-11-27': 60 });
  const forgotten = [
    { kind: 'in', at: d('2026-11-20T08:00:00Z') },
    { kind: 'out', at: d('2026-11-22T08:00:00Z') },
  ];
  assert.equal(people.dailyMinutes(forgotten)['2026-11-20'], people.MAX_SESSION_MINUTES);
});

check('security: an empty allow-list leaves admin open; a set list admits only matches', () => {
  assert.equal(ip.ipAllowed('203.0.113.9', []), true);
  const rules = ip.parseAllowlist('203.0.113.0/24, 2001:db8::/32');
  assert.equal(ip.ipAllowed('203.0.113.77', rules), true);
  assert.equal(ip.ipAllowed('198.51.100.1', rules), false);
  assert.equal(ip.ipAllowed('2001:db8:1::5', rules), true);
  assert.equal(ip.ipAllowed('2001:db9::5', rules), false);
});
check('security: mapped IPv4 addresses match IPv4 rules; exact single addresses work', () => {
  const rules = ip.parseAllowlist('198.51.100.7');
  assert.equal(ip.ipAllowed('::ffff:198.51.100.7', rules), true);
  assert.equal(ip.ipAllowed('198.51.100.8', rules), false);
});
check('security: missing or malformed addresses fail closed', () => {
  const rules = ip.parseAllowlist('203.0.113.0/24');
  assert.equal(ip.ipAllowed(undefined, rules), false);
  assert.equal(ip.ipAllowed('not-an-ip', rules), false);
  assert.equal(ip.ipAllowed('203.0.113.1', ['203.0.113.0/99']), false);
  assert.equal(ip.ipAllowed('203.0.113.1', ['999.0.0.0/8']), false);
});

console.log(`\n${passed} checks passed`);
