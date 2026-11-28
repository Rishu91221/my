// Pure checks for src/lib/gantt.ts. Run: node --experimental-strip-types scripts/unit-gantt.ts
import assert from 'node:assert/strict';
import { dayNumber, isoFromDay, layoutGantt, type GanttTask } from '../src/lib/gantt.ts';

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok - ${name}`);
}

const task = (over: Partial<GanttTask> & { id: number }): GanttTask => ({
  title: `Task ${over.id}`, status: 'todo', start: null, end: null, dependsOn: [], overdue: false, ...over,
});

check('dayNumber round-trips and rejects non-dates', () => {
  assert.equal(isoFromDay(dayNumber('2026-02-28')), '2026-02-28');
  assert.equal(dayNumber('2026-03-01') - dayNumber('2026-02-28'), 1);
  assert.throws(() => dayNumber('2026-02-30'));
  assert.throws(() => dayNumber('27/11/2026'));
});

check('empty project gives an empty layout', () => {
  const l = layoutGantt([], [], '2026-11-27');
  assert.equal(l.days, 0);
  assert.equal(l.rangeStart, null);
  assert.deepEqual(l.bars, []);
  assert.equal(l.todayPct, null);
});

check('range is inclusive of both ends and spans every task and milestone', () => {
  const l = layoutGantt(
    [task({ id: 1, start: '2026-01-01', end: '2026-01-10' }), task({ id: 2, start: '2026-01-05', end: '2026-01-20' })],
    [{ id: 9, title: 'Launch', dueDate: '2026-01-25', status: 'pending' }],
    '2026-06-01',
  );
  assert.equal(l.rangeStart, '2026-01-01');
  assert.equal(l.rangeEnd, '2026-01-25');
  assert.equal(l.days, 25);
});

check('bar positions are percentages of the range and width counts the end day', () => {
  const l = layoutGantt([task({ id: 1, start: '2026-01-01', end: '2026-01-10' })], [], '2026-06-01');
  assert.equal(l.days, 10);
  assert.equal(l.bars[0].leftPct, 0);
  assert.equal(l.bars[0].widthPct, 100);
  const half = layoutGantt(
    [task({ id: 1, start: '2026-01-01', end: '2026-01-05' }), task({ id: 2, start: '2026-01-06', end: '2026-01-10' })],
    [], '2026-06-01',
  );
  assert.equal(half.bars[1].leftPct, 50);
  assert.equal(half.bars[1].widthPct, 50);
});

check('a task with only one date is drawn as a single day', () => {
  const l = layoutGantt([task({ id: 1, start: '2026-03-10', end: '2026-03-10' })], [], '2026-06-01');
  assert.equal(l.bars.length, 1);
  assert.equal(l.bars[0].widthPct, 100);
});

check('reversed dates are drawn as one day instead of a negative width', () => {
  const l = layoutGantt(
    [task({ id: 1, start: '2026-01-10', end: '2026-01-01' }), task({ id: 2, start: '2026-01-01', end: '2026-01-10' })],
    [], '2026-06-01',
  );
  for (const b of l.bars) assert.ok(b.widthPct > 0, 'width must be positive');
});

check('tasks without both dates go to unscheduled, not the chart', () => {
  const l = layoutGantt(
    [task({ id: 1, start: '2026-01-01', end: '2026-01-02' }), task({ id: 2 }), task({ id: 3, start: '2026-01-03', end: null })],
    [], '2026-06-01',
  );
  assert.deepEqual(l.bars.map((b) => b.id), [1]);
  assert.deepEqual(l.unscheduled.map((t) => t.id), [2, 3]);
});

check('undated milestones are left off the chart', () => {
  const l = layoutGantt(
    [task({ id: 1, start: '2026-01-01', end: '2026-01-02' })],
    [{ id: 5, title: 'Later', dueDate: null, status: 'pending' }],
    '2026-06-01',
  );
  assert.deepEqual(l.milestones, []);
});

check('milestones are placed on the range and approved ones are flagged', () => {
  const l = layoutGantt(
    [task({ id: 1, start: '2026-01-01', end: '2026-01-10' })],
    [
      { id: 2, title: 'B', dueDate: '2026-01-10', status: 'approved' },
      { id: 3, title: 'A', dueDate: '2026-01-01', status: 'pending' },
    ],
    '2026-06-01',
  );
  assert.deepEqual(l.milestones.map((m) => m.title), ['A', 'B']);
  assert.equal(l.milestones[0].leftPct, 0);
  assert.equal(l.milestones[1].approved, true);
});

check('today marker is shown only when today is inside the range', () => {
  const tasks = [task({ id: 1, start: '2026-01-01', end: '2026-01-10' })];
  assert.equal(layoutGantt(tasks, [], '2026-01-05').todayPct, 40);
  assert.equal(layoutGantt(tasks, [], '2025-12-31').todayPct, null);
  assert.equal(layoutGantt(tasks, [], '2026-01-11').todayPct, null);
});

check('bars are sorted by start date then id', () => {
  const l = layoutGantt(
    [task({ id: 3, start: '2026-02-01', end: '2026-02-02' }), task({ id: 1, start: '2026-01-01', end: '2026-01-02' }), task({ id: 2, start: '2026-02-01', end: '2026-02-03' })],
    [], '2026-06-01',
  );
  assert.deepEqual(l.bars.map((b) => b.id), [1, 2, 3]);
});

check('overdue flag from the API carries through to the bar', () => {
  const l = layoutGantt([task({ id: 1, start: '2026-01-01', end: '2026-01-02', overdue: true })], [], '2026-06-01');
  assert.equal(l.bars[0].overdue, true);
});

console.log(`\n${passed} checks passed`);
