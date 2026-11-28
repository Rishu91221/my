/**
 * Unit checks for blueprint sections 5 and 19. Pure rules only.
 * Run: node scripts/unit-phase4.cjs   (needs the devDependency "typescript" from npm ci)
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

const doc = load('documents/documents.rules');
const fu = load('followups/followups.rules');
const d = (s) => new Date(s);
const sha = 'a'.repeat(64);
let passed = 0;
function check(name, fn) { fn(); passed += 1; console.log(`ok - ${name}`); }

check('documents: uploads limited to allowed types, size and a SHA-256 checksum', () => {
  assert.equal(doc.validUpload('application/pdf', 1000, sha).ok, true);
  assert.equal(doc.validUpload('application/x-msdownload', 1000, sha).ok, false, 'executables refused');
  assert.equal(doc.validUpload('application/pdf', 0, sha).ok, false);
  assert.equal(doc.validUpload('application/pdf', doc.MAX_BYTES + 1, sha).ok, false);
  assert.equal(doc.validUpload('application/pdf', 1000, 'xyz').ok, false);
});
check('documents: retention end dates by policy; permanent has none', () => {
  const created = d('2020-03-15T00:00:00Z');
  assert.equal(doc.retentionEndsAt(created, '3y').toISOString(), '2023-03-15T00:00:00.000Z');
  assert.equal(doc.retentionEndsAt(created, 'permanent'), null);
});
check('documents: deletion blocked by legal hold and by retention, allowed after', () => {
  const created = d('2020-03-15T00:00:00Z');
  assert.equal(doc.canDelete({ retentionPolicy: '1y', createdAt: created, legalHold: true }, d('2030-01-01T00:00:00Z')).ok, false);
  assert.equal(doc.canDelete({ retentionPolicy: '3y', createdAt: created, legalHold: false }, d('2022-01-01T00:00:00Z')).ok, false);
  assert.equal(doc.canDelete({ retentionPolicy: '3y', createdAt: created, legalHold: false }, d('2024-01-01T00:00:00Z')).ok, true);
  assert.equal(doc.canDelete({ retentionPolicy: 'permanent', createdAt: created, legalHold: false }, d('2099-01-01T00:00:00Z')).ok, false);
});
check('documents: clients see only client-visible documents addressed to them', () => {
  const doc1 = { visibility: 'client', clientContactId: 12 };
  assert.equal(doc.canView(doc1, { kind: 'client', contactId: 12 }), true);
  assert.equal(doc.canView(doc1, { kind: 'client', contactId: 13 }), false, 'another client');
  assert.equal(doc.canView({ visibility: 'internal', clientContactId: 12 }, { kind: 'client', contactId: 12 }), false, 'internal');
  assert.equal(doc.canView({ visibility: 'internal', clientContactId: null }, { kind: 'staff' }), true);
});
check('documents: four-eyes approval and submit rules', () => {
  assert.equal(doc.canSubmit('draft').ok, true);
  assert.equal(doc.canSubmit('rejected').ok, true);
  assert.equal(doc.canSubmit('approved').ok, false);
  assert.equal(doc.canDecide('in_review', 'rishabh', 'rishabh').ok, false);
  assert.equal(doc.canDecide('in_review', 'rishabh', 'sara').ok, true);
  assert.equal(doc.canDecide('draft', 'rishabh', 'sara').ok, false);
});
check('documents: version numbers count up', () => {
  assert.equal(doc.nextVersionNo([]), 1);
  assert.equal(doc.nextVersionNo([1, 2, 3]), 4);
});

const now = d('2026-11-27T10:00:00Z');
const item = (over) => ({ id: 1, owner: 'sara', status: 'open', reminderSentAt: null, dueAt: d('2026-11-27T12:00:00Z'), ...over });
check('follow-ups: state is overdue, due soon, upcoming or done', () => {
  assert.equal(fu.followUpState(item({ dueAt: d('2026-11-27T09:00:00Z') }), now), 'overdue');
  assert.equal(fu.followUpState(item({ dueAt: d('2026-11-27T10:30:00Z') }), now), 'due_soon');
  assert.equal(fu.followUpState(item({ dueAt: d('2026-11-28T10:00:00Z') }), now), 'upcoming');
  assert.equal(fu.followUpState(item({ status: 'done' }), now), 'done');
});
check('follow-ups: reminders go out once, inside the lead time, for open items only', () => {
  const items = [
    item({ id: 1, dueAt: d('2026-11-27T10:30:00Z') }),
    item({ id: 2, dueAt: d('2026-11-27T10:30:00Z'), reminderSentAt: d('2026-11-27T09:00:00Z') }),
    item({ id: 3, dueAt: d('2026-11-28T10:00:00Z') }),
    item({ id: 4, dueAt: d('2026-11-27T10:30:00Z'), status: 'done' }),
  ];
  assert.deepEqual(fu.remindersToSend(items, now).map((i) => i.id), [1]);
});
check('follow-ups: snooze must be future and within 90 days; done items cannot be completed again', () => {
  const open = item({});
  assert.equal(fu.canSnooze(open, d('2026-11-27T09:00:00Z'), now).ok, false);
  assert.equal(fu.canSnooze(open, d('2026-12-01T10:00:00Z'), now).ok, true);
  assert.equal(fu.canSnooze(open, d('2028-01-01T10:00:00Z'), now).ok, false);
  assert.equal(fu.canSnooze(item({ status: 'done' }), d('2026-12-01T10:00:00Z'), now).ok, false);
  assert.equal(fu.canComplete(open).ok, true);
  assert.equal(fu.canComplete(item({ status: 'done' })).ok, false);
});
check('follow-ups: new follow-ups must be due in the future', () => {
  assert.equal(fu.validNewDue(d('2026-11-27T09:00:00Z'), now).ok, false);
  assert.equal(fu.validNewDue(d('2026-11-28T09:00:00Z'), now).ok, true);
});

console.log(`\n${passed} checks passed`);
