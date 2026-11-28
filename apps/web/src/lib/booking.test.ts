import { describe, expect, it } from 'vitest';
import { buildSlots, formatIsoWithIstOffset, groupByDay, istInstant, toIst, validateBookingForm } from './booking';

// Monday 30 November 2026, 10:00 India time.
const NOW = new Date('2026-11-30T04:30:00Z');

describe('booking slots', () => {
  it('starts four hours after now, exactly at the notice limit', () => {
    const slots = buildSlots(NOW);
    expect(slots[0].dateKey).toBe('2026-11-30');
    expect(slots[0].time).toBe('14:00');
  });

  it('offers only weekday slots between 10:00 and 17:30 on the 30-minute grid', () => {
    for (const s of buildSlots(NOW)) {
      const parts = toIst(new Date(s.startsAt));
      expect(parts.weekday >= 1 && parts.weekday <= 5).toBe(true);
      expect(parts.minuteOfDay >= 600 && parts.minuteOfDay <= 1050).toBe(true);
      expect(parts.minuteOfDay % 30).toBe(0);
    }
  });

  it('never offers a slot more than 30 days ahead', () => {
    const slots = buildSlots(NOW);
    const last = new Date(slots[slots.length - 1].startsAt).getTime();
    expect(last - NOW.getTime()).toBeLessThanOrEqual(30 * 24 * 60 * 60 * 1000);
  });

  it('writes ISO strings with the +05:30 offset the API expects', () => {
    expect(formatIsoWithIstOffset(istInstant(2026, 10, 30, 600))).toBe('2026-11-30T10:00:00+05:30');
  });

  it('groups slots by day with no weekend days', () => {
    const days = groupByDay(buildSlots(NOW));
    expect(days.length).toBeGreaterThan(0);
    for (const d of days) {
      expect(d.label.startsWith('Sat') || d.label.startsWith('Sun')).toBe(false);
      expect(d.slots.every((s) => s.dateKey === d.dateKey)).toBe(true);
    }
  });
});

describe('booking form validation', () => {
  const good = { name: 'Asha Rao', email: 'asha@example.com', phone: '9876543210', topic: 'Website rebuild' };

  it('accepts a complete form', () => {
    expect(validateBookingForm(good)).toBeNull();
  });

  it('names the first problem', () => {
    expect(validateBookingForm({ ...good, name: 'A' })).toMatch(/name/);
    expect(validateBookingForm({ ...good, email: 'not-an-email' })).toMatch(/email/);
    expect(validateBookingForm({ ...good, phone: '123' })).toMatch(/phone/);
    expect(validateBookingForm({ ...good, topic: 'ok' })).toMatch(/discuss/);
  });
});
