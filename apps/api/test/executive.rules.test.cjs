const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const ex = load('executive/executive.rules');

const NOW = new Date('2026-11-28T00:00:00Z');
const PAST = new Date('2026-11-01T00:00:00Z');
const FUTURE = new Date('2026-12-31T00:00:00Z');

test('objective is met when a higher-is-better metric reaches its target', () => {
  assert.deepEqual(ex.objectiveProgress('winRatePct', 30, 35, FUTURE, NOW), { status: 'met', progressPct: 100 });
});

test('objective in progress shows a percentage toward the target', () => {
  assert.deepEqual(ex.objectiveProgress('winRatePct', 40, 20, FUTURE, NOW), { status: 'in_progress', progressPct: 50 });
});

test('objective past its period end and not met is missed', () => {
  assert.equal(ex.objectiveProgress('winRatePct', 40, 20, PAST, NOW).status, 'missed');
});

test('lower-is-better metric is met at or under the target', () => {
  assert.equal(ex.objectiveProgress('slaBreachRatePct', 5, 4, FUTURE, NOW).status, 'met');
  assert.equal(ex.objectiveProgress('overdueProjects', 0, 0, FUTURE, NOW).status, 'met');
});

test('lower-is-better progress falls as the metric rises above target', () => {
  const p = ex.objectiveProgress('overdueProjects', 2, 4, FUTURE, NOW);
  assert.equal(p.status, 'in_progress');
  assert.equal(p.progressPct, 50);
});

test('no current value means no data, never a guess', () => {
  assert.deepEqual(ex.objectiveProgress('csatAverage', 4, null, FUTURE, NOW), { status: 'no_data', progressPct: 0 });
  assert.deepEqual(ex.objectiveProgress('csatAverage', 4, NaN, FUTURE, NOW), { status: 'no_data', progressPct: 0 });
});

test('progress never exceeds 100 when a higher-is-better metric overshoots badly', () => {
  assert.equal(ex.objectiveProgress('forecastMinor', 1, 1_000_000, FUTURE, NOW).status, 'met');
});

const quiet = {
  overdueReceivablesMinor: 0, overdueProjects: 0, unassignedOpenTickets: 0,
  failedOutbox: 0, failedWebhookDeliveries: 0, milestonesAwaitingApproval: 0,
};

test('no alerts when nothing needs attention', () => {
  assert.deepEqual(ex.evaluateAlerts(quiet), []);
});

test('small overdue receivables warn, large amounts are critical', () => {
  const small = ex.evaluateAlerts({ ...quiet, overdueReceivablesMinor: 50_000 });
  assert.equal(small[0].severity, 'warning');
  const large = ex.evaluateAlerts({ ...quiet, overdueReceivablesMinor: 1_000_000 });
  assert.equal(large[0].severity, 'critical');
  assert.match(large[0].detail, /₹10,000/);
});

test('failed outbox is the most severe alert and is listed first', () => {
  const alerts = ex.evaluateAlerts({ ...quiet, failedOutbox: 2, unassignedOpenTickets: 1, milestonesAwaitingApproval: 1 });
  assert.equal(alerts[0].id, 'outbox_failed');
  assert.equal(alerts[0].severity, 'critical');
  assert.deepEqual(alerts.map((a) => a.id), ['outbox_failed', 'tickets_unassigned', 'milestones_waiting']);
});

test('three or more overdue projects is critical, one or two is a warning', () => {
  assert.equal(ex.evaluateAlerts({ ...quiet, overdueProjects: 2 })[0].severity, 'warning');
  assert.equal(ex.evaluateAlerts({ ...quiet, overdueProjects: 3 })[0].severity, 'critical');
});

test('default layout shows every widget in order', () => {
  assert.deepEqual(ex.DEFAULT_LAYOUT, { order: ['alerts', 'objectives', 'kpis'], hidden: [] });
});

test('a valid layout is kept, and widgets it leaves out are appended', () => {
  const r = ex.sanitiseLayout({ order: ['kpis'], hidden: ['alerts'] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.value, { order: ['kpis', 'alerts', 'objectives'], hidden: ['alerts'] });
});

test('layout refuses unknown widgets and repeats', () => {
  assert.equal(ex.sanitiseLayout({ order: ['alerts', 'payroll'] }).ok, false);
  assert.equal(ex.sanitiseLayout({ order: ['alerts', 'alerts'] }).ok, false);
  assert.equal(ex.sanitiseLayout({ hidden: ['nope'] }).ok, false);
});

test('layout refuses non-objects and non-list fields', () => {
  assert.equal(ex.sanitiseLayout(null).ok, false);
  assert.equal(ex.sanitiseLayout([]).ok, false);
  assert.equal(ex.sanitiseLayout({ order: 'alerts' }).ok, false);
  assert.equal(ex.sanitiseLayout({ hidden: 'alerts' }).ok, false);
});

test('an empty layout object falls back to the full default order', () => {
  assert.deepEqual(ex.sanitiseLayout({}).value, { order: ['alerts', 'objectives', 'kpis'], hidden: [] });
});
