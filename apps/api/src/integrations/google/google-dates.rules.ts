/** Date helpers for the Google reports. Pure. Reporting days follow India time, as the rest of the business does. */

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Today's date in India time as YYYY-MM-DD. */
export function istToday(now: Date): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The last `days` days, ending today in India time. Days are clamped to 1 to 365. */
export function istDateRange(days: number, now: Date): { startDate: string; endDate: string } {
  const safe = Math.min(365, Math.max(1, Math.trunc(days) || 28));
  const end = istToday(now);
  const endMs = new Date(`${end}T00:00:00Z`).getTime();
  const startDate = new Date(endMs - (safe - 1) * DAY_MS).toISOString().slice(0, 10);
  return { startDate, endDate: end };
}

export function daysBetween(startDate: string, endDate: string): number {
  return Math.round((new Date(`${endDate}T00:00:00Z`).getTime() - new Date(`${startDate}T00:00:00Z`).getTime()) / DAY_MS);
}
