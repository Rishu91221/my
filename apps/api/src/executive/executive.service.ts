import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import { AnalyticsService } from '../analytics/analytics.service';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import {
  dashboardLayouts, departments, employees, invoices, milestones, outbox, payments, projectTasks, strategicObjectives,
  supportTickets, timeEntries, webhookDeliveries,
} from '../db/schema';
import {
  Alert, DashboardLayout, DEFAULT_LAYOUT, evaluateAlerts, objectiveProgress, ObjectiveMetric, OBJECTIVE_METRICS, sanitiseLayout,
} from './executive.rules';
import {
  departmentRows, DepartmentInput, NetPaidByClient, retentionSummary, windowsFor,
} from './retention.rules';

const currentValue = (kpis: unknown, metric: string): number | null => {
  if (!(OBJECTIVE_METRICS as readonly string[]).includes(metric)) return null;
  const v = (kpis as Record<string, unknown>)[metric];
  return typeof v === 'number' ? v : null;
};

@Injectable()
export class ExecutiveService {
  constructor(@Inject(DB) private readonly db: Db, private readonly analytics: AnalyticsService, private readonly audit: AuditService) {}

  /** Operational alerts, built from the overview KPIs and a few live counts. */
  async alerts(tenantId: string, now: Date = new Date()): Promise<Alert[]> {
    const overview = await this.analytics.overview(now, tenantId);
    const [tickets] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(supportTickets)
      .where(and(eq(supportTickets.tenantId, tenantId), inArray(supportTickets.status, ['open', 'pending']), isNull(supportTickets.assignee)));
    const [failedOutbox] = await this.db.select({ n: sql<number>`count(*)::int` }).from(outbox).where(and(eq(outbox.tenantId, tenantId), eq(outbox.status, 'failed')));
    const [failedHooks] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(webhookDeliveries)
      .where(and(eq(webhookDeliveries.tenantId, tenantId), eq(webhookDeliveries.status, 'failed')));
    const [awaiting] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(milestones)
      .where(and(eq(milestones.tenantId, tenantId), eq(milestones.status, 'awaiting_approval')));

    return evaluateAlerts({
      overdueReceivablesMinor: Number(overview.kpis.overdueReceivablesMinor ?? 0),
      overdueProjects: Number(overview.kpis.overdueProjects ?? 0),
      unassignedOpenTickets: tickets?.n ?? 0,
      failedOutbox: failedOutbox?.n ?? 0,
      failedWebhookDeliveries: failedHooks?.n ?? 0,
      milestonesAwaitingApproval: awaiting?.n ?? 0,
    });
  }

  /** Active objectives with their current value and progress. */
  async objectives(tenantId: string, now: Date = new Date()) {
    const overview = await this.analytics.overview(now, tenantId);
    const rows = await this.db
      .select()
      .from(strategicObjectives)
      .where(and(eq(strategicObjectives.tenantId, tenantId), isNull(strategicObjectives.archivedAt)))
      .orderBy(desc(strategicObjectives.id))
      .limit(100);
    return rows.map((r) => {
      const current = currentValue(overview.kpis, r.metric);
      const progress = objectiveProgress(r.metric, r.target, current, r.periodEnd, now);
      return { id: r.id, title: r.title, metric: r.metric, target: r.target, periodEnd: r.periodEnd, current, ...progress };
    });
  }

  async createObjective(tenantId: string, actor: string, ip: string, input: { title: string; metric: ObjectiveMetric; target: number; periodEnd: Date }) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(strategicObjectives)
        .values({ tenantId, title: input.title, metric: input.metric, target: input.target, periodEnd: input.periodEnd, createdBy: actor })
        .returning();
      await this.audit.record(actor, `Created objective ${row.id}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  async archiveObjective(tenantId: string, actor: string, ip: string, id: number, now: Date = new Date()) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(strategicObjectives)
        .set({ archivedAt: now })
        .where(and(eq(strategicObjectives.tenantId, tenantId), eq(strategicObjectives.id, id), isNull(strategicObjectives.archivedAt)))
        .returning({ id: strategicObjectives.id });
      if (!row) throw new NotFoundException('Objective not found or already archived');
      await this.audit.record(actor, `Archived objective ${id}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /**
   * Client retention over two windows of `days` days: the clients who paid in the previous window and how many of
   * them paid again in the current one, plus the share of current revenue that came from repeat clients.
   */
  async retention(tenantId: string, now: Date = new Date(), days = 90) {
    const { prevStart, currStart } = windowsFor(now, days);

    const netPaid = async (from: Date, to: Date): Promise<NetPaidByClient> => {
      const rows = await this.db
        .select({
          contactId: invoices.contactId,
          net: sql<string>`coalesce(sum(case when ${payments.kind} = 'refund' then -${payments.amountMinor} else ${payments.amountMinor} end), 0)`,
        })
        .from(payments)
        .innerJoin(invoices, eq(payments.invoiceId, invoices.id))
        .where(and(eq(payments.tenantId, tenantId), gte(payments.createdAt, from), lt(payments.createdAt, to)))
        .groupBy(invoices.contactId);
      return new Map(rows.map((r) => [r.contactId, Number(r.net)]));
    };

    const [previous, current] = await Promise.all([netPaid(prevStart, currStart), netPaid(currStart, now)]);
    return {
      days,
      previousFrom: prevStart.toISOString(),
      currentFrom: currStart.toISOString(),
      generatedAt: now.toISOString(),
      ...retentionSummary(previous, current),
    };
  }

  /**
   * Per department over the last `days` days: headcount (active employees), logged hours, projects worked on, and
   * on-time delivery (done tasks completed by their due date). Task completion uses the task's last update time,
   * because the task does not store a separate completion time.
   */
  async departments(tenantId: string, now: Date = new Date(), days = 90) {
    const since = windowsFor(now, days).currStart;
    const sinceDate = since.toISOString().slice(0, 10);

    const deptRows = await this.db.select({ id: departments.id, name: departments.name }).from(departments).where(eq(departments.tenantId, tenantId));

    const headRows = await this.db
      .select({ departmentId: employees.departmentId, n: sql<number>`count(*)::int` })
      .from(employees)
      .where(and(eq(employees.tenantId, tenantId), eq(employees.status, 'active'), isNotNull(employees.departmentId)))
      .groupBy(employees.departmentId);

    const hourRows = await this.db
      .select({
        departmentId: employees.departmentId,
        minutes: sql<number>`coalesce(sum(${timeEntries.minutes}), 0)::int`,
        projects: sql<number>`count(distinct ${timeEntries.projectId})::int`,
      })
      .from(timeEntries)
      .innerJoin(employees, eq(timeEntries.employeeId, employees.id))
      .where(and(eq(timeEntries.tenantId, tenantId), gte(timeEntries.workDate, sinceDate)))
      .groupBy(employees.departmentId);

    const taskRows = await this.db
      .select({
        departmentId: employees.departmentId,
        withDue: sql<number>`count(*)::int`,
        onTime: sql<number>`sum(case when to_char(${projectTasks.updatedAt} at time zone 'Asia/Kolkata', 'YYYY-MM-DD') <= ${projectTasks.dueDate} then 1 else 0 end)::int`,
      })
      .from(projectTasks)
      .innerJoin(employees, eq(projectTasks.assignee, employees.fullName))
      .where(and(eq(projectTasks.tenantId, tenantId), eq(projectTasks.status, 'done'), isNotNull(projectTasks.dueDate), gte(projectTasks.updatedAt, since)))
      .groupBy(employees.departmentId);

    const head = new Map(headRows.map((r) => [r.departmentId, r]));
    const hours = new Map(hourRows.map((r) => [r.departmentId, r]));
    const tasks = new Map(taskRows.map((r) => [r.departmentId, r]));

    const inputs: DepartmentInput[] = deptRows.map((d) => ({
      departmentId: d.id,
      name: d.name,
      headcount: head.get(d.id)?.n ?? 0,
      minutes: hours.get(d.id)?.minutes ?? 0,
      projects: hours.get(d.id)?.projects ?? 0,
      doneWithDue: tasks.get(d.id)?.withDue ?? 0,
      doneOnTime: tasks.get(d.id)?.onTime ?? 0,
    }));

    return { days, since: since.toISOString(), rows: departmentRows(inputs) };
  }

  /** The admin's saved layout, or the default if they have not saved one. */
  async getLayout(tenantId: string, actor: string): Promise<DashboardLayout> {
    const [row] = await this.db.select().from(dashboardLayouts).where(and(eq(dashboardLayouts.tenantId, tenantId), eq(dashboardLayouts.username, actor))).limit(1);
    if (!row) return DEFAULT_LAYOUT;
    const checked = sanitiseLayout(row.layout);
    return checked.ok ? checked.value : DEFAULT_LAYOUT;
  }

  async saveLayout(tenantId: string, actor: string, ip: string, raw: unknown, now: Date = new Date()): Promise<DashboardLayout> {
    const checked = sanitiseLayout(raw);
    if (!checked.ok) throw new BadRequestException(checked.error);
    await this.db.transaction(async (tx) => {
      await tx
        .insert(dashboardLayouts)
        .values({ tenantId, username: actor, layout: checked.value, updatedAt: now })
        .onConflictDoUpdate({ target: dashboardLayouts.username, set: { layout: checked.value, updatedAt: now } });
      await this.audit.record(actor, 'Saved executive dashboard layout', ip, tx, undefined, tenantId);
    });
    return checked.value;
  }
}
