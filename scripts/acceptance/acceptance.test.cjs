const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateChecklist, summarize } = require('./acceptance.rules.cjs');

const checklist = JSON.parse(fs.readFileSync(path.join(__dirname, 'checklist.json'), 'utf8'));

test('the checklist has 30 valid items, matching the blueprint', () => {
  assert.deepEqual(validateChecklist(checklist), []);
  assert.equal(checklist.items.length, 30);
});

test('validation catches duplicate ids and missing commands', () => {
  const bad = { items: [
    { id: 1, title: 'a', evidence: { kind: 'command' } },
    { id: 1, title: 'b', evidence: { kind: 'manual' } },
  ] };
  const errors = validateChecklist(bad);
  assert.ok(errors.some((e) => e.includes('duplicate')));
  assert.ok(errors.some((e) => e.includes('needs a cmd')));
  assert.ok(errors.some((e) => e.includes('needs a note')));
});

test('manual items never count as verified', () => {
  const s = summarize([{ id: 1, status: 'manual' }, { id: 2, status: 'manual' }], 2);
  assert.equal(s.verified, 0);
  assert.equal(s.done, false);
});

test('done only when every item passed', () => {
  const all = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, status: 'pass' }));
  assert.equal(summarize(all).done, true);
  all[4].status = 'not_run';
  assert.equal(summarize(all).done, false);
  assert.equal(summarize(all).verified, 29);
});
