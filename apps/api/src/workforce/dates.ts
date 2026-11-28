/**
 * Calendar helpers for leave and time entries. Dates are YYYY-MM-DD strings and are compared as
 * strings, which orders them correctly. All arithmetic is done in UTC to avoid timezone drift.
 */

const DAY_MS = 86_400_000;
export const MINUTES_PER_DAY = 24 * 60;

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function addDays(value: string, days: number): string {
  return new Date(Date.parse(`${value}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Inclusive count of calendar days between two ISO dates. Returns 0 if end is before start. */
export function daysInclusive(start: string, end: string): number {
  const diff = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / DAY_MS);
  return diff < 0 ? 0 : diff + 1;
}

/** Monday of the ISO week containing `value`. */
export function weekStart(value: string): string {
  const dow = (new Date(`${value}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(value, -dow);
}

export function rangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

/** Number of days shared by two inclusive ranges. */
export function overlapDays(aStart: string, aEnd: string, bStart: string, bEnd: string): number {
  if (!rangesOverlap(aStart, aEnd, bStart, bEnd)) return 0;
  const start = aStart > bStart ? aStart : bStart;
  const end = aEnd < bEnd ? aEnd : bEnd;
  return daysInclusive(start, end);
}

/**
 * Planned utilisation for one week. `loggedMinutes` is the time booked, `capacityHours` the weekly
 * target, and `leaveDays` the approved leave in that week. Capacity shrinks by leave, counted over a
 * five-day week and capped at zero. Utilisation is null when nothing can be planned.
 */
export function weeklyUtilisation(loggedMinutes: number, capacityHours: number, leaveDays: number) {
  const workdaysLost = Math.min(5, leaveDays);
  const effectiveCapacityMinutes = Math.round(capacityHours * 60 * ((5 - workdaysLost) / 5));
  const utilisationPct = effectiveCapacityMinutes > 0 ? Math.round((loggedMinutes / effectiveCapacityMinutes) * 100) : null;
  const flag =
    utilisationPct === null ? 'no_capacity' : utilisationPct > 100 ? 'over' : utilisationPct < 60 ? 'under' : 'ok';
  return { effectiveCapacityMinutes, utilisationPct, flag: flag as 'no_capacity' | 'over' | 'under' | 'ok' };
}
