/**
 * Unit checks for pure business rules: SLA, workforce dates and utilisation, analytics metrics and CSV.
 * Run: node scripts/unit-pure.cjs   (needs the devDependency "typescript" from npm ci)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(relative) {
  const file = path.join(__dirname, '..', 'src', relative);
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const m = { exports: {} };
  new Function('module', 'exports', 'require', js)(m, m.exports, require);
  return m.exports;
}

const sla = load('support/sla.ts');
const dates = load('workforce/dates.ts');
const metrics = load('analytics/metrics.ts');
const progress = load('projects/progress.ts');
const finance = load('finance/finance.math.ts');
const sessionRules = load('security/session-rules.ts');
let count = 0;
const check = (name, fn) => {
  fn();
  count += 1;
  console.log(`ok - ${name}`);
};

/* SLA */
check('deadlines follow the priority table', () => {
  const d = sla.deadlinesFor('normal', new Date('2026-11-27T10:00:00Z'));
  assert.equal(d.resolutionDueAt.toISOString(), '2026-11-30T10:00:00.000Z');
  assert.equal(d.firstResponseDueAt.toISOString(), '2026-11-27T22:00:00.000Z');
});
check('priority ladder stops at urgent', () => {
  assert.equal(sla.nextPriority('low'), 'normal');
  assert.equal(sla.nextPriority('urgent'), null);
});
check('overdue open ticket escalates one level with a fresh clock', () => {
  const now = new Date('2026-11-27T10:00:00Z');
  const t = { status: 'open', priority: 'high', resolutionDueAt: new Date('2026-11-27T09:00:00Z'), escalatedAt: null, resolvedAt: null };
  const e = sla.escalationFor(t, now);
  assert.equal(e.priority, 'urgent');
  assert.equal(e.resolutionDueAt.toISOString(), '2026-11-27T14:00:00.000Z');
});
check('escalation skips resolved, urgent, and not-yet-due tickets', () => {
  const now = new Date('2026-11-27T10:00:00Z');
  const base = { status: 'open', priority: 'high', resolutionDueAt: new Date('2026-11-27T09:00:00Z'), escalatedAt: null, resolvedAt: null };
  assert.equal(sla.escalationFor({ ...base, status: 'resolved' }, now), null);
  assert.equal(sla.escalationFor({ ...base, priority: 'urgent' }, now), null);
  assert.equal(sla.escalationFor({ ...base, resolutionDueAt: new Date('2026-11-28T00:00:00Z') }, now), null);
});
check('breach detection covers escalated, late-resolved and open-past-due', () => {
  const now = new Date('2026-11-27T10:00:00Z');
  const open = { status: 'open', priority: 'normal', resolutionDueAt: new Date('2026-11-26T00:00:00Z'), escalatedAt: null, resolvedAt: null };
  assert.equal(sla.wasResolutionBreached({ ...open, escalatedAt: now }, now), true);
  assert.equal(sla.wasResolutionBreached(open, now), true);
  const lateResolved = { ...open, status: 'resolved', resolvedAt: new Date('2026-11-27T00:00:00Z') };
  assert.equal(sla.wasResolutionBreached(lateResolved, now), true);
  const onTime = { ...lateResolved, resolutionDueAt: new Date('2026-11-30T00:00:00Z') };
  assert.equal(sla.wasResolutionBreached(onTime, now), false);
});
check('queue state: on track, at risk, breached, done', () => {
  const now = new Date('2026-11-27T10:00:00Z');
  const fresh = { status: 'open', priority: 'normal', resolutionDueAt: new Date('2026-11-30T10:00:00Z'), escalatedAt: null, resolvedAt: null };
  assert.equal(sla.slaState(fresh, now, now), 'on_track');
  assert.equal(sla.slaState({ ...fresh, resolutionDueAt: new Date('2026-11-27T11:00:00Z') }, new Date('2026-11-27T00:00:00Z'), now), 'at_risk');
  assert.equal(sla.slaState({ ...fresh, resolutionDueAt: new Date('2026-11-27T09:00:00Z') }, now, now), 'breached');
  assert.equal(sla.slaState({ ...fresh, status: 'closed' }, now, now), 'done');
});

/* Workforce dates and utilisation */
check('ISO date validation rejects impossible dates', () => {
  assert.ok(dates.isIsoDate('2026-02-28'));
  assert.ok(!dates.isIsoDate('2026-02-30'));
  assert.ok(!dates.isIsoDate('26-02-28'));
});
check('inclusive day counts and reversed ranges', () => {
  assert.equal(dates.daysInclusive('2026-11-27', '2026-11-27'), 1);
  assert.equal(dates.daysInclusive('2026-11-27', '2026-12-01'), 5);
  assert.equal(dates.daysInclusive('2026-12-01', '2026-11-27'), 0);
});
check('week starts on Monday, including from a Sunday', () => {
  assert.equal(dates.weekStart('2026-11-27'), '2026-11-23');
  assert.equal(dates.weekStart('2026-11-23'), '2026-11-23');
  assert.equal(dates.weekStart('2026-11-29'), '2026-11-23');
});
check('overlap helpers', () => {
  assert.equal(dates.overlapDays('2026-11-01', '2026-11-10', '2026-11-05', '2026-11-20'), 6);
  assert.equal(dates.overlapDays('2026-11-01', '2026-11-02', '2026-11-05', '2026-11-20'), 0);
  assert.equal(dates.addDays('2026-12-31', 1), '2027-01-01');
});
check('utilisation: full week, over capacity, leave shrinks capacity, zero capacity', () => {
  assert.equal(dates.weeklyUtilisation(40 * 60, 40, 0).utilisationPct, 100);
  assert.equal(dates.weeklyUtilisation(50 * 60, 40, 0).flag, 'over');
  const leave = dates.weeklyUtilisation(16 * 60, 40, 2);
  assert.equal(leave.effectiveCapacityMinutes, 24 * 60);
  assert.equal(leave.utilisationPct, 67);
  assert.equal(dates.weeklyUtilisation(0, 40, 5).flag, 'no_capacity');
});

/* Analytics */
check('month keys run oldest to newest and cross the year', () => {
  assert.deepEqual(metrics.monthKeys(new Date('2026-11-27T00:00:00Z'), 3), ['2026-09', '2026-10', '2026-11']);
  assert.equal(metrics.monthKeys(new Date('2026-02-10T00:00:00Z'), 3)[0], '2025-12');
});
check('receivables aging buckets', () => {
  assert.equal(metrics.agingBucket(0), 'not_due');
  assert.equal(metrics.agingBucket(1), '1_30');
  assert.equal(metrics.agingBucket(30), '1_30');
  assert.equal(metrics.agingBucket(31), '31_60');
  assert.equal(metrics.agingBucket(91), '90_plus');
});
check('rates return null on zero denominators, not a fake zero', () => {
  assert.equal(metrics.ratePct(1, 3), 33.3);
  assert.equal(metrics.ratePct(0, 0), null);
});
check('CSV escapes quotes and neutralises formula injection', () => {
  assert.equal(metrics.csvCell('plain'), 'plain');
  assert.equal(metrics.csvCell('a,b'), '"a,b"');
  assert.equal(metrics.csvCell(null), '');
  assert.equal(metrics.csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(metrics.toCsv(['a', 'b'], [[1, 'x,y'], ['@cmd', null]]), 'a,b\r\n1,"x,y"\r\n"\'@cmd",\r\n');
});

/* Project management */
check('a task with open dependencies cannot be completed', () => {
  assert.equal(progress.canComplete(0).ok, true);
  const blocked = progress.canComplete(2);
  assert.equal(blocked.ok, false);
  assert.match(blocked.reason, /2 dependency tasks are not done yet/);
});
check('progress is a whole percentage and zero tasks is 0%', () => {
  assert.equal(progress.progressPct([]), 0);
  const tasks = [{ id: 1, status: 'done', dueDate: null }, { id: 2, status: 'todo', dueDate: null }, { id: 3, status: 'done', dueDate: null }];
  assert.equal(progress.progressPct(tasks), 67);
});
check('overdue means open and past due, not done', () => {
  assert.equal(progress.isOverdue({ id: 1, status: 'doing', dueDate: '2026-11-20' }, '2026-11-27'), true);
  assert.equal(progress.isOverdue({ id: 1, status: 'done', dueDate: '2026-11-20' }, '2026-11-27'), false);
  assert.equal(progress.isOverdue({ id: 1, status: 'todo', dueDate: null }, '2026-11-27'), false);
  assert.equal(progress.isOverdue({ id: 1, status: 'todo', dueDate: '2026-11-27' }, '2026-11-27'), false);
});
check('dependency cycles are detected, including self-links and longer loops', () => {
  const edges = [{ taskId: 2, dependsOnId: 1 }, { taskId: 3, dependsOnId: 2 }];
  assert.equal(progress.wouldCreateCycle(edges, 1, 1), true);
  assert.equal(progress.wouldCreateCycle(edges, 1, 3), true);
  assert.equal(progress.wouldCreateCycle(edges, 3, 1), false);
});

/* Finance */
check('profitability per month and margin, null margin without revenue', () => {
  const rows = finance.profitability([{ month: '2026-10', revenueMinor: 100000, expenseMinor: 40000 }, { month: '2026-11', revenueMinor: 0, expenseMinor: 500 }]);
  assert.equal(rows[0].netMinor, 60000);
  assert.equal(rows[0].marginPct, 60);
  assert.equal(rows[1].marginPct, null);
  assert.deepEqual(finance.totals(rows), { revenueMinor: 100000, expenseMinor: 40500, netMinor: 59500 });
});
check('expense amounts must be positive whole paise within the limit', () => {
  assert.equal(finance.validAmount(1), true);
  assert.equal(finance.validAmount(0), false);
  assert.equal(finance.validAmount(10.5), false);
  assert.equal(finance.validAmount(1_000_000_001), false);
});

/* Security */
check('session touches are throttled to one per five minutes', () => {
  const last = new Date('2026-11-27T10:00:00Z');
  assert.equal(sessionRules.shouldTouch(last, new Date('2026-11-27T10:04:59Z')), false);
  assert.equal(sessionRules.shouldTouch(last, new Date('2026-11-27T10:05:00Z')), true);
});
check('device labels are short and never echo the raw user agent', () => {
  assert.equal(sessionRules.deviceLabel('Mozilla/5.0 (Windows NT 10.0) Chrome/120.0 Safari/537'), 'Chrome on Windows');
  assert.equal(sessionRules.deviceLabel('Mozilla/5.0 (iPhone) Version/17 Mobile/15E148 Safari/604'), 'Safari on iOS');
  assert.equal(sessionRules.deviceLabel(null), 'Unknown device');
});
check('audit search strips wildcards and caps length', () => {
  assert.equal(sessionRules.cleanSearch('  100%_off\\ '), '100off');
  assert.equal(sessionRules.cleanSearch('x'.repeat(300)).length, 100);
  assert.equal(sessionRules.cleanSearch(undefined), '');
});

console.log(`\n${count} checks passed`);
