/**
 * Unit checks for the pure rules added in session 14: document download names, timeline spans and
 * warnings, and client notification recipients.
 * Run: node scripts/unit-phase7.cjs   (needs the devDependency "typescript" from npm ci)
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

const docs = load('documents/documents.rules');
const tl = load('project-ops/timeline.rules');
const cn = load('portal/client-notifications.rules');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

check('documents: download names drop path, quote and header characters', () => {
  const name = docs.safeFilename('../../etc/passwd"; x', 'application/pdf');
  assert.match(name, /^[A-Za-z0-9._-]+\.pdf$/);
  assert.ok(!name.includes('/') && !name.includes('"'));
});

check('documents: an empty or symbol-only title falls back to a safe name', () => {
  assert.equal(docs.safeFilename('!!!', 'image/png'), 'document.png');
  assert.equal(docs.safeFilename('Contract', 'application/x-unknown'), 'Contract');
});

check('timeline: start falls back to due date and end falls back to start', () => {
  const r = tl.buildTimeline({
    today: '2026-06-01',
    tasks: [
      { id: 1, title: 'Only due', status: 'todo', startDate: null, dueDate: '2026-06-10', milestoneId: null, parentTaskId: null },
      { id: 2, title: 'Only start', status: 'todo', startDate: '2026-06-02', dueDate: null, milestoneId: null, parentTaskId: null },
    ],
    dependencies: [],
    milestones: [],
  });
  assert.equal(r.rows[0].start, '2026-06-10');
  assert.equal(r.rows[1].end, '2026-06-02');
});

check('timeline: open tasks past their end are overdue, done tasks never are', () => {
  const base = { startDate: '2026-01-01', dueDate: '2026-02-01', milestoneId: null, parentTaskId: null };
  const r = tl.buildTimeline({
    today: '2026-06-01',
    tasks: [
      { id: 1, title: 'open', status: 'doing', ...base },
      { id: 2, title: 'done', status: 'done', ...base },
    ],
    dependencies: [],
    milestones: [],
  });
  assert.equal(r.rows[0].overdue, true);
  assert.equal(r.rows[1].overdue, false);
});

check('timeline: warns when a task starts before its dependency ends, and when dates are missing', () => {
  const r = tl.buildTimeline({
    today: '2026-06-01',
    tasks: [
      { id: 1, title: 'Design', status: 'todo', startDate: '2026-06-01', dueDate: '2026-06-10', milestoneId: null, parentTaskId: null },
      { id: 2, title: 'Build', status: 'todo', startDate: '2026-06-05', dueDate: '2026-06-20', milestoneId: null, parentTaskId: null },
      { id: 3, title: 'Undated', status: 'todo', startDate: null, dueDate: null, milestoneId: null, parentTaskId: null },
    ],
    dependencies: [{ taskId: 2, dependsOnId: 1 }],
    milestones: [],
  });
  assert.deepEqual(r.warnings, ['"Build" starts before "Design" ends', '"Undated" has no dates']);
  assert.deepEqual(r.rows[1].dependsOn, [1]);
});

check('timeline: a task that starts on the day its dependency ends is not flagged', () => {
  const r = tl.buildTimeline({
    today: '2026-06-01',
    tasks: [
      { id: 1, title: 'A', status: 'todo', startDate: '2026-06-01', dueDate: '2026-06-10', milestoneId: null, parentTaskId: null },
      { id: 2, title: 'B', status: 'todo', startDate: '2026-06-10', dueDate: '2026-06-12', milestoneId: null, parentTaskId: null },
    ],
    dependencies: [{ taskId: 2, dependsOnId: 1 }],
    milestones: [],
  });
  assert.deepEqual(r.warnings, []);
});

check('client notifications: recipients are keyed per company and reject bad ids', () => {
  assert.equal(cn.clientRecipient(42), 'client:42');
  assert.throws(() => cn.clientRecipient(0), /positive/);
  assert.throws(() => cn.clientRecipient(1.5), /positive/);
});

console.log(`\n${passed} checks passed`);
