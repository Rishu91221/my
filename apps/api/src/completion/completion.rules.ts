/**
 * Project completion report (blueprint section 9). Pure: no I/O and no framework imports.
 * The service loads the rows; this file turns them into the figures the report shows and into CSV.
 *
 * Definitions, so the numbers can be checked by hand:
 * - Milestones complete: status 'approved' (approved by the client, the only route to approved).
 * - Deliverables accepted: status 'approved'.
 * - Tasks done: status 'done'. Overdue tasks: due date before today and not done.
 * - Delivery date: the latest milestone approval, but only once every milestone is approved. Otherwise null.
 * - Overdue milestones: due date before now and not approved.
 * - Budget vs actual: budget lines against expenses tagged to the project, per category.
 * - Ready to close: every milestone approved, every task done, and no overdue items.
 */
import { BudgetSummary, summarizeBudget, BudgetLine } from '../budgets/budgets.rules';

export type ReportProject = {
  id: number;
  name: string;
  status: string;
  startDate: Date | null;
  dueDate: Date | null;
};
export type ReportMilestone = { title: string; status: string; dueDate: Date | null; approvedAt: Date | null };
export type ReportDeliverable = { title: string; status: string; version: number };
export type ReportTask = { title: string; status: string; dueDate: string | null };

export type CompletionReport = {
  project: { id: number; name: string; status: string; startDate: string | null; plannedDueDate: string | null };
  delivery: {
    deliveredOn: string | null;
    plannedDueDate: string | null;
    /** Positive when delivered after the planned date, negative when early. Null until delivered. */
    daysVsPlan: number | null;
    /** Planned duration from start to due date, in days. */
    plannedDurationDays: number | null;
  };
  milestones: { total: number; complete: number; rows: { title: string; status: string; dueDate: string | null; approvedOn: string | null }[] };
  deliverables: { total: number; accepted: number; rows: { title: string; status: string; version: number }[] };
  tasks: { total: number; done: number; open: number; overdue: number };
  time: { totalMinutes: number };
  budget: BudgetSummary;
  overdue: { milestones: number; tasks: number; total: number };
  readyToClose: boolean;
  generatedOn: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** YYYY-MM-DD in UTC. Dates are stored as timestamps or as calendar dates, and reports compare days. */
export function dayString(d: Date | null | undefined): string | null {
  if (!d) return null;
  return d.toISOString().slice(0, 10);
}

/** Whole days from a to b (b minus a), using UTC calendar days. */
export function daysBetween(a: Date, b: Date): number {
  const ua = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), a.getUTCDate());
  const ub = Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate());
  return Math.round((ub - ua) / DAY_MS);
}

export function buildCompletionReport(input: {
  project: ReportProject;
  milestones: ReportMilestone[];
  deliverables: ReportDeliverable[];
  tasks: ReportTask[];
  timeMinutes: number;
  budgetLines: BudgetLine[];
  spentByCategory: Record<string, number>;
  now: Date;
}): CompletionReport {
  const { project, milestones, deliverables, tasks, now } = input;
  const today = dayString(now) as string;

  const milestonesComplete = milestones.filter((m) => m.status === 'approved').length;
  const allMilestonesApproved = milestones.length > 0 && milestonesComplete === milestones.length;

  const deliveredOn = allMilestonesApproved
    ? milestones.reduce<Date | null>((latest, m) => (m.approvedAt && (!latest || m.approvedAt > latest) ? m.approvedAt : latest), null)
    : null;

  const plannedDue = project.dueDate;
  const daysVsPlan = deliveredOn && plannedDue ? daysBetween(plannedDue, deliveredOn) : null;
  const plannedDurationDays = project.startDate && plannedDue ? daysBetween(project.startDate, plannedDue) : null;

  const overdueMilestones = milestones.filter((m) => m.status !== 'approved' && m.dueDate && m.dueDate < now).length;
  const tasksDone = tasks.filter((t) => t.status === 'done').length;
  const overdueTasks = tasks.filter((t) => t.status !== 'done' && t.dueDate !== null && t.dueDate < today).length;
  const overdueTotal = overdueMilestones + overdueTasks;

  const budget = summarizeBudget(input.budgetLines, input.spentByCategory);

  return {
    project: {
      id: project.id,
      name: project.name,
      status: project.status,
      startDate: dayString(project.startDate),
      plannedDueDate: dayString(plannedDue),
    },
    delivery: {
      deliveredOn: dayString(deliveredOn),
      plannedDueDate: dayString(plannedDue),
      daysVsPlan,
      plannedDurationDays,
    },
    milestones: {
      total: milestones.length,
      complete: milestonesComplete,
      rows: milestones.map((m) => ({
        title: m.title,
        status: m.status,
        dueDate: dayString(m.dueDate),
        approvedOn: dayString(m.approvedAt),
      })),
    },
    deliverables: {
      total: deliverables.length,
      accepted: deliverables.filter((d) => d.status === 'approved').length,
      rows: deliverables.map((d) => ({ title: d.title, status: d.status, version: d.version })),
    },
    tasks: {
      total: tasks.length,
      done: tasksDone,
      open: tasks.length - tasksDone,
      overdue: overdueTasks,
    },
    time: { totalMinutes: input.timeMinutes },
    budget,
    overdue: { milestones: overdueMilestones, tasks: overdueTasks, total: overdueTotal },
    readyToClose: allMilestonesApproved && tasksDone === tasks.length && overdueTotal === 0,
    generatedOn: today,
  };
}

/** Escapes one CSV field. Quotes any value with a comma, quote or line break, and doubles inner quotes. */
export function csvField(value: string | number | boolean | null): string {
  if (value === null) return '';
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const minorToRupees = (paise: number) => (paise / 100).toFixed(2);

/** Report as CSV: a summary block, then milestones, deliverables and budget rows. */
export function completionReportCsv(r: CompletionReport): string {
  const lines: (string | number | boolean | null)[][] = [];
  lines.push(['Project completion report']);
  lines.push(['Project', r.project.name]);
  lines.push(['Project status', r.project.status]);
  lines.push(['Start date', r.project.startDate]);
  lines.push(['Planned due date', r.delivery.plannedDueDate]);
  lines.push(['Delivered on', r.delivery.deliveredOn]);
  lines.push(['Days vs plan', r.delivery.daysVsPlan]);
  lines.push(['Milestones complete', `${r.milestones.complete} of ${r.milestones.total}`]);
  lines.push(['Deliverables accepted', `${r.deliverables.accepted} of ${r.deliverables.total}`]);
  lines.push(['Tasks done', `${r.tasks.done} of ${r.tasks.total}`]);
  lines.push(['Overdue items', r.overdue.total]);
  lines.push(['Time logged (hours)', (r.time.totalMinutes / 60).toFixed(2)]);
  lines.push(['Ready to close', r.readyToClose ? 'yes' : 'no']);
  lines.push(['Generated on', r.generatedOn]);
  lines.push([]);
  lines.push(['Milestone', 'Status', 'Due date', 'Approved on']);
  for (const m of r.milestones.rows) lines.push([m.title, m.status, m.dueDate, m.approvedOn]);
  lines.push([]);
  lines.push(['Deliverable', 'Status', 'Version']);
  for (const d of r.deliverables.rows) lines.push([d.title, d.status, d.version]);
  lines.push([]);
  lines.push(['Budget category', 'Budget (INR)', 'Spent (INR)', 'Remaining (INR)', 'Overspent']);
  for (const b of r.budget.rows) {
    lines.push([b.category, minorToRupees(b.budgetMinor), minorToRupees(b.spentMinor), minorToRupees(b.remainingMinor), b.overspent ? 'yes' : 'no']);
  }
  return lines.map((row) => row.map(csvField).join(',')).join('\r\n') + '\r\n';
}
