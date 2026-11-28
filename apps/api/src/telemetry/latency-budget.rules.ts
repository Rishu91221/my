/**
 * Endpoint latency budgets (blueprint section 30). Pure: no I/O and no framework imports.
 *
 * Each request is put in a route class, and the class's p95 is compared with its budget. A breach is
 * only reported when there are enough samples, so one slow request cannot raise an alert on its own.
 */
import { shouldAlert } from '../infra/monitoring/monitoring.rules';
import { percentile } from './telemetry.rules';

export const ROUTE_CLASSES = ['public_read', 'admin_read', 'admin_write', 'webhook', 'ai_call'] as const;
export type RouteClass = (typeof ROUTE_CLASSES)[number];

/** p95 budgets in milliseconds. The AI class is generous because it calls an external model. */
export const P95_BUDGET_MS: Record<RouteClass, number> = {
  public_read: 300,
  admin_read: 500,
  admin_write: 800,
  webhook: 1000,
  ai_call: 15000,
};

/** Fewer samples than this and no breach is reported. */
export const MIN_SAMPLES = 20;

/** Alerts for the same route class are sent at most once in this window. */
export const BUDGET_ALERT_COOLDOWN_MS = 30 * 60 * 1000;

/**
 * Puts a request in a route class. Webhooks and AI calls are matched first. Any other write is
 * budgeted as an admin write, which is the stricter budget, including public form posts.
 */
export function classifyRoute(method: string, rawPath: string): RouteClass {
  const path = rawPath.split('?')[0].toLowerCase();
  const verb = method.toUpperCase();
  if (/\/webhooks?(\/|$)/.test(path)) return 'webhook';
  if (verb === 'POST' && /\/ai(\/|$)/.test(path)) return 'ai_call';
  if (verb === 'GET' || verb === 'HEAD') {
    return /\/admin(\/|$)/.test(path) ? 'admin_read' : 'public_read';
  }
  return 'admin_write';
}

export type BudgetResult = {
  routeClass: RouteClass;
  sampleCount: number;
  p95Ms: number | null;
  budgetMs: number;
  enoughSamples: boolean;
  breached: boolean;
};

/** Compares one route class's samples with its budget. Empty or thin data never counts as a breach. */
export function evaluateBudget(routeClass: RouteClass, durationsMs: number[]): BudgetResult {
  const valid = durationsMs.filter((d) => Number.isFinite(d) && d >= 0);
  const budgetMs = P95_BUDGET_MS[routeClass];
  const p95Ms = percentile(valid, 0.95);
  const enoughSamples = valid.length >= MIN_SAMPLES;
  return {
    routeClass,
    sampleCount: valid.length,
    p95Ms,
    budgetMs,
    enoughSamples,
    breached: enoughSamples && p95Ms !== null && p95Ms > budgetMs,
  };
}

/**
 * The alert text for a breach, or null when there is nothing to send. Only the route class and the
 * numbers appear here, never a path, user id or request body.
 */
export function budgetAlertMessage(result: BudgetResult): string | null {
  if (!result.breached || result.p95Ms === null) return null;
  return `Latency budget breached: ${result.routeClass} p95 is ${Math.round(result.p95Ms)} ms, budget ${result.budgetMs} ms, from ${result.sampleCount} requests.`;
}

/** Decides whether to send the alert now, using the same cooldown rule as the error alerts. */
export function shouldSendBudgetAlert(
  result: BudgetResult,
  lastAlertAt: number,
  now: number,
): boolean {
  return budgetAlertMessage(result) !== null && shouldAlert(lastAlertAt, now, BUDGET_ALERT_COOLDOWN_MS);
}

/** The watcher evaluates budgets every this many requests, so checks cost almost nothing per request. */
export const EVALUATE_EVERY = 50;

export function isEvaluationTick(requestCount: number): boolean {
  return requestCount > 0 && requestCount % EVALUATE_EVERY === 0;
}
