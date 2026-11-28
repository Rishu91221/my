import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { asc, desc, eq } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { changeRequests, projectRisks, projects, projectTasks } from '../db/schema';
import { canApplyChange, canDecideChange, completion, riskLevel, riskScore, RISK_STATUSES } from './governance.rules';

@Injectable()
export class GovernanceService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  private async assertProject(id: number) {
    const [p] = await this.db.select({ id: projects.id }).from(projects).where(eq(projects.id, id)).limit(1);
    if (!p) throw new NotFoundException('Project not found');
  }

  async addRisk(projectId: number, input: { title: string; likelihood: number; impact: number; owner?: string; mitigation?: string }, actor: string, ip: string | null) {
    await this.assertProject(projectId);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(projectRisks)
        .values({ projectId, ...input, owner: input.owner ?? null, mitigation: input.mitigation ?? null })
        .returning();
      await this.audit.record(actor, `risk.add:${projectId}:${row.id}`, ip, tx);
      return { ...row, score: riskScore(row.likelihood, row.impact), level: riskLevel(riskScore(row.likelihood, row.impact)) };
    });
  }

  async listRisks(projectId: number) {
    const rows = await this.db.select().from(projectRisks).where(eq(projectRisks.projectId, projectId)).orderBy(desc(projectRisks.id));
    return rows.map((r) => ({ ...r, score: riskScore(r.likelihood, r.impact), level: riskLevel(riskScore(r.likelihood, r.impact)) }));
  }

  async setRiskStatus(id: number, status: string, actor: string, ip: string | null) {
    if (!(RISK_STATUSES as readonly string[]).includes(status)) throw new BadRequestException('Unknown risk status');
    return this.db.transaction(async (tx) => {
      const [row] = await tx.update(projectRisks).set({ status, updatedAt: new Date() }).where(eq(projectRisks.id, id)).returning();
      if (!row) throw new NotFoundException('Risk not found');
      await this.audit.record(actor, `risk.status:${id}:${status}`, ip, tx);
      return row;
    });
  }

  async requestChange(projectId: number, input: { title: string; description?: string; budgetImpactMinor: number; scopeImpact?: string }, actor: string, ip: string | null) {
    await this.assertProject(projectId);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(changeRequests)
        .values({
          projectId,
          title: input.title,
          description: input.description ?? null,
          budgetImpactMinor: input.budgetImpactMinor,
          scopeImpact: input.scopeImpact ?? null,
          requestedBy: actor,
        })
        .returning();
      await this.audit.record(actor, `change.request:${projectId}:${row.id}`, ip, tx);
      return row;
    });
  }

  listChanges(projectId: number) {
    return this.db.select().from(changeRequests).where(eq(changeRequests.projectId, projectId)).orderBy(asc(changeRequests.id));
  }

  /** Four-eyes: the person who requested the change cannot approve or reject it. */
  async decideChange(id: number, approve: boolean, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(changeRequests).where(eq(changeRequests.id, id)).limit(1).for('update');
      if (!row) throw new NotFoundException('Change request not found');
      const check = canDecideChange(row.status, row.requestedBy, actor);
      if (!check.ok) throw new ConflictException(check.error);
      const status = approve ? 'approved' : 'rejected';
      await this.audit.record(actor, `change.${status}:${id}`, ip, tx);
      const [updated] = await tx
        .update(changeRequests)
        .set({ status, decidedBy: actor, decidedAt: new Date() })
        .where(eq(changeRequests.id, id))
        .returning();
      return updated;
    });
  }

  async applyChange(id: number, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(changeRequests).where(eq(changeRequests.id, id)).limit(1).for('update');
      if (!row) throw new NotFoundException('Change request not found');
      const check = canApplyChange(row.status);
      if (!check.ok) throw new ConflictException(check.error);
      await this.audit.record(actor, `change.applied:${id}`, ip, tx);
      const [updated] = await tx.update(changeRequests).set({ status: 'applied' }).where(eq(changeRequests.id, id)).returning();
      return updated;
    });
  }

  async report(projectId: number) {
    await this.assertProject(projectId);
    const tasks = await this.db.select({ status: projectTasks.status }).from(projectTasks).where(eq(projectTasks.projectId, projectId));
    const risks = await this.db.select().from(projectRisks).where(eq(projectRisks.projectId, projectId));
    const changes = await this.listChanges(projectId);
    const summary = completion({
      tasksTotal: tasks.length,
      tasksDone: tasks.filter((t) => t.status === 'done').length,
      risks: risks.map((r) => ({ status: r.status, level: riskLevel(riskScore(r.likelihood, r.impact)) })),
      changes: changes.map((c) => ({ status: c.status, budgetImpactMinor: c.budgetImpactMinor })),
    });
    return { projectId, generatedAt: new Date().toISOString(), ...summary };
  }
}
