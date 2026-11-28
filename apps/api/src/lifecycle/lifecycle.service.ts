import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { lifecycleRecords } from '../db/schema';
import { canTransition, forwardStageForEvent, isStage, Stage, SubjectType } from './lifecycle.rules';

interface HistoryEntry {
  from: string | null;
  to: string;
  reason: string | null;
  actor: string;
  at: string;
}

@Injectable()
export class LifecycleService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  async get(tenantId: string, subjectType: SubjectType, subjectId: number) {
    const [row] = await this.db.select().from(lifecycleRecords).where(and(eq(lifecycleRecords.tenantId, tenantId), eq(lifecycleRecords.subjectType, subjectType), eq(lifecycleRecords.subjectId, subjectId))).limit(1);
    if (!row) throw new NotFoundException('No lifecycle record for this subject');
    return row;
  }

  /** Starts the record at 'discover'. Safe to call again: an existing record is left alone. */
  async start(tenantId: string, subjectType: SubjectType, subjectId: number, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      await tx
        .insert(lifecycleRecords)
        .values({ tenantId, subjectType, subjectId, stage: 'discover', history: [] })
        .onConflictDoNothing();
      await this.audit.record(actor, `lifecycle.start:${subjectType}:${subjectId}`, ip, tx, undefined, tenantId);
      const [row] = await tx
        .select()
        .from(lifecycleRecords)
        .where(and(eq(lifecycleRecords.tenantId, tenantId), eq(lifecycleRecords.subjectType, subjectType), eq(lifecycleRecords.subjectId, subjectId)))
        .limit(1);
      if (!row) throw new NotFoundException('No lifecycle record for this subject');
      return row;
    });
  }

  /** Manual move by a person. Rules live in canTransition. Locks the row so two moves cannot interleave. */
  async advance(tenantId: string, subjectType: SubjectType, subjectId: number, to: Stage, actor: string, ip: string | null, reason?: string) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(lifecycleRecords).where(and(eq(lifecycleRecords.tenantId, tenantId), eq(lifecycleRecords.subjectType, subjectType), eq(lifecycleRecords.subjectId, subjectId))).limit(1).for('update');
      if (!row) throw new NotFoundException('No lifecycle record for this subject');
      if (!isStage(row.stage)) throw new BadRequestException('Stored stage is not recognised');
      const check = canTransition(row.stage, to, reason);
      if (!check.ok) throw new BadRequestException(check.error);
      await this.audit.record(actor, `lifecycle.advance:${subjectType}:${subjectId}:${row.stage}->${to}`, ip, tx, undefined, tenantId);
      const history = [...(row.history as HistoryEntry[]), { from: row.stage, to, reason: reason ?? null, actor, at: new Date().toISOString() }];
      const [updated] = await tx
        .update(lifecycleRecords)
        .set({ stage: to, history, updatedAt: new Date() })
        .where(eq(lifecycleRecords.id, row.id))
        .returning();
      return updated;
    });
  }

  /**
   * Called by business code when something happens (quote accepted, project created, ...).
   * Moves the subject forward only. Returns true if the stage changed.
   */
  async applyEvent(tenantId: string, subjectType: SubjectType, subjectId: number, event: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      await tx.insert(lifecycleRecords).values({ tenantId, subjectType, subjectId, stage: 'discover', history: [] }).onConflictDoNothing();
      const [row] = await tx.select().from(lifecycleRecords).where(and(eq(lifecycleRecords.tenantId, tenantId), eq(lifecycleRecords.subjectType, subjectType), eq(lifecycleRecords.subjectId, subjectId))).limit(1).for('update');
      if (!row || !isStage(row.stage)) return false;
      const target = forwardStageForEvent(row.stage, event);
      if (!target) return false;
      await this.audit.record(`system:${event}`, `lifecycle.event:${subjectType}:${subjectId}:${row.stage}->${target}`, null, tx, undefined, tenantId);
      const history = [...(row.history as HistoryEntry[]), { from: row.stage, to: target, reason: event, actor: 'system', at: new Date().toISOString() }];
      await tx.update(lifecycleRecords).set({ stage: target, history, updatedAt: new Date() }).where(eq(lifecycleRecords.id, row.id));
      return true;
    });
  }
}
