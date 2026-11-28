import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, lte } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { ConfigToken } from '../config.token';
import type { Env } from '../config';
import { decryptField } from '../common/crypto';
import { DB, Db } from '../db/db.module';
import { contacts, outbox, subscriptions } from '../db/schema';
import { LifecycleService } from '../lifecycle/lifecycle.service';
import { addInterval, reminderDue, validateSubscription } from '../sales/subscription.rules';

@Injectable()
export class SubscriptionsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly lifecycle: LifecycleService,
    @Inject(ConfigToken) private readonly env: Env,
  ) {}

  async list(tenantId: string) {
    return this.db.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId)).orderBy(desc(subscriptions.id));
  }

  async create(tenantId: string, input: unknown, actor: string, ip: string | null) {
    const v = validateSubscription(input);
    if (!v.ok) throw new BadRequestException(v.error);
    const [contact] = await this.db.select({ id: contacts.id }).from(contacts).where(and(eq(contacts.id, v.value.contactId), eq(contacts.tenantId, tenantId))).limit(1);
    if (!contact) throw new NotFoundException('Contact not found');
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(subscriptions).values({ tenantId, ...v.value }).returning();
      await this.audit.record(actor, `Subscription ${row.id} created for contact ${v.value.contactId}: ${v.value.planName}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /** Records a paid renewal: the period end moves on one interval and the contact moves to grow in the lifecycle. */
  async renew(tenantId: string, id: number, actor: string, ip: string | null) {
    const [sub] = await this.db.select().from(subscriptions).where(and(eq(subscriptions.id, id), eq(subscriptions.tenantId, tenantId))).limit(1);
    if (!sub) throw new NotFoundException('Subscription not found');
    if (sub.status !== 'active') throw new ConflictException('Only an active subscription can be renewed');
    const nextEnd = addInterval(sub.currentPeriodEnd, sub.interval as 'month' | 'year');
    const row = await this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(subscriptions)
        .set({ currentPeriodEnd: nextEnd })
        .where(and(eq(subscriptions.id, id), eq(subscriptions.tenantId, tenantId)))
        .returning();
      await this.audit.record(actor, `Subscription ${id} renewed to ${nextEnd}`, ip, tx, undefined, tenantId);
      return updated;
    });
    await this.lifecycle.applyEvent(tenantId, 'contact', sub.contactId, 'renewal.signed');
    return row;
  }

  async cancel(tenantId: string, id: number, actor: string, ip: string | null) {
    const [sub] = await this.db.select().from(subscriptions).where(and(eq(subscriptions.id, id), eq(subscriptions.tenantId, tenantId))).limit(1);
    if (!sub) throw new NotFoundException('Subscription not found');
    if (sub.status !== 'active') throw new ConflictException('This subscription is already cancelled');
    return this.db.transaction(async (tx) => {
      const [updated] = await tx.update(subscriptions).set({ status: 'cancelled' }).where(and(eq(subscriptions.id, id), eq(subscriptions.tenantId, tenantId))).returning();
      await this.audit.record(actor, `Subscription ${id} cancelled`, ip, tx, undefined, tenantId);
      return updated;
    });
  }

  /**
   * Sends a renewal reminder for each active subscription whose period ends within the lead window. Once per period end:
   * the send is guarded on reminder_sent_for, so two workers cannot both queue it. Runs tenant by tenant.
   */
  async processReminders(today: string = new Date().toISOString().slice(0, 10)): Promise<number> {
    const tenants = await this.db.selectDistinct({ tenantId: subscriptions.tenantId }).from(subscriptions).where(eq(subscriptions.status, 'active'));
    let queued = 0;
    for (const t of tenants) queued += await this.reminderTenant(t.tenantId, today);
    return queued;
  }

  private async reminderTenant(tenantId: string, today: string): Promise<number> {
    const subs = await this.db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.tenantId, tenantId), eq(subscriptions.status, 'active'), lte(subscriptions.currentPeriodEnd, addInterval(today, 'month'))));
    let queued = 0;
    for (const sub of subs) {
      if (!reminderDue(sub, today)) continue;
      const [contact] = await this.db.select().from(contacts).where(and(eq(contacts.id, sub.contactId), eq(contacts.tenantId, tenantId))).limit(1);
      if (!contact) continue;
      let to: string;
      try {
        to = decryptField(contact.email, this.env.AES_SECRET_KEY);
      } catch {
        continue;
      }
      const sent = await this.db.transaction(async (tx) => {
        const moved = await tx
          .update(subscriptions)
          .set({ reminderSentFor: sub.currentPeriodEnd })
          .where(and(
            eq(subscriptions.id, sub.id),
            eq(subscriptions.tenantId, tenantId),
            eq(subscriptions.status, 'active'),
            eq(subscriptions.currentPeriodEnd, sub.currentPeriodEnd),
          ))
          .returning({ id: subscriptions.id, reminderSentFor: subscriptions.reminderSentFor });
        if (moved.length === 0) return false;
        // The guarded update above is the only gate: if it matched no row, the reminder was already claimed.
        await tx.insert(outbox).values({
          tenantId,
          kind: 'send_email',
          payload: {
            params: {
              to,
              subject: `Your ${sub.planName} renewal on ${sub.currentPeriodEnd}`,
              body: `Hello,\n\nYour ${sub.planName} plan renews on ${sub.currentPeriodEnd}. Reply to this email if you have any questions about your plan.\n\nThank you.`,
              purpose: 'transactional',
            },
          },
        });
        return true;
      });
      if (sent) queued++;
    }
    return queued;
  }
}
