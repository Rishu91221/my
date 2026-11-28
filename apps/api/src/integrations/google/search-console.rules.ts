/** Google Search Console Search Analytics rules (blueprint section 14). Pure. */
import { daysBetween, isIsoDate, istToday } from './google-dates.rules';

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export const GSC_DIMENSIONS = ['date', 'query', 'page', 'country', 'device'] as const;
export const GSC_MAX_ROWS = 1000;
/** Search Console keeps 16 months of data. */
export const GSC_MAX_AGE_DAYS = 486;

export type GscRequest = { startDate: string; endDate: string; dimensions: string[]; rowLimit?: number };

export function buildSearchAnalyticsBody(input: GscRequest, now: Date): Result<Record<string, unknown>> {
  if (!isIsoDate(input.startDate) || !isIsoDate(input.endDate)) return { ok: false, error: 'Dates must be real YYYY-MM-DD dates' };
  const span = daysBetween(input.startDate, input.endDate);
  if (span < 0) return { ok: false, error: 'The start date is after the end date' };
  if (input.endDate > istToday(now)) return { ok: false, error: 'The end date cannot be in the future' };
  if (daysBetween(input.startDate, istToday(now)) > GSC_MAX_AGE_DAYS) return { ok: false, error: 'Search Console only keeps 16 months of data' };
  if (input.dimensions.length > 3) return { ok: false, error: 'Choose at most three dimensions' };
  for (const d of input.dimensions) if (!(GSC_DIMENSIONS as readonly string[]).includes(d)) return { ok: false, error: `Unknown dimension ${d}` };
  const rowLimit = Math.min(GSC_MAX_ROWS, Math.max(1, Math.trunc(input.rowLimit ?? 100)));
  return { ok: true, value: { startDate: input.startDate, endDate: input.endDate, dimensions: input.dimensions, rowLimit } };
}

export type GscRow = { keys: string[]; clicks: number; impressions: number; ctr: number; position: number };

export function parseSearchAnalytics(json: unknown, dimensionCount: number): Result<GscRow[]> {
  if (json === null || typeof json !== 'object') return { ok: false, error: 'Search Console response was not an object' };
  const rows = (json as { rows?: unknown }).rows;
  if (rows === undefined) return { ok: true, value: [] };
  if (!Array.isArray(rows)) return { ok: false, error: 'Search Console rows were not a list' };
  const out: GscRow[] = [];
  for (const r of rows as Array<Record<string, unknown>>) {
    const keys = Array.isArray(r.keys) ? r.keys.map((k) => String(k)) : [];
    if (keys.length !== dimensionCount) return { ok: false, error: 'Search Console row had the wrong shape' };
    const nums = [r.clicks, r.impressions, r.ctr, r.position].map(Number);
    if (nums.some((n) => !Number.isFinite(n))) return { ok: false, error: 'Search Console metric was not a number' };
    out.push({ keys, clicks: nums[0], impressions: nums[1], ctr: nums[2], position: nums[3] });
  }
  return { ok: true, value: out };
}
