const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const m = load('meetings/meetings.rules');

const now = new Date('2026-11-28T10:00:00Z');
const at = (minutesFromNow) => new Date(now.getTime() + minutesFromNow * 60000);

test('a future window of a sensible length is allowed', () => {
  assert.equal(m.validateMeetingWindow(at(60), at(120), now), null);
});

test('end must be after start', () => {
  assert.match(m.validateMeetingWindow(at(60), at(60), now), /end after/);
  assert.match(m.validateMeetingWindow(at(60), at(30), now), /end after/);
});

test('invalid dates are refused', () => {
  assert.match(m.validateMeetingWindow(new Date('x'), at(60), now), /valid times/);
});

test('very short and very long meetings are refused', () => {
  assert.match(m.validateMeetingWindow(at(60), at(62), now), /at least/);
  assert.match(m.validateMeetingWindow(at(60), at(60 + 9 * 60), now), /longer than/);
});

test('a meeting in the past is refused, with a small allowance', () => {
  assert.match(m.validateMeetingWindow(at(-60), at(0), now), /past/);
  assert.equal(m.validateMeetingWindow(at(-2), at(30), now), null);
});

test('attendees are lower-cased, trimmed and de-duplicated', () => {
  assert.equal(m.joinAttendees([' A@X.com ', 'a@x.com', 'b@y.org']), 'a@x.com,b@y.org');
  assert.equal(m.joinAttendees([]), null);
  assert.equal(m.joinAttendees(undefined), null);
});

test('a calendar event id is 26 base32hex characters for 16 random bytes', () => {
  const id = m.calendarEventId(new Uint8Array(16).fill(0xff));
  assert.equal(id.length, 26);
  assert.match(id, /^[0-9a-v]{26}$/);
});

test('zero bytes give zero characters, and different bytes give different ids', () => {
  assert.equal(m.calendarEventId(new Uint8Array(16)), '0'.repeat(26));
  const a = m.calendarEventId(Uint8Array.from({ length: 16 }, (_, i) => i));
  const b = m.calendarEventId(Uint8Array.from({ length: 16 }, (_, i) => i + 1));
  assert.notEqual(a, b);
});

test('calendar sync states are exactly the four documented ones', () => {
  assert.deepEqual([...m.CALENDAR_STATES], ['none', 'pending', 'synced', 'failed']);
});

test('a pending meeting younger than the grace period is left alone', () => {
  const created = new Date('2026-11-28T10:00:00Z');
  const now = new Date(created.getTime() + 60_000);
  assert.equal(m.shouldAutoRetry({ state: 'pending', attempts: 0, attemptedAt: null, createdAt: created, now }), false);
});

test('a pending meeting that was never attempted is retried after the grace period', () => {
  const created = new Date('2026-11-28T10:00:00Z');
  const now = new Date(created.getTime() + m.PENDING_GRACE_MS);
  assert.equal(m.shouldAutoRetry({ state: 'pending', attempts: 0, attemptedAt: null, createdAt: created, now }), true);
});

test('a failed meeting waits longer after each attempt, up to the cap', () => {
  assert.equal(m.retryDelayMs(1), 2 * 60_000);
  assert.equal(m.retryDelayMs(2), 4 * 60_000);
  assert.equal(m.retryDelayMs(50), m.RETRY_CAP_MS);
  const at = new Date('2026-11-28T10:00:00Z');
  const base = { state: 'failed', attempts: 2, attemptedAt: at, createdAt: at };
  assert.equal(m.shouldAutoRetry({ ...base, now: new Date(at.getTime() + 4 * 60_000 - 1) }), false);
  assert.equal(m.shouldAutoRetry({ ...base, now: new Date(at.getTime() + 4 * 60_000) }), true);
});

test('automatic retries stop after the maximum number of attempts', () => {
  const at = new Date('2026-11-28T10:00:00Z');
  const now = new Date(at.getTime() + m.RETRY_CAP_MS * 2);
  assert.equal(m.shouldAutoRetry({ state: 'failed', attempts: m.MAX_AUTO_ATTEMPTS, attemptedAt: at, createdAt: at, now }), false);
});

test('synced and unscheduled meetings are never retried', () => {
  const at = new Date('2026-11-28T10:00:00Z');
  const now = new Date(at.getTime() + m.RETRY_CAP_MS * 2);
  assert.equal(m.shouldAutoRetry({ state: 'synced', attempts: 0, attemptedAt: null, createdAt: at, now }), false);
  assert.equal(m.shouldAutoRetry({ state: 'none', attempts: 0, attemptedAt: null, createdAt: at, now }), false);
});
