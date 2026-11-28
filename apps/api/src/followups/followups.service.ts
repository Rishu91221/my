import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { asc, eq, isNull, and, lte } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { followUps, notifications } from '../db/schema';
import { canComplete, canSnooze, remindersToSend, REMINDER_LEAD_MS, validNewDue } from './followups.rules';

@Injectable()
export class FollowUpsService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  async create(input: { contactId: number; opportunityId?: number; owner: string; dueAt: Date; note?: string }, actor: string, ip: string | null) {
    const check = validNewDue(input.dueAt, new Date());
    if (!check.ok) throw new BadRequestException(check.error);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(followUps)
        .values({ ...input, opportunityId: input.opportunityId ?? null, note: input.note ?? null, createdBy: actor })
        .returning();
      await this.audit.record(actor, `follow_up.create:${row.id}`, ip, tx);
      return row;
    });
  }

  list(owner?: string) {
    const cond = owner
      ? and(eq(followUps.status, 'open'), eq(followUps.owner, owner))
      : eq(followUps.status, 'open');
    return this.db.select().from(followUps).where(cond).orderBy(asc(followUps.dueAt)).limit(200);
  }

  async complete(id: number, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(followUps).where(eq(followUps.id, id)).limit(1).for('update');
      if (!row) throw new NotFoundException('Follow-up not found');
      const check = canComplete({ ...row, dueAt: row.dueAt });
      if (!check.ok) throw new ConflictException(check.error);
      await this.audit.record(actor, `follow_up.done:${id}`, ip, tx);
      const [updated] = await tx.update(followUps).set({ status: 'done' }).where(eq(followUps.id, id)).returning();
      return updated;
    });
  }

  /** Moving a follow-up re-arms its reminder, so the owner is told again when the new time comes. */
  async snooze(id: number, dueAt: Date, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(followUps).where(eq(followUps.id, id)).limit(1).for('update');
      if (!row) throw new NotFoundException('Follow-up not found');
      const check = canSnooze({ ...row, dueAt: row.dueAt }, dueAt, new Date());
      if (!check.ok) throw new ConflictException(check.error);
      await this.audit.record(actor, `follow_up.snooze:${id}`, ip, tx);
      const [updated] = await tx
        .update(followUps)
        .set({ dueAt, reminderSentAt: null })
        .where(eq(followUps.id, id))
        .returning();
      return updated;
    });
  }

  /** Notifies owners of follow-ups that are due within the lead time. Each reminder is sent once. Run by the worker. */
  async runReminders(now = new Date()): Promise<number> {
    const horizon = new Date(now.getTime() + REMINDER_LEAD_MS);
    const candidates = await this.db
      .select()
      .from(followUps)
      .where(and(eq(followUps.status, 'open'), isNull(followUps.reminderSentAt), lte(followUps.dueAt, horizon)))
      .limit(200);
    const due = remindersToSend(candidates, now);
    for (const f of due) {
      await this.db.transaction(async (tx) => {
        const [claimed] = await tx
          .update(followUps)
          .set({ reminderSentAt: now })
          .where(and(eq(followUps.id, f.id), isNull(followUps.reminderSentAt)))
          .returning({ id: followUps.id });
        if (!claimed) return;
        await tx.insert(notifications).values({
          recipient: f.owner,
          title: 'Follow-up due',
          body: JSON.stringify({ followUpId: f.id, contactId: candidates.find((c) => c.id === f.id)?.contactId }),
        });
      });
    }
    return due.length;
  }
}
