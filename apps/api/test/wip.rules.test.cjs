const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const w = load('project-ops/wip.rules');

test('a move into a full column is refused, a move under the limit is allowed', () => {
  assert.equal(w.wipCheck({ from: 'todo', to: 'doing', countInTarget: 2, limit: 3 }).ok, true);
  const full = w.wipCheck({ from: 'todo', to: 'doing', countInTarget: 3, limit: 3 });
  assert.equal(full.ok, false);
  assert.match(full.error, /doing column is full/);
});

test('no limit allows any move, and moves within a column are never refused', () => {
  assert.equal(w.wipCheck({ from: 'todo', to: 'doing', countInTarget: 500, limit: null }).ok, true);
  assert.equal(w.wipCheck({ from: 'doing', to: 'doing', countInTarget: 5, limit: 1 }).ok, true);
});

test('limit changes are validated: status, whole number from 1 to 200, or null to remove', () => {
  assert.equal(w.validateWipLimit({ status: 'doing', max: 4 }).ok, true);
  assert.equal(w.validateWipLimit({ status: 'doing', max: null }).ok, true);
  assert.equal(w.validateWipLimit({ status: 'backlog', max: 4 }).ok, false);
  assert.equal(w.validateWipLimit({ status: 'doing', max: 0 }).ok, false);
  assert.equal(w.validateWipLimit({ status: 'doing', max: 2.5 }).ok, false);
  assert.equal(w.validateWipLimit({ status: 'doing', max: 201 }).ok, false);
});
