/**
 * Executive rules (blueprint section 11): objective progress, operational alerts and dashboard layouts.
 * Pure: no I/O and no framework imports, so test/executive.rules.test.cjs can check them directly.
 */

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const ok = <T>(value: T): { ok: true; value: T } => ({ ok: true, value });

/** Metrics an objective can track. Each name is a key in the analytics overview's `kpis`. */
export const OBJECTIVE_METRICS = [
  'collectedThisMonthMinor',
  'forecastMinor',
  'winRatePct',
  'leadConversionPct',
  'slaBreachRatePct',
  'csatAverage',
  'overdueProjects',
  'overdueReceivablesMinor',
] as const;
export type ObjectiveMetric = (typeof OBJECTIVE_METRICS)[number];

const LOWER_IS_BETTER = new Set<string>(['slaBreachRatePct', 'overdueProjects', 'overdueReceivablesMinor']);
export const isLowerBetter = (metric: string): boolean => LOWER_IS_BETTER.has(metric);

export type ObjectiveStatus = 'met' | 'in_progress' | 'missed' | 'no_data';

/**
 * Where an objective stands. A lower-is-better metric (breach rate, overdue count) is met at or under
 * the target. Progress is a percentage of the way to the target and never exceeds 100.
 */
export function objectiveProgress(
  metric: string,
  target: number,
  current: number | null,
  periodEnd: Date,
  now: Date,
): { status: ObjectiveStatus; progressPct: number } {
  if (current === null || !Number.isFinite(current)) return { status: 'no_data', progressPct: 0 };
  const lower = isLowerBetter(metric);
  const met = lower ? current <= target : current >= target;
  if (met) return { status: 'met', progressPct: 100 };

  let progressPct: number;
  if (lower) {
    progressPct = target <= 0 ? 0 : Math.round((target / current) * 100);
  } else {
    progressPct = target <= 0 ? 100 : Math.round((current / target) * 100);
  }
  progressPct = Math.min(100, Math.max(0, progressPct));
  return { status: now.getTime() > periodEnd.getTime() ? 'missed' : 'in_progress', progressPct };
}

export type AlertInput = {
  overdueReceivablesMinor: number;
  overdueProjects: number;
  unassignedOpenTickets: number;
  failedOutbox: number;
  failedWebhookDeliveries: number;
  milestonesAwaitingApproval: number;
};

export type Alert = { id: string; severity: 'critical' | 'warning' | 'info'; title: string; detail: string };

/** Overdue receivables at or above this (in paise) are critical. ₹10,000. */
export const RECEIVABLES_CRITICAL_MINOR = 1_000_000;
/** Overdue projects at or above this count are critical. */
export const OVERDUE_PROJECTS_CRITICAL = 3;

const rupees = (minor: number) => `₹${Math.round(minor / 100).toLocaleString('en-IN')}`;

/** Turns counts into the alert list the dashboard shows. Ordered most severe first. */
export function evaluateAlerts(input: AlertInput): Alert[] {
  const alerts: Alert[] = [];
  if (input.failedOutbox > 0) {
    alerts.push({
      id: 'outbox_failed',
      severity: 'critical',
      title: 'Emails or tasks have stopped sending',
      detail: `${input.failedOutbox} queued item(s) failed after all retries. Check the workflow runs.`,
    });
  }
  if (input.overdueReceivablesMinor > 0) {
    const critical = input.overdueReceivablesMinor >= RECEIVABLES_CRITICAL_MINOR;
    alerts.push({
      id: 'receivables_overdue',
      severity: critical ? 'critical' : 'warning',
      title: 'Overdue receivables',
      detail: `${rupees(input.overdueReceivablesMinor)} is past due. Review the aging report in Sales and finance.`,
    });
  }
  if (input.overdueProjects > 0) {
    alerts.push({
      id: 'projects_overdue',
      severity: input.overdueProjects >= OVERDUE_PROJECTS_CRITICAL ? 'critical' : 'warning',
      title: 'Projects past their due date',
      detail: `${input.overdueProjects} project(s) are not done and past due.`,
    });
  }
  if (input.failedWebhookDeliveries > 0) {
    alerts.push({
      id: 'webhooks_failed',
      severity: 'warning',
      title: 'Webhook deliveries failing',
      detail: `${input.failedWebhookDeliveries} delivery(ies) gave up. Check the receiving endpoint.`,
    });
  }
  if (input.unassignedOpenTickets > 0) {
    alerts.push({
      id: 'tickets_unassigned',
      severity: 'warning',
      title: 'Open tickets with no owner',
      detail: `${input.unassignedOpenTickets} open ticket(s) are not assigned to anyone.`,
    });
  }
  if (input.milestonesAwaitingApproval > 0) {
    alerts.push({
      id: 'milestones_waiting',
      severity: 'info',
      title: 'Milestones waiting for client approval',
      detail: `${input.milestonesAwaitingApproval} milestone(s) are awaiting approval.`,
    });
  }
  return alerts;
}

/** Widgets on the executive dashboard. Order and visibility are saved per admin. */
export const DASHBOARD_WIDGETS = ['alerts', 'objectives', 'kpis'] as const;
export type WidgetId = (typeof DASHBOARD_WIDGETS)[number];
export type DashboardLayout = { order: WidgetId[]; hidden: WidgetId[] };

export const DEFAULT_LAYOUT: DashboardLayout = { order: [...DASHBOARD_WIDGETS], hidden: [] };

/**
 * Checks a saved or submitted layout. Unknown or repeated widgets are refused. A widget missing from
 * `order` is added at the end, so a widget added in a later release still appears for existing admins.
 */
export function sanitiseLayout(input: unknown): Result<DashboardLayout> {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return fail('The layout must be an object');
  const { order, hidden } = input as { order?: unknown; hidden?: unknown };
  if (order !== undefined && !Array.isArray(order)) return fail('Order must be a list');
  if (hidden !== undefined && !Array.isArray(hidden)) return fail('Hidden must be a list');

  const known = new Set<string>(DASHBOARD_WIDGETS);
  const pick = (list: unknown[] | undefined, label: string): Result<WidgetId[]> => {
    const seen = new Set<string>();
    const out: WidgetId[] = [];
    for (const item of list ?? []) {
      if (typeof item !== 'string' || !known.has(item)) return fail(`Unknown widget in ${label}`);
      if (seen.has(item)) return fail(`Widget listed twice in ${label}: ${item}`);
      seen.add(item);
      out.push(item as WidgetId);
    }
    return ok(out);
  };

  const o = pick(order as unknown[] | undefined, 'order');
  if (!o.ok) return o;
  const h = pick(hidden as unknown[] | undefined, 'hidden');
  if (!h.ok) return h;

  const fullOrder = [...o.value, ...DASHBOARD_WIDGETS.filter((w) => !o.value.includes(w))];
  return ok({ order: fullOrder, hidden: h.value });
}
