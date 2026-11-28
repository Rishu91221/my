import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lt, ne, sql } from 'drizzle-orm';
import { STAGE_PROBABILITY } from '../crm/lead-score';
import { DB, Db } from '../db/db.module';
import { contacts, invoices, leads, milestones, opportunities, payments, projects, supportTickets, timeEntries } from '../db/schema';
import { isOpenStatus, Priority, wasResolutionBreached } from '../support/sla';
import { addDays, weekStart, todayIso } from '../workforce/dates';
import { agingBucket, AGING_BUCKETS, AgingBucket, daysBetween, monthKeys, paiseToRupees, ratePct, toCsv } from './metrics';

/** Month boundaries use Indian time, since the business books in INR. */
const MONTH_EXPR = sql`to_char(${payments.createdAt} AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM')`;

export const REPORTS = ['revenue', 'invoices', 'pipeline', 'tickets'] as const;
export type Report = (typeof REPORTS)[number];

@Injectable()
export class AnalyticsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Collected cash per month (payments minus refunds). Months with no activity show as zero. */
  async revenueByMonth(now: Date, months: number, tenantId: string) {
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
    const rows = await this.db
      .select({
        month: MONTH_EXPR,
        collectedMinor: sql<number>`coalesce(sum(case when ${payments.kind} = 'payment' then ${payments.amountMinor} else 0 end), 0)::float8`,
        refundedMinor: sql<number>`coalesce(sum(case when ${payments.kind} = 'refund' then ${payments.amountMinor} else 0 end), 0)::float8`,
      })
      .from(payments)
      .where(and(eq(payments.tenantId, tenantId), gte(payments.createdAt, since)))
      .groupBy(MONTH_EXPR);

    const byMonth = new Map(rows.map((r) => [r.month, r]));
    return monthKeys(now, months).map((month) => {
      const r = byMonth.get(month);
      const collectedMinor = Number(r?.collectedMinor ?? 0);
      const refundedMinor = Number(r?.refundedMinor ?? 0);
      return { month, collectedMinor, refundedMinor, netMinor: collectedMinor - refundedMinor };
    });
  }

  /** Outstanding balance on open invoices, grouped by how many days past due they are. */
  async invoiceAging(now: Date, tenantId: string) {
    const open = await this.db
      .select({ id: invoices.id, number: invoices.number, totalMinor: invoices.totalMinor, dueAt: invoices.dueAt, contactId: invoices.contactId })
      .from(invoices)
      .where(and(eq(invoices.tenantId, tenantId), eq(invoices.status, 'open')))
      .orderBy(asc(invoices.dueAt))
      .limit(5000);

    const netPaid = new Map<number, number>();
    if (open.length) {
      const paid = await this.db
        .select({
          invoiceId: payments.invoiceId,
          net: sql<number>`coalesce(sum(case when ${payments.kind} = 'payment' then ${payments.amountMinor} else -${payments.amountMinor} end), 0)::float8`,
        })
        .from(payments)
        .where(and(eq(payments.tenantId, tenantId), inArray(payments.invoiceId, open.map((i) => i.id))))
        .groupBy(payments.invoiceId);
      for (const p of paid) netPaid.set(p.invoiceId, Number(p.net));
    }

    const buckets: Record<AgingBucket, { count: number; outstandingMinor: number }> = {
      not_due: { count: 0, outstandingMinor: 0 },
      '1_30': { count: 0, outstandingMinor: 0 },
      '31_60': { count: 0, outstandingMinor: 0 },
      '61_90': { count: 0, outstandingMinor: 0 },
      '90_plus': { count: 0, outstandingMinor: 0 },
    };
    const detail = [];
    for (const inv of open) {
      const outstanding = Math.max(0, inv.totalMinor - (netPaid.get(inv.id) ?? 0));
      if (outstanding === 0) continue;
      const daysOverdue = inv.dueAt ? daysBetween(inv.dueAt, now) : 0;
      const bucket = agingBucket(daysOverdue);
      buckets[bucket].count += 1;
      buckets[bucket].outstandingMinor += outstanding;
      detail.push({ id: inv.id, number: inv.number, outstandingMinor: outstanding, dueAt: inv.dueAt, daysOverdue: Math.max(0, daysOverdue), bucket });
    }
    return { buckets: AGING_BUCKETS.map((b) => ({ bucket: b, ...buckets[b] })), detail };
  }

  /** Lead status counts and the share that became deals. */
  async leadFunnel(tenantId: string) {
    const rows = await this.db
      .select({ status: leads.status, count: sql<number>`count(*)::int` })
      .from(leads)
      .where(eq(leads.tenantId, tenantId))
      .groupBy(leads.status);
    const count = (s: string) => rows.find((r) => r.status === s)?.count ?? 0;
    const total = rows.reduce((sum, r) => sum + r.count, 0);
    return {
      total,
      byStatus: rows,
      converted: count('converted'),
      conversionPct: ratePct(count('converted'), total),
    };
  }

  /** Open deals by stage and the probability-weighted forecast. Win rate counts won against decided deals. */
  async pipeline(now: Date, tenantId: string) {
    const rows = await this.db
      .select({
        stage: opportunities.stage,
        count: sql<number>`count(*)::int`,
        valueMinor: sql<number>`coalesce(sum(${opportunities.valueMinor}), 0)::float8`,
      })
      .from(opportunities)
      .where(eq(opportunities.tenantId, tenantId))
      .groupBy(opportunities.stage);

    const stages = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'].map((stage) => {
      const r = rows.find((x) => x.stage === stage);
      return { stage, count: r?.count ?? 0, valueMinor: Number(r?.valueMinor ?? 0), probability: STAGE_PROBABILITY[stage] };
    });
    const forecastMinor = stages
      .filter((s) => ['new', 'qualified', 'proposal', 'negotiation'].includes(s.stage))
      .reduce((sum, s) => sum + Math.round(s.valueMinor * s.probability), 0);
    const won = stages.find((s) => s.stage === 'won')!.count;
    const lost = stages.find((s) => s.stage === 'lost')!.count;
    const wonLast90 = await this.db
      .select({ count: sql<number>`count(*)::int`, valueMinor: sql<number>`coalesce(sum(${opportunities.valueMinor}), 0)::float8` })
      .from(opportunities)
      .where(and(eq(opportunities.tenantId, tenantId), eq(opportunities.stage, 'won'), gte(opportunities.closedAt, new Date(now.getTime() - 90 * 86_400_000))));
    return {
      stages,
      forecastMinor,
      winRatePct: ratePct(won, won + lost),
      wonLast90Days: { count: wonLast90[0]?.count ?? 0, valueMinor: Number(wonLast90[0]?.valueMinor ?? 0) },
    };
  }

  /** Project counts by status, overdue projects, and milestones waiting on client approval. */
  async projectHealth(now: Date, tenantId: string) {
    const byStatus = await this.db
      .select({ status: projects.status, count: sql<number>`count(*)::int` })
      .from(projects)
      .where(eq(projects.tenantId, tenantId))
      .groupBy(projects.status);
    const overdue = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(projects)
      .where(and(eq(projects.tenantId, tenantId), ne(projects.status, 'done'), lt(projects.dueDate, now)));
    const awaiting = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(milestones)
      .where(and(eq(milestones.tenantId, tenantId), eq(milestones.status, 'awaiting_approval')));
    return { byStatus, overdue: overdue[0]?.count ?? 0, awaitingApproval: awaiting[0]?.count ?? 0 };
  }

  /** Support health over the last 30 days: volume, SLA breach rate, and CSAT over 90 days. */
  async supportHealth(now: Date, tenantId: string) {
    const since30 = new Date(now.getTime() - 30 * 86_400_000);
    const since90 = new Date(now.getTime() - 90 * 86_400_000);
    const rows = await this.db.select().from(supportTickets).where(and(eq(supportTickets.tenantId, tenantId), gte(supportTickets.createdAt, since90))).limit(10000);

    const recent = rows.filter((t) => t.createdAt >= since30);
    const breached = recent.filter((t) => wasResolutionBreached({ ...t, priority: t.priority as Priority }, now)).length;
    const resolved = recent.filter((t) => t.resolvedAt).length;
    const scores = rows.filter((t) => t.csatScore !== null).map((t) => t.csatScore as number);

    const openByStatus: Record<string, number> = { open: 0, pending: 0 };
    for (const t of rows) if (isOpenStatus(t.status)) openByStatus[t.status] += 1;

    // Tickets opened per ISO week, oldest first, for the last eight weeks.
    const thisWeek = weekStart(todayIso(now));
    const weeks = Array.from({ length: 8 }, (_, i) => addDays(thisWeek, -7 * (7 - i)));
    const perWeek = weeks.map((w) => ({
      week: w,
      opened: rows.filter((t) => {
        const created = t.createdAt.toISOString().slice(0, 10);
        return created >= w && created < addDays(w, 7);
      }).length,
    }));

    return {
      opened30Days: recent.length,
      resolved30Days: resolved,
      breached30Days: breached,
      breachRatePct: ratePct(breached, recent.length),
      csatAverage: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
      csatResponses90Days: scores.length,
      openByStatus,
      perWeek,
    };
  }

  /** Logged hours per week for the last eight weeks, and how many people logged time that week. */
  async teamHours(now: Date, tenantId: string) {
    const thisWeek = weekStart(todayIso(now));
    const first = addDays(thisWeek, -7 * 7);
    const rows = await this.db
      .select({ workDate: timeEntries.workDate, minutes: timeEntries.minutes, employeeId: timeEntries.employeeId })
      .from(timeEntries)
      .where(and(eq(timeEntries.tenantId, tenantId), gte(timeEntries.workDate, first)))
      .limit(20000);

    return Array.from({ length: 8 }, (_, i) => {
      const w = addDays(first, 7 * i);
      const inWeek = rows.filter((r) => r.workDate >= w && r.workDate < addDays(w, 7));
      return {
        week: w,
        hours: Math.round((inWeek.reduce((s, r) => s + r.minutes, 0) / 60) * 10) / 10,
        people: new Set(inWeek.map((r) => r.employeeId)).size,
      };
    });
  }

  /** Headline numbers for the executive dashboard. Each is derived from the sections above. */
  async overview(now: Date = new Date(), tenantId = 'default') {
    const [revenue, aging, funnel, pipeline, projectsHealth, support, hours] = await Promise.all([
      this.revenueByMonth(now, 12, tenantId),
      this.invoiceAging(now, tenantId),
      this.leadFunnel(tenantId),
      this.pipeline(now, tenantId),
      this.projectHealth(now, tenantId),
      this.supportHealth(now, tenantId),
      this.teamHours(now, tenantId),
    ]);

    const thisMonth = monthKeys(now, 1)[0];
    const lastMonth = monthKeys(now, 2)[0];
    const collectedThisMonth = revenue.find((r) => r.month === thisMonth)?.netMinor ?? 0;
    const collectedLastMonth = revenue.find((r) => r.month === lastMonth)?.netMinor ?? 0;
    const overdueMinor = aging.buckets.filter((b) => b.bucket !== 'not_due').reduce((s, b) => s + b.outstandingMinor, 0);

    return {
      generatedAt: now.toISOString(),
      kpis: {
        collectedThisMonthMinor: collectedThisMonth,
        collectedLastMonthMinor: collectedLastMonth,
        revenueChangePct: collectedLastMonth > 0 ? ratePct(collectedThisMonth - collectedLastMonth, collectedLastMonth) : null,
        overdueReceivablesMinor: overdueMinor,
        forecastMinor: pipeline.forecastMinor,
        winRatePct: pipeline.winRatePct,
        leadConversionPct: funnel.conversionPct,
        slaBreachRatePct: support.breachRatePct,
        csatAverage: support.csatAverage,
        overdueProjects: projectsHealth.overdue,
      },
      revenue,
      invoiceAging: aging.buckets,
      leadFunnel: funnel,
      pipeline,
      projects: projectsHealth,
      support,
      teamHours: hours,
    };
  }

  /** Flat exports for spreadsheets. Each returns headers and rows, which the CSV builder turns into text. */
  async report(name: Report, now: Date = new Date(), tenantId = 'default'): Promise<{ filename: string; csv: string }> {
    if (!(REPORTS as readonly string[]).includes(name)) throw new BadRequestException('Unknown report');
    const stamp = todayIso(now);

    if (name === 'revenue') {
      const data = await this.revenueByMonth(now, 12, tenantId);
      return {
        filename: `nova-revenue-${stamp}.csv`,
        csv: toCsv(
          ['month', 'collected_inr', 'refunded_inr', 'net_inr'],
          data.map((r) => [r.month, paiseToRupees(r.collectedMinor), paiseToRupees(r.refundedMinor), paiseToRupees(r.netMinor)]),
        ),
      };
    }

    if (name === 'invoices') {
      const data = await this.invoiceAging(now, tenantId);
      return {
        filename: `nova-open-invoices-${stamp}.csv`,
        csv: toCsv(
          ['invoice', 'due_date', 'days_overdue', 'bucket', 'outstanding_inr'],
          data.detail.map((d) => [d.number, d.dueAt ? d.dueAt.toISOString().slice(0, 10) : '', d.daysOverdue, d.bucket, paiseToRupees(d.outstandingMinor)]),
        ),
      };
    }

    if (name === 'pipeline') {
      const rows = await this.db
        .select({
          title: opportunities.title,
          stage: opportunities.stage,
          valueMinor: opportunities.valueMinor,
          owner: opportunities.owner,
          source: opportunities.source,
          company: contacts.name,
        })
        .from(opportunities)
        .innerJoin(contacts, and(eq(contacts.id, opportunities.contactId), eq(contacts.tenantId, tenantId)))
        .where(eq(opportunities.tenantId, tenantId))
        .orderBy(desc(opportunities.valueMinor), desc(opportunities.id))
        .limit(10000);
      return {
        filename: `nova-pipeline-${stamp}.csv`,
        csv: toCsv(
          ['deal', 'stage', 'value_inr', 'owner', 'source', 'contact'],
          rows.map((r) => [r.title, r.stage, paiseToRupees(r.valueMinor), r.owner ?? '', r.source ?? '', r.company]),
        ),
      };
    }

    // tickets
    const rows = await this.db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.tenantId, tenantId))
      .orderBy(desc(supportTickets.id))
      .limit(10000);
    return {
      filename: `nova-tickets-${stamp}.csv`,
      csv: toCsv(
        ['ticket', 'subject', 'status', 'priority', 'category', 'assignee', 'created', 'resolved', 'csat'],
        rows.map((t) => [
          t.number,
          t.subject,
          t.status,
          t.priority,
          t.category,
          t.assignee ?? '',
          t.createdAt.toISOString().slice(0, 10),
          t.resolvedAt ? t.resolvedAt.toISOString().slice(0, 10) : '',
          t.csatScore ?? '',
        ]),
      ),
    };
  }
}
