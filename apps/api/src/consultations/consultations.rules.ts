/**
 * Pure rules for consultation booking. No I/O here, so every rule can be checked
 * without a database (see scripts/unit-phase11.cjs).
 *
 * Times are India Standard Time (UTC+05:30, no daylight saving), because the studio
 * is in India. Slots are 30 minutes, Monday to Friday, starting 10:00 and ending by 18:00.
 */

export const SLOT_MINUTES = 30;
export const IST_OFFSET_MINUTES = 330;
export const DAY_START_MINUTE = 10 * 60; // 10:00 IST
export const DAY_END_MINUTE = 18 * 60; // 18:00 IST, the last slot must end by then
export const MIN_NOTICE_MS = 4 * 60 * 60 * 1000; // at least 4 hours ahead
export const MAX_AHEAD_MS = 30 * 24 * 60 * 60 * 1000; // at most 30 days ahead

export const CONSULTATION_STATUSES = ['requested', 'confirmed', 'completed', 'cancelled'] as const;
export type ConsultationStatus = (typeof CONSULTATION_STATUSES)[number];

const TRANSITIONS: Record<ConsultationStatus, readonly ConsultationStatus[]> = {
  requested: ['confirmed', 'cancelled'],
  confirmed: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function canTransition(from: string, to: string): boolean {
  if (!(from in TRANSITIONS)) return false;
  return (TRANSITIONS[from as ConsultationStatus] as readonly string[]).includes(to);
}

/** Wall-clock fields in India time for an instant. Uses UTC getters on a shifted copy, so the host time zone never matters. */
export function istParts(instant: Date): { weekday: number; minuteOfDay: number } {
  const shifted = new Date(instant.getTime() + IST_OFFSET_MINUTES * 60_000);
  return {
    weekday: shifted.getUTCDay(), // 0 Sunday ... 6 Saturday
    minuteOfDay: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

/**
 * Returns null when the slot can be booked, or the reason it cannot.
 * `now` is passed in so the rule is deterministic under test.
 */
export function validateSlot(startsAt: Date, now: Date): string | null {
  if (Number.isNaN(startsAt.getTime())) return 'The chosen time is not a valid date';
  if (startsAt.getUTCSeconds() !== 0 || startsAt.getUTCMilliseconds() !== 0) {
    return 'Consultations start on the hour or half hour';
  }
  const { weekday, minuteOfDay } = istParts(startsAt);
  if (weekday === 0 || weekday === 6) return 'Consultations are booked Monday to Friday';
  // Minute-of-day in IST must sit on the 30-minute grid.
  if (minuteOfDay % SLOT_MINUTES !== 0) return 'Consultations start on the hour or half hour';
  if (minuteOfDay < DAY_START_MINUTE || minuteOfDay + SLOT_MINUTES > DAY_END_MINUTE) {
    return 'Consultations run between 10:00 and 18:00 India time';
  }
  const delta = startsAt.getTime() - now.getTime();
  if (delta < MIN_NOTICE_MS) return 'Please choose a time at least 4 hours from now';
  if (delta > MAX_AHEAD_MS) return 'Consultations can be booked up to 30 days ahead';
  return null;
}
