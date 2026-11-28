/** Custom analytics reports (blueprint section 20). Pure rules: definitions, periods and change maths. */

export const METRICS = ['leads_created', 'tickets_opened', 'tickets_resolved'] as const;
export type Metric = (typeof METRICS)[number];
export const GROUPS = ['day', 'month'] as const;
export type Group = (typeof GROUPS)[number];
export const MAX_SPAN_DAYS = 731;
export const MAX_DAILY_SPAN_DAYS = 366;
const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export interface ReportDef {
  name: string;
  metric: Metric;
  group: Group;
  from: string;
  to: string;
  compare: boolean;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Inclusive number of days from `from` to `to`. */
export function spanDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
}

/** The equal-length period immediately before the range. */
export function previousPeriod(from: string, to: string): { from: string; to: string } {
  const span = spanDays(from, to);
  return { from: addDays(from, -span), to: addDays(from, -1) };
}

/** Percentage change, rounded to one decimal place. Null when there is nothing to compare against. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export function bucketFormat(group: Group): 'YYYY-MM-DD' | 'YYYY-MM' {
  return group === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';
}

function isRealDate(s: string): boolean {
  return ISO_DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
}

export function validateReport(input: unknown): Result<ReportDef> {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Report must be an object' };
  const r = input as Record<string, unknown>;
  if (typeof r.name !== 'string' || r.name.trim().length < 2 || r.name.length > 120) return { ok: false, error: 'Name must be 2 to 120 characters' };
  if (typeof r.metric !== 'string' || !(METRICS as readonly string[]).includes(r.metric)) return { ok: false, error: 'Unknown metric' };
  if (typeof r.group !== 'string' || !(GROUPS as readonly string[]).includes(r.group)) return { ok: false, error: 'Group must be day or month' };
  if (typeof r.from !== 'string' || !isRealDate(r.from) || typeof r.to !== 'string' || !isRealDate(r.to)) {
    return { ok: false, error: 'Dates must be real YYYY-MM-DD values' };
  }
  if (r.from > r.to) return { ok: false, error: 'From must not be after to' };
  const span = spanDays(r.from, r.to);
  if (span > MAX_SPAN_DAYS) return { ok: false, error: `A report covers at most ${MAX_SPAN_DAYS} days` };
  if (r.group === 'day' && span > MAX_DAILY_SPAN_DAYS) return { ok: false, error: `Daily grouping covers at most ${MAX_DAILY_SPAN_DAYS} days` };
  if (typeof r.compare !== 'boolean') return { ok: false, error: 'compare must be true or false' };
  return {
    ok: true,
    value: { name: r.name.trim(), metric: r.metric as Metric, group: r.group as Group, from: r.from, to: r.to, compare: r.compare },
  };
}
