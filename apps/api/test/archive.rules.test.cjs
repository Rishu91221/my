const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const a = load('projects/archive.rules');

test('only done or on-hold projects can be archived', () => {
  assert.equal(a.canArchive({ status: 'done', archivedAt: null }).ok, true);
  assert.equal(a.canArchive({ status: 'on_hold', archivedAt: null }).ok, true);
  for (const status of ['planning', 'active']) {
    assert.equal(a.canArchive({ status, archivedAt: null }).ok, false, status);
  }
});

test('an archived project cannot be archived again, and an unarchived one cannot be unarchived', () => {
  assert.equal(a.canArchive({ status: 'done', archivedAt: new Date() }).ok, false);
  assert.equal(a.canUnarchive({ archivedAt: null }).ok, false);
  assert.equal(a.canUnarchive({ archivedAt: new Date() }).ok, true);
});

test('archived projects refuse writes, and active ones accept them', () => {
  assert.equal(a.assertProjectWritable({ archivedAt: null }).ok, true);
  const refused = a.assertProjectWritable({ archivedAt: new Date() });
  assert.equal(refused.ok, false);
  assert.ok(refused.error.includes('read-only'));
});
