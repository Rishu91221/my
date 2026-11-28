const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const p = load('workforce/people.rules');
const q = load('documents/storage.rules');
const IST = { timeZone: 'Asia/Kolkata', startMinute: 540, graceMinutes: 10 };

test('localParts reads the local day and minute in the time zone, not UTC', () => {
  // 04:30 UTC is 10:00 in Kolkata (UTC+5:30)
  assert.deepEqual(p.localParts(new Date('2026-01-05T04:30:00Z'), 'Asia/Kolkata'), { day: '2026-01-05', minute: 600 });
  // 23:30 UTC on the 5th is already the 6th in Kolkata
  assert.equal(p.localParts(new Date('2026-01-05T23:30:00Z'), 'Asia/Kolkata').day, '2026-01-06');
});

test('a check-in after start plus grace is late, one within grace is not', () => {
  const late = p.attendanceDays([{ kind: 'in', at: new Date('2026-01-05T04:55:00Z') }, { kind: 'out', at: new Date('2026-01-05T12:30:00Z') }], IST);
  assert.equal(late[0].late, true); // 10:25 local, after 09:10
  const ontime = p.attendanceDays([{ kind: 'in', at: new Date('2026-01-05T03:40:00Z') }, { kind: 'out', at: new Date('2026-01-05T12:30:00Z') }], IST);
  assert.equal(ontime[0].late, false); // 09:10 local, exactly grace
});

test('worked time is summed from check-in to check-out for each day', () => {
  const [d] = p.attendanceDays([{ kind: 'in', at: new Date('2026-01-05T04:30:00Z') }, { kind: 'out', at: new Date('2026-01-05T12:30:00Z') }], IST);
  assert.equal(d.workedMinutes, 480);
  assert.equal(d.missingCheckout, false);
});

test('an overnight session counts on the day it started', () => {
  const days = p.attendanceDays([{ kind: 'in', at: new Date('2026-01-05T18:00:00Z') }, { kind: 'out', at: new Date('2026-01-06T04:00:00Z') }], IST);
  assert.equal(days.length, 1);
  assert.equal(days[0].day, '2026-01-05'); // 18:00Z is 23:30 on the 5th in Kolkata, so the session belongs to the 5th
});

test('a check-in with no check-out is flagged and its time is not counted', () => {
  const [d] = p.attendanceDays([{ kind: 'in', at: new Date('2026-01-05T04:30:00Z') }], IST);
  assert.equal(d.missingCheckout, true);
  assert.equal(d.workedMinutes, 0);
});

test('schedules are validated: real zone, time of day and grace limits', () => {
  assert.equal(p.validateSchedule({ timeZone: 'Asia/Kolkata', startMinute: 540, graceMinutes: 10 }).ok, true);
  assert.equal(p.validateSchedule({ timeZone: 'Mars/Olympus', startMinute: 540, graceMinutes: 10 }).ok, false);
  assert.equal(p.validateSchedule({ timeZone: 'UTC', startMinute: 1440, graceMinutes: 10 }).ok, false);
  assert.equal(p.validateSchedule({ timeZone: 'UTC', startMinute: 540, graceMinutes: 121 }).ok, false);
});

test('report ranges are checked: format, order and at most 31 days', () => {
  assert.equal(p.validateReportRange('2026-01-01', '2026-01-31'), null);
  assert.ok(p.validateReportRange('2026-01-31', '2026-01-01'));
  assert.ok(p.validateReportRange('2026-01-01', '2026-03-01'));
  assert.ok(p.validateReportRange('1 Jan', '2026-01-02'));
});

test('quota levels and the environment override', () => {
  assert.equal(q.quotaStatus(79, 100).level, 'ok');
  assert.equal(q.quotaStatus(80, 100).level, 'warning');
  assert.equal(q.quotaStatus(95, 100).level, 'critical');
  assert.equal(q.quotaStatus(101, 100).level, 'over');
  assert.equal(q.parseQuotaBytes(undefined), q.DEFAULT_QUOTA_BYTES);
  assert.equal(q.parseQuotaBytes('5000'), 5000);
  assert.equal(q.parseQuotaBytes('-3'), q.DEFAULT_QUOTA_BYTES);
  assert.equal(q.parseQuotaBytes('lots'), q.DEFAULT_QUOTA_BYTES);
});
