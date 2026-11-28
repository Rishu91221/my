import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { deliverables, expenses, milestones, projectBudgets, projectTasks, projects, timeEntries } from '../db/schema';
import { buildCompletionReport, completionReportCsv } from './completion.rules';

@Injectable()
export class CompletionService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Builds the completion report for one project from its existing rows. Read only, nothing is stored. */
  async report(tenantId: string, projectId: number, now: Date = new Date()) {
    const [project] = await this.db.select().from(projects).where(and(eq(projects.tenantId, tenantId), eq(projects.id, projectId))).limit(1);
    if (!project) throw new NotFoundException('Project not found');

    const ms = await this.db.select().from(milestones).where(and(eq(milestones.tenantId, tenantId), eq(milestones.projectId, projectId))).orderBy(asc(milestones.position));
    const files = await this.db.select().from(deliverables).where(and(eq(deliverables.tenantId, tenantId), eq(deliverables.projectId, projectId))).orderBy(asc(deliverables.id));
    const tasks = await this.db.select().from(projectTasks).where(and(eq(projectTasks.tenantId, tenantId), eq(projectTasks.projectId, projectId)));

    const [time] = await this.db
      .select({ minutes: sql<number>`coalesce(sum(${timeEntries.minutes}), 0)::float8` })
      .from(timeEntries)
      .where(and(eq(timeEntries.tenantId, tenantId), eq(timeEntries.projectId, projectId)));

    const budgetLines = await this.db.select().from(projectBudgets).where(and(eq(projectBudgets.tenantId, tenantId), eq(projectBudgets.projectId, projectId)));
    const spent = await this.db
      .select({ category: expenses.category, total: sql<number>`coalesce(sum(${expenses.amountMinor}), 0)::float8` })
      .from(expenses)
      .where(and(eq(expenses.tenantId, tenantId), eq(expenses.projectId, projectId)))
      .groupBy(expenses.category);

    return buildCompletionReport({
      project,
      milestones: ms,
      deliverables: files,
      tasks,
      timeMinutes: Number(time?.minutes ?? 0),
      budgetLines: budgetLines.map((l) => ({ category: l.category, amountMinor: l.amountMinor })),
      spentByCategory: Object.fromEntries(spent.map((s) => [s.category, Number(s.total)])),
      now,
    });
  }

  /** Same report as CSV, returned with a filename the admin page can download. */
  async csv(tenantId: string, projectId: number, now: Date = new Date()) {
    const r = await this.report(tenantId, projectId, now);
    const safeName = r.project.name.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'project';
    return { filename: `completion-report-${safeName}-${r.generatedOn}.csv`, csv: completionReportCsv(r) };
  }
}
