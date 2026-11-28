// Leave-aware attendance and channel return (blueprint sections 10 and 15).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const p = load('workforce/people.rules');
const m = load('marketing/marketing.rules');
const IST = { timeZone: 'Asia/Kolkata', startMinute: 540, graceMinutes: 10 };

test('leaveDays expands a range and clips it to the report window', () => {
  const s = p.leaveDays([{ startDate: '2026-01-02', endDate: '2026-01-04' }], '2026-01-03', '2026-01-10');
  assert.deepEqual([...s].sort(), ['2026-01-03', '2026-01-04']);
});

test('leaveDays returns nothing for a leave wholly outside the window', () => {
  assert.equal(p.leaveDays([{ startDate: '2025-12-01', endDate: '2025-12-05' }], '2026-01-01', '2026-01-31').size, 0);
});

test('a single-day leave includes that day exactly', () => {
  assert.deepEqual([...p.leaveDays([{ startDate: '2026-01-05', endDate: '2026-01-05' }], '2026-01-01', '2026-01-31')], ['2026-01-05']);
});

test('an approved leave day with no punches appears as on leave, not absent', () => {
  const days = p.attendanceDays([], IST, new Set(['2026-01-05']));
  assert.equal(days.length, 1);
  assert.equal(days[0].day, '2026-01-05');
  assert.equal(days[0].onLeave, true);
  assert.equal(days[0].missingCheckout, false);
});

test('a leave day is never flagged late even if a punch lands after grace', () => {
  const late = p.attendanceDays([{ kind: 'in', at: new Date('2026-01-05T04:55:00Z') }, { kind: 'out', at: new Date('2026-01-05T12:30:00Z') }], IST, new Set(['2026-01-05']));
  assert.equal(late[0].late, false);
  assert.equal(late[0].onLeave, true);
});

test('without leave the output is unchanged: a late worker is still late and not on leave', () => {
  const d = p.attendanceDays([{ kind: 'in', at: new Date('2026-01-05T04:55:00Z') }, { kind: 'out', at: new Date('2026-01-05T12:30:00Z') }], IST)[0];
  assert.equal(d.late, true);
  assert.equal(d.onLeave, false);
});

test('channel return: revenue above spend gives a positive percentage to one decimal', () => {
  const [r] = m.channelReturns([{ channel: 'email', revenueMinor: 15000, spendMinor: 10000 }]);
  assert.equal(r.netMinor, 5000);
  assert.equal(r.roiPct, 50);
});

test('channel return: a channel with no spend has no ROI', () => {
  const [r] = m.channelReturns([{ channel: 'sms', revenueMinor: 900, spendMinor: 0 }]);
  assert.equal(r.roiPct, null);
});

test('channel return: revenue below spend is a negative ROI', () => {
  const [r] = m.channelReturns([{ channel: 'whatsapp', revenueMinor: 2500, spendMinor: 10000 }]);
  assert.equal(r.roiPct, -75);
});

test('channel return: negative and fractional amounts count as zero', () => {
  const [r] = m.channelReturns([{ channel: 'email', revenueMinor: -5, spendMinor: 10.5 }]);
  assert.equal(r.revenueMinor, 0);
  assert.equal(r.spendMinor, 0);
  assert.equal(r.roiPct, null);
});
