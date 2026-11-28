import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, lte } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { decryptField } from '../common/crypto';
import { ConfigToken } from '../config.token';
import type { Env } from '../config';
import { DB, Db } from '../db/db.module';
import { consents, contacts, nurtureEnrollments, nurtureSequences, nurtureSteps, outbox } from '../db/schema';
import { firstDueAt, nextAfterSend, NURTURE_BATCH, NURTURE_LEASE_MS, validateNurtureStep, validateSequenceName } from './nurture.rules';

/**
 * Nurturing sequences. A contact enrols only with a granted email marketing consent. Due steps are queued
 * on the outbox, which checks consent again at send time, so a withdrawal between queue and send still stops it.
 */
@Injectable()
export class NurtureService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
    @Inject(ConfigToken) private readonly env: Env,
  ) {}

  async listSequences(tenantId: string) {
    const seqs = await this.db.select().from(nurtureSequences).where(eq(nurtureSequences.tenantId, tenantId)).orderBy(asc(nurtureSequences.id));
    const steps = await this.db.select().from(nurtureSteps).where(eq(nurtureSteps.tenantId, tenantId)).orderBy(asc(nurtureSteps.position));
    return seqs.map((s) => ({ ...s, steps: steps.filter((st) => st.sequenceId === s.id) }));
  }

  async createSequence(tenantId: string, input: unknown, actor: string, ip: string | null) {
    const v = validateSequenceName((input as Record<string, unknown> | null)?.name);
    if (!v.ok) throw new BadRequestException(v.error);
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(nurtureSequences).values({ tenantId, name: v.value }).returning();
      await this.audit.record(actor, `Nurture sequence ${row.id} created: ${v.value}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  async addStep(tenantId: string, sequenceId: number, input: unknown, actor: string, ip: string | null) {
    const v = validateNurtureStep(input);
    if (!v.ok) throw new BadRequestException(v.error);
    return this.db.transaction(async (tx) => {
      const [seq] = await tx.select().from(nurtureSequences).where(and(eq(nurtureSequences.id, sequenceId), eq(nurtureSequences.tenantId, tenantId))).limit(1);
      if (!seq) throw new NotFoundException('Sequence not found');
      const existing = await tx.select({ position: nurtureSteps.position }).from(nurtureSteps).where(eq(nurtureSteps.sequenceId, sequenceId));
      const position = existing.length;
      const [row] = await tx.insert(nurtureSteps).values({ tenantId, sequenceId, position, ...v.value }).returning();
      await this.audit.record(actor, `Nurture step ${position} added to sequence ${sequenceId}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  async enroll(tenantId: string, sequenceId: number, contactId: number, actor: string, ip: string | null) {
    const [seq] = await this.db.select().from(nurtureSequences).where(and(eq(nurtureSequences.id, sequenceId), eq(nurtureSequences.tenantId, tenantId))).limit(1);
    if (!seq) throw new NotFoundException('Sequence not found');
    const [contact] = await this.db.select({ id: contacts.id }).from(contacts).where(and(eq(contacts.id, contactId), eq(contacts.tenantId, tenantId))).limit(1);
    if (!contact) throw new NotFoundException('Contact not found');
    const steps = await this.db.select().from(nurtureSteps).where(eq(nurtureSteps.sequenceId, sequenceId)).orderBy(asc(nurtureSteps.position));
    if (steps.length === 0) throw new BadRequestException('Add at least one step before enrolling contacts');

    const consentRows = await this.db
      .select()
      .from(consents)
      .where(and(eq(consents.tenantId, tenantId), eq(consents.contactId, contactId), eq(consents.channel, 'email'), eq(consents.purpose, 'marketing')));
    const latest = [...consentRows].sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())[0];
    if (!latest || latest.status !== 'granted') throw new BadRequestException('This contact has not granted email marketing consent');

    const now = new Date();
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(nurtureEnrollments)
        .values({ tenantId, sequenceId, contactId, nextStep: 0, nextDueAt: firstDueAt(now, steps.map((s) => s.delayDays)), status: 'active' })
        .onConflictDoNothing()
        .returning();
      if (!row) throw new BadRequestException('This contact is already enrolled in this sequence');
      await this.audit.record(actor, `Enrolled contact ${contactId} in sequence ${sequenceId}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /**
   * Queues every due step, tenant by tenant. Each enrolment is claimed under a row lock (SKIP LOCKED) with a lease,
   * so a second worker skips it. The advance and the outbox row are written together, guarded on the step number,
   * so a step can only be queued once even if a lease lapses.
   */
  async processDue(now = new Date()): Promise<number> {
    const tenants = await this.db
      .selectDistinct({ tenantId: nurtureEnrollments.tenantId })
      .from(nurtureEnrollments)
      .where(and(eq(nurtureEnrollments.status, 'active'), lte(nurtureEnrollments.nextDueAt, now)));
    let queued = 0;
    for (const t of tenants) queued += await this.processTenant(t.tenantId, now);
    return queued;
  }

  private async processTenant(tenantId: string, now: Date): Promise<number> {
    const key = this.env.AES_SECRET_KEY;
    const claimed = await this.db.transaction(async (tx) => {
      const due = await tx
        .select()
        .from(nurtureEnrollments)
        .where(and(eq(nurtureEnrollments.tenantId, tenantId), eq(nurtureEnrollments.status, 'active'), lte(nurtureEnrollments.nextDueAt, now)))
        .orderBy(asc(nurtureEnrollments.nextDueAt))
        .limit(NURTURE_BATCH)
        .for('update', { skipLocked: true });
      if (due.length === 0) return [];
      const lease = new Date(now.getTime() + NURTURE_LEASE_MS);
      for (const e of due) {
        await tx
          .update(nurtureEnrollments)
          .set({ nextDueAt: lease })
          .where(and(eq(nurtureEnrollments.id, e.id), eq(nurtureEnrollments.tenantId, tenantId)));
      }
      return due;
    });

    let queued = 0;
    for (const e of claimed) {
      const steps = await this.db
        .select()
        .from(nurtureSteps)
        .where(and(eq(nurtureSteps.tenantId, tenantId), eq(nurtureSteps.sequenceId, e.sequenceId)))
        .orderBy(asc(nurtureSteps.position));
      const step = steps[e.nextStep];
      const [contact] = await this.db
        .select()
        .from(contacts)
        .where(and(eq(contacts.id, e.contactId), eq(contacts.tenantId, tenantId)))
        .limit(1);
      const stop = () =>
        this.db
          .update(nurtureEnrollments)
          .set({ status: 'stopped' })
          .where(and(eq(nurtureEnrollments.id, e.id), eq(nurtureEnrollments.tenantId, tenantId)));

      if (!step || !contact) {
        await stop();
        continue;
      }
      let to: string;
      try {
        to = decryptField(contact.email, key);
      } catch {
        await stop();
        continue;
      }

      const next = nextAfterSend({ sentPosition: step.position, stepDelaysDays: steps.map((st) => st.delayDays), sentAt: now });
      const advanced = await this.db.transaction(async (tx) => {
        const moved = await tx
          .update(nurtureEnrollments)
          .set({ nextStep: next.nextStep, nextDueAt: next.nextDueAt, status: next.status })
          .where(and(
            eq(nurtureEnrollments.id, e.id),
            eq(nurtureEnrollments.tenantId, tenantId),
            eq(nurtureEnrollments.nextStep, e.nextStep),
            eq(nurtureEnrollments.status, 'active'),
          ))
          .returning({ id: nurtureEnrollments.id });
        if (moved.length === 0) return false;
        await tx.insert(outbox).values({
          tenantId,
          kind: 'send_email',
          payload: { params: { to, subject: step.subject, body: step.body, purpose: 'marketing', contactId: e.contactId } },
        });
        return true;
      });
      if (advanced) queued++;
    }
    return queued;
  }
}
