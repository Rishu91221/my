/** Google Analytics 4 Data API rules (blueprint section 20 and 21). Pure. */
import { daysBetween, isIsoDate } from './google-dates.rules';

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export const GA_DIMENSIONS = ['date', 'sessionDefaultChannelGroup', 'pagePath'] as const;
export const GA_METRICS = ['sessions', 'activeUsers', 'screenPageViews', 'engagementRate'] as const;
export const GA_MAX_ROWS = 250;
export const GA_MAX_RANGE_DAYS = 366;

export type GaRequest = { startDate: string; endDate: string; dimensions: string[]; metrics: string[]; limit?: number };

/** Builds the runReport body. Only the listed dimensions and metrics can be asked for. */
export function buildRunReportBody(input: GaRequest): Result<Record<string, unknown>> {
  if (!isIsoDate(input.startDate) || !isIsoDate(input.endDate)) return { ok: false, error: 'Dates must be real YYYY-MM-DD dates' };
  const span = daysBetween(input.startDate, input.endDate);
  if (span < 0) return { ok: false, error: 'The start date is after the end date' };
  if (span + 1 > GA_MAX_RANGE_DAYS) return { ok: false, error: 'The date range is longer than the Analytics limit' };
  if (input.dimensions.length < 1 || input.dimensions.length > 2) return { ok: false, error: 'Choose one or two dimensions' };
  if (input.metrics.length < 1 || input.metrics.length > 4) return { ok: false, error: 'Choose one to four metrics' };
  for (const d of input.dimensions) if (!(GA_DIMENSIONS as readonly string[]).includes(d)) return { ok: false, error: `Unknown dimension ${d}` };
  for (const m of input.metrics) if (!(GA_METRICS as readonly string[]).includes(m)) return { ok: false, error: `Unknown metric ${m}` };
  const limit = Math.min(GA_MAX_ROWS, Math.max(1, Math.trunc(input.limit ?? 100)));
  return {
    ok: true,
    value: {
      dateRanges: [{ startDate: input.startDate, endDate: input.endDate }],
      dimensions: input.dimensions.map((name) => ({ name })),
      metrics: input.metrics.map((name) => ({ name })),
      limit,
    },
  };
}

export type GaRow = { dimensions: string[]; metrics: number[] };

/** Reads a runReport response. Every metric must be a finite number. */
export function parseRunReport(json: unknown, dimensionCount: number, metricCount: number): Result<GaRow[]> {
  if (json === null || typeof json !== 'object') return { ok: false, error: 'Analytics response was not an object' };
  const rows = (json as { rows?: unknown }).rows;
  if (rows === undefined) return { ok: true, value: [] };
  if (!Array.isArray(rows)) return { ok: false, error: 'Analytics rows were not a list' };
  const out: GaRow[] = [];
  for (const row of rows as Array<{ dimensionValues?: { value?: unknown }[]; metricValues?: { value?: unknown }[] }>) {
    const dims = (row.dimensionValues ?? []).map((v) => String(v.value ?? ''));
    const mets = (row.metricValues ?? []).map((v) => Number(v.value));
    if (dims.length !== dimensionCount || mets.length !== metricCount) return { ok: false, error: 'Analytics row had the wrong shape' };
    if (mets.some((m) => !Number.isFinite(m))) return { ok: false, error: 'Analytics metric was not a number' };
    out.push({ dimensions: dims, metrics: mets });
  }
  return { ok: true, value: out };
}
