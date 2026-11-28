const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { build, outFile } = require('./generate-ownership.cjs');

const committed = JSON.parse(fs.readFileSync(outFile, 'utf8')).tables;
const fresh = build();

test('the committed ownership file is not stale (regenerate if this fails)', () => {
  assert.deepEqual(Object.keys(committed).sort(), Object.keys(fresh).sort());
  for (const name of Object.keys(fresh)) {
    assert.equal(committed[name].tenantColumn, fresh[name].tenantColumn, name);
    assert.deepEqual(committed[name].referencedBy, fresh[name].referencedBy, name);
  }
});

test('every table carries a tenant column (section 22)', () => {
  assert.deepEqual(Object.entries(fresh).filter(([, v]) => !v.tenantColumn).map(([k]) => k), []);
});

test('every table is referenced by some module, so none is dead schema', () => {
  assert.deepEqual(Object.entries(fresh).filter(([, v]) => v.referencedBy.length === 0).map(([k]) => k), []);
});

test('an owner can only be set by a human override, never by the derivation', () => {
  for (const v of Object.values(fresh)) assert.equal(v.owner, null);
});
