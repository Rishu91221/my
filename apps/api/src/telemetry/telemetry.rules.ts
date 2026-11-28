/**
 * Performance telemetry rules (blueprint section 30). Pure: no I/O, so they can be checked without a database.
 *
 * Targets come from the blueprint: LCP at or under 2.5 s, INP under 200 ms, CLS at or under 0.1.
 * Rating thresholds follow the published Core Web Vitals bands, so a "good" here means the same as in
 * Google's field reports.
 */

export const VITALS = ['LCP', 'INP', 'CLS', 'FCP', 'TTFB'] as const;
export type Vital = (typeof VITALS)[number];

export const RATINGS = ['good', 'needs-improvement', 'poor'] as const;
export type Rating = (typeof RATINGS)[number];

/** Upper bound for a plausible reading. Anything above is a broken or forged beacon and is refused. */
const MAX_VALUE: Record<Vital, number> = { LCP: 60_000, INP: 60_000, CLS: 10, FCP: 60_000, TTFB: 60_000 };

export const THRESHOLDS: Record<Vital, { good: number; poor: number }> = {
  LCP: { good: 2500, poor: 4000 }, // ms
  INP: { good: 200, poor: 500 }, // ms
  CLS: { good: 0.1, poor: 0.25 }, // unitless
  FCP: { good: 1800, poor: 3000 }, // ms
  TTFB: { good: 800, poor: 1800 }, // ms
};

/** Blueprint section 30 budgets. Only the three Core Web Vitals named in the blueprint have a budget. */
export const BUDGETS: Partial<Record<Vital, number>> = { LCP: 2500, INP: 200, CLS: 0.1 };

export const MAX_PATH_LENGTH = 200;
export const DEFAULT_WINDOW_DAYS = 7;
export const MAX_WINDOW_DAYS = 90;

export function rate(metric: Vital, value: number): Rating {
  const t = THRESHOLDS[metric];
  if (value <= t.good) return 'good';
  if (value > t.poor) return 'poor';
  return 'needs-improvement';
}

/** Nearest-rank percentile, p between 0 and 1. Empty input gives null, never a made-up number. */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.min(sorted.length, Math.max(1, Math.ceil(p * sorted.length)));
  return sorted[rank - 1];
}

/** 'within' or 'over' when the metric has a budget, null when it has none. */
export function budgetStatus(metric: Vital, p75: number | null): 'within' | 'over' | null {
  const budget = BUDGETS[metric];
  if (budget === undefined || p75 === null) return null;
  return p75 <= budget ? 'within' : 'over';
}

/**
 * Keeps only the path, with no query string or fragment, so a beacon cannot store tokens or search text
 * from a URL. Returns null for anything that is not a plain absolute path.
 */
export function normalisePath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) return null;
  const path = raw.split(/[?#]/)[0];
  if (path.length === 0 || path.length > MAX_PATH_LENGTH) return null;
  if (/[\u0000-\u001f\u007f]/.test(path)) return null;
  return path.replace(/\/{2,}/g, '/');
}

export type VitalInput = { metric: Vital; value: number; path: string; rating: Rating };
export type VitalCheck = { ok: true; value: VitalInput } | { ok: false; error: string };

export function validateVital(body: unknown): VitalCheck {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Send a metric, a value and a path' };
  const { metric, value, path } = body as Record<string, unknown>;
  if (typeof metric !== 'string' || !(VITALS as readonly string[]).includes(metric)) {
    return { ok: false, error: `metric must be one of ${VITALS.join(', ')}` };
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_VALUE[metric as Vital]) {
    return { ok: false, error: `value for ${metric} must be a number between 0 and ${MAX_VALUE[metric as Vital]}` };
  }
  const cleanPath = normalisePath(path);
  if (cleanPath === null) return { ok: false, error: 'path must be a plain absolute path' };
  const m = metric as Vital;
  // Stored with two decimals for CLS and whole milliseconds for the rest, so rows stay comparable.
  const stored = m === 'CLS' ? Math.round(value * 10_000) / 10_000 : Math.round(value);
  return { ok: true, value: { metric: m, value: stored, path: cleanPath, rating: rate(m, stored) } };
}

/** Window in days for the admin summary. Missing or invalid input falls back to the default. */
export function clampWindowDays(raw: unknown): number {
  const n = typeof raw === 'string' ? Number(raw) : typeof raw === 'number' ? raw : NaN;
  if (!Number.isInteger(n) || n < 1) return DEFAULT_WINDOW_DAYS;
  return Math.min(n, MAX_WINDOW_DAYS);
}
