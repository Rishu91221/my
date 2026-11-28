const { test } = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load-ts.cjs');
const g = load('integrations/google/google-calendar.rules');
const m = load('meetings/meetings.rules');

// These tests encode Google Calendar's documented contract. They run offline. A sandbox run against a real
// calendar is still required before release, and the checklist is in docs/google-calendar-sandbox.md.

test('event ids follow Google\'s rule: 5 to 1024 characters from a to v and 0 to 9', () => {
  assert.equal(g.isValidGoogleEventId('abcde'), true);
  assert.equal(g.isValidGoogleEventId('a'.repeat(1024)), true);
  for (const bad of ['abcd', 'a'.repeat(1025), 'ABCDE', 'wxyz1', 'abc-d', 'abc_d', '']) {
    assert.equal(g.isValidGoogleEventId(bad), false, bad);
  }
});

test('every id the meeting code generates is accepted by the Google rule', () => {
  for (let seed = 0; seed < 50; seed += 1) {
    const bytes = Uint8Array.from({ length: 16 }, (_, i) => (seed * 31 + i * 7) & 0xff);
    assert.equal(g.isValidGoogleEventId(m.calendarEventId(bytes)), true);
  }
});

test('a 409 means the event exists, a 404 or 410 means it is missing, and 5xx and 429 are retryable', () => {
  assert.equal(g.classifyFailure(409), 'exists');
  assert.equal(g.classifyFailure(404), 'missing');
  assert.equal(g.classifyFailure(410), 'missing');
  assert.equal(g.classifyFailure(503), 'transient');
  assert.equal(g.classifyFailure(429), 'transient');
  assert.equal(g.classifyFailure(400), 'refused');
  assert.equal(g.classifyFailure(403), 'refused');
});

test('an overlapping event blocks the window, except the meeting itself', () => {
  const start = new Date('2026-11-28T10:00:00+05:30');
  const end = new Date('2026-11-28T11:00:00+05:30');
  const items = [
    { id: 'mine0000', start: { dateTime: '2026-11-28T10:00:00+05:30' }, end: { dateTime: '2026-11-28T11:00:00+05:30' } },
    { id: 'other001', start: { dateTime: '2026-11-28T10:30:00+05:30' }, end: { dateTime: '2026-11-28T12:00:00+05:30' } },
  ];
  assert.deepEqual(g.conflictingEventIds(items, start, end, 'mine0000'), ['other001']);
});

test('touching events do not conflict, and cancelled events are ignored', () => {
  const start = new Date('2026-11-28T10:00:00+05:30');
  const end = new Date('2026-11-28T11:00:00+05:30');
  const items = [
    { id: 'before001', start: { dateTime: '2026-11-28T09:00:00+05:30' }, end: { dateTime: '2026-11-28T10:00:00+05:30' } },
    { id: 'gone0001', status: 'cancelled', start: { dateTime: '2026-11-28T10:00:00+05:30' }, end: { dateTime: '2026-11-28T11:00:00+05:30' } },
  ];
  assert.deepEqual(g.conflictingEventIds(items, start, end, ''), []);
});

test('an all-day event blocks the business day it falls on', () => {
  const start = new Date('2026-11-28T14:00:00+05:30');
  const end = new Date('2026-11-28T15:00:00+05:30');
  const items = [{ id: 'holiday01', start: { date: '2026-11-28' }, end: { date: '2026-11-29' } }];
  assert.deepEqual(g.conflictingEventIds(items, start, end, ''), ['holiday01']);
});
