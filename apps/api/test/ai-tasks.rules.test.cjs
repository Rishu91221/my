// AI tasks (blueprint section 16): prompt building, redaction, and the default approval rule.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const t = load('ai/ai.tasks.rules');
const rules = load('ai/ai.rules');

test('every task has a system prompt and at least one field', () => {
  for (const kind of t.TASK_KINDS) {
    assert.ok(t.TASKS[kind].system.length > 20, kind);
    assert.ok(t.TASKS[kind].fields.length > 0, kind);
  }
});

test('the nine section 16 tasks are all defined', () => {
  for (const kind of ['lead_qualification', 'project_brief', 'project_risk', 'resource_recommendation', 'analytics_question', 'seo_assist', 'content_assist', 'report_generation', 'support_reply']) {
    assert.equal(t.isTaskKind(kind), true, kind);
  }
  assert.equal(t.isTaskKind('drop_database'), false);
  assert.equal(t.isTaskKind(undefined), false);
});

test('a prompt lists only the task fields, marks missing ones, and names the task', () => {
  const built = t.buildTaskMessages('project_brief', { projectName: 'Portal', status: 'active', tasksTotal: 4, tasksDone: 1 });
  assert.equal(built.ok, true);
  const body = built.value.messages[0].content;
  assert.match(body, /^Task: project_brief/);
  assert.match(body, /projectName: Portal/);
  assert.match(body, /tasksOverdue: not provided/);
  assert.doesNotMatch(body, /budget/);
});

test('an email address in a fact is redacted before it reaches the model', () => {
  const built = t.buildTaskMessages('report_generation', { purpose: 'monthly', data: 'Reach me at jane@example.com for the numbers' });
  assert.equal(built.ok, true);
  assert.doesNotMatch(built.value.messages[0].content, /jane@example\.com/);
});

test('a fact longer than the cap is cut to the cap', () => {
  const built = t.buildTaskMessages('content_assist', { draft: 'x'.repeat(5000) });
  const line = built.value.messages[0].content.split('\n').find((l) => l.startsWith('draft:'));
  assert.ok(line.length <= 'draft: '.length + t.MAX_FACT_CHARS);
});

test('a task with no input at all is refused', () => {
  assert.equal(t.buildTaskMessages('seo_assist', { pageText: null }).ok, false);
  assert.equal(t.buildTaskMessages('nope', { pageText: 'x' }).ok, false);
});

test('unknown kinds default to sensitive, so they need a second person to approve them', () => {
  for (const kind of t.TASK_KINDS) {
    assert.equal(rules.initialStatus(kind), 'pending_approval', kind);
  }
});

test('open tasks are counted per person, with unassigned work on its own and done work skipped', () => {
  const r = t.openTasksByAssignee([
    { assignee: 'Asha', status: 'todo' },
    { assignee: 'Asha', status: 'doing' },
    { assignee: 'Ravi', status: 'done' },
    { assignee: null, status: 'blocked' },
  ]);
  assert.equal(r.byAssignee, 'Asha: 2');
  assert.equal(r.unassigned, 1);
});

test('task health counts done, overdue and blocked, and never counts done work as overdue', () => {
  const h = t.taskHealth([
    { status: 'done', dueDate: '2026-01-01' },
    { status: 'todo', dueDate: '2026-01-01' },
    { status: 'blocked', dueDate: null },
    { status: 'doing', dueDate: '2026-12-31' },
  ], '2026-06-01');
  assert.deepEqual(h, { total: 4, done: 1, overdue: 1, blocked: 1 });
});
