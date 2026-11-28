import { describe, expect, it } from 'vitest';
import { calendarLabel, splitAttendees, toLocalInput } from './meeting-form';

describe('meeting form helpers', () => {
  it('splits attendees and drops blanks', () => {
    expect(splitAttendees(' a@x.com, ,b@y.org ,')).toEqual(['a@x.com', 'b@y.org']);
  });

  it('labels each calendar state', () => {
    expect(calendarLabel('synced', false)).toBe('In calendar');
    expect(calendarLabel('pending', false)).toBe('Calendar pending');
    expect(calendarLabel('failed', false)).toBe('Calendar failed');
    expect(calendarLabel('none', false)).toBe('Not in calendar');
  });

  it('wording changes right after saving', () => {
    expect(calendarLabel('none', true)).toBe('Meeting saved');
    expect(calendarLabel('pending', true)).toContain('being added');
  });
});

describe('toLocalInput', () => {
  it('formats a time for a datetime-local field in local time', () => {
    const iso = new Date(2026, 10, 28, 10, 30).toISOString();
    expect(toLocalInput(iso)).toBe('2026-11-28T10:30');
  });
});
