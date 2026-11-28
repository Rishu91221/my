// Pure checks for src/lib/calendar.ts. Run: node --experimental-strip-types scripts/unit-calendar.ts
import assert from 'node:assert/strict';
import { monthGrid, type CalendarItem } from '../src/lib/calendar.ts';

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok - ${name}`);
}

const item = (over: Partial<CalendarItem> & { id: number }): CalendarItem => ({
  kind: 'task', title: `Item ${over.id}`, start: '2026-01-01', end: '2026-01-01', status: 'todo', overdue: false, ...over,
});

check('weeks start on Monday and every row has seven cells', () => {
  // February 2026 starts on a Sunday, so the first cell is Monday 26 January.
  const g = monthGrid(2026, 1, [], '2026-06-01');
  assert.equal(g[0][0].iso, '2026-01-26');
  assert.equal(new Date(`${g[0][0].iso}T00:00:00Z`).getUTCDay(), 1);
  for (const row of g) assert.equal(row.length, 7);
});

check('week count fits the month, including months that need six rows', () => {
  // March 2026 starts on Sunday (6 leading days) and has 31 days: 37 cells, so 6 rows.
  assert.equal(monthGrid(2026, 2, [], '2026-06-01').length, 6);
  // February 2026: 6 leading + 28 days = 34 cells, so 5 rows.
  assert.equal(monthGrid(2026, 1, [], '2026-06-01').length, 5);
  // November 2026 starts on Sunday: 6 leading + 30 days = 36, so 6 rows.
  assert.equal(monthGrid(2026, 10, [], '2026-06-01').length, 6);
});

check('inMonth is true only for days of the requested month', () => {
  const cells = monthGrid(2026, 1, [], '2026-06-01').flat();
  const inMonth = cells.filter((c) => c.inMonth);
  assert.equal(inMonth.length, 28);
  assert.equal(inMonth[0].iso, '2026-02-01');
  assert.equal(inMonth.at(-1)!.iso, '2026-02-28');
});

check('a task appears on every day it spans, and only those days', () => {
  const g = monthGrid(2026, 1, [item({ id: 1, kind: 'task', start: '2026-02-10', end: '2026-02-12' })], '2026-06-01').flat();
  const hits = g.filter((c) => c.items.length > 0).map((c) => c.iso);
  assert.deepEqual(hits, ['2026-02-10', '2026-02-11', '2026-02-12']);
});

check('a milestone appears on its due day only', () => {
  const g = monthGrid(2026, 1, [item({ id: 2, kind: 'milestone', start: '2026-02-14', end: '2026-02-14' })], '2026-06-01').flat();
  const hits = g.filter((c) => c.items.length > 0);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].iso, '2026-02-14');
  assert.equal(hits[0].items[0].kind, 'milestone');
});

check('within a day, milestones come before tasks, then tasks by title', () => {
  const items = [
    item({ id: 1, title: 'Zebra', start: '2026-02-05', end: '2026-02-05' }),
    item({ id: 2, title: 'Apple', start: '2026-02-05', end: '2026-02-05' }),
    item({ id: 3, kind: 'milestone', title: 'Launch', start: '2026-02-05', end: '2026-02-05' }),
  ];
  const cell = monthGrid(2026, 1, items, '2026-06-01').flat().find((c) => c.iso === '2026-02-05')!;
  assert.deepEqual(cell.items.map((i) => i.title), ['Launch', 'Apple', 'Zebra']);
});

check('today is flagged once and only once', () => {
  const flagged = monthGrid(2026, 1, [], '2026-02-18').flat().filter((c) => c.isToday);
  assert.equal(flagged.length, 1);
  assert.equal(flagged[0].iso, '2026-02-18');
});

check('a reversed span covers its start day only and does not throw', () => {
  const g = monthGrid(2026, 1, [item({ id: 4, start: '2026-02-12', end: '2026-02-10' })], '2026-06-01').flat();
  assert.deepEqual(g.filter((c) => c.items.length > 0).map((c) => c.iso), ['2026-02-12']);
});

check('invalid month and year are refused', () => {
  assert.throws(() => monthGrid(2026, 12, [], '2026-06-01'));
  assert.throws(() => monthGrid(2026, -1, [], '2026-06-01'));
  assert.throws(() => monthGrid(2026.5, 0, [], '2026-06-01'));
});

console.log(`\n${passed} checks passed`);
