import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { expenses, projectBudgets, projects } from '../db/schema';
import { BudgetLine, summarizeBudget } from './budgets.rules';

@Injectable()
export class BudgetsService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  /** Budget lines against expenses tagged to the project, by category. */
  async get(projectId: number) {
    await this.assertProject(projectId);
    const lines = await this.db.select().from(projectBudgets).where(eq(projectBudgets.projectId, projectId));
    const spent = await this.db
      .select({ category: expenses.category, total: sql<number>`coalesce(sum(${expenses.amountMinor}), 0)::float8` })
      .from(expenses)
      .where(eq(expenses.projectId, projectId))
      .groupBy(expenses.category);
    const spentByCategory = Object.fromEntries(spent.map((s) => [s.category, Number(s.total)]));
    return {
      projectId,
      updatedAt: lines.reduce<Date | null>((latest, l) => (!latest || l.updatedAt > latest ? l.updatedAt : latest), null),
      ...summarizeBudget(lines.map((l) => ({ category: l.category, amountMinor: l.amountMinor })), spentByCategory),
    };
  }

  /** Replaces every line for the project in one transaction. Fails closed if the audit row cannot be written. */
  async replace(actor: string, ip: string, projectId: number, lines: BudgetLine[]) {
    await this.assertProject(projectId);
    await this.db.transaction(async (tx) => {
      await tx.delete(projectBudgets).where(eq(projectBudgets.projectId, projectId));
      if (lines.length > 0) {
        await tx.insert(projectBudgets).values(
          lines.map((l) => ({ projectId, category: l.category, amountMinor: l.amountMinor, updatedBy: actor })),
        );
      }
      await this.audit.record(actor, `budget.set:${projectId}`, ip, tx);
    });
    return this.get(projectId);
  }

  private async assertProject(id: number) {
    const [p] = await this.db.select({ id: projects.id }).from(projects).where(eq(projects.id, id)).limit(1);
    if (!p) throw new NotFoundException('Project not found');
  }
}
