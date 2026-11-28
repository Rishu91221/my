import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, lte } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { ConfigToken } from '../config.token';
import type { Env } from '../config';
import { consents, outbox, projectTasks } from '../db/schema';
import { canMarket, Channel, ConsentRecord, marketingBodyWithFooter } from '../marketing/marketing.rules';
import { MAX_ATTEMPTS, retryDelayMs } from '../workflows/workflow.rules';
import { EMAIL_PROVIDER, EmailProvider } from './email.provider';

const BATCH = 20;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Payload {
  runId?: number;
  params: Record<string, unknown>;
  input?: Record<string, unknown>;
}

type Outcome = { kind: 'sent' } | { kind: 'suppressed'; reason: string } | { kind: 'error'; error: string };

/**
 * Delivers queued side effects from workflows. Marketing email is checked against consent at send
 * time, not only when the workflow was written, because consent can be withdrawn in between.
 */
@Injectable()
export class OutboxService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
    @Inject(ConfigToken) private readonly env: Env,
  ) {}

  async deliverDue(now = new Date()): Promise<{ sent: number; suppressed: number; retried: number; failed: number }> {
    const claimed = await this.db.transaction(async (tx) => {
      const due = await tx
        .select()
        .from(outbox)
        .where(and(eq(outbox.status, 'queued'), lte(outbox.nextAttemptAt, now)))
        .orderBy(asc(outbox.id))
        .limit(BATCH)
        .for('update', { skipLocked: true });
      for (const r of due) {
        await tx.update(outbox).set({ status: 'sending' }).where(eq(outbox.id, r.id));
      }
      return due;
    });

    const tally = { sent: 0, suppressed: 0, retried: 0, failed: 0 };
    for (const row of claimed) {
      const outcome = await this.deliver(row.kind, row.payload as Payload);
      if (outcome.kind === 'sent') {
        await this.db.update(outbox).set({ status: 'sent', lastError: null }).where(eq(outbox.id, row.id));
        tally.sent += 1;
      } else if (outcome.kind === 'suppressed') {
        await this.db.update(outbox).set({ status: 'suppressed', lastError: outcome.reason }).where(eq(outbox.id, row.id));
        tally.suppressed += 1;
      } else {
        const attempts = row.attempts + 1;
        if (attempts >= MAX_ATTEMPTS) {
          await this.db.update(outbox).set({ status: 'failed', attempts, lastError: outcome.error }).where(eq(outbox.id, row.id));
          tally.failed += 1;
        } else {
          await this.db
            .update(outbox)
            .set({ status: 'queued', attempts, nextAttemptAt: new Date(now.getTime() + retryDelayMs(attempts)), lastError: outcome.error })
            .where(eq(outbox.id, row.id));
          tally.retried += 1;
        }
      }
    }
    return tally;
  }

  private async deliver(kind: string, payload: Payload): Promise<Outcome> {
    try {
      if (kind === 'create_task') return await this.createTask(payload);
      if (kind === 'send_email') return await this.sendEmail(payload);
      return { kind: 'error', error: `Unsupported outbox kind: ${kind}` };
    } catch (e) {
      return { kind: 'error', error: e instanceof Error ? e.message : 'delivery failed' };
    }
  }

  private async createTask(p: Payload): Promise<Outcome> {
    const projectId = p.params.projectId ?? p.input?.projectId;
    if (typeof projectId !== 'number' || !Number.isInteger(projectId)) return { kind: 'error', error: 'create_task needs a projectId' };
    const title = typeof p.params.title === 'string' && p.params.title.trim() ? p.params.title.trim().slice(0, 200) : 'Follow up';
    const assignee = typeof p.params.assignee === 'string' ? p.params.assignee.slice(0, 80) : null;
    await this.db.insert(projectTasks).values({ projectId, title, assignee });
    return { kind: 'sent' };
  }

  private async sendEmail(p: Payload): Promise<Outcome> {
    const to = p.params.to;
    if (typeof to !== 'string' || !EMAIL.test(to)) return { kind: 'suppressed', reason: 'invalid recipient' };
    const subject = typeof p.params.subject === 'string' ? p.params.subject.slice(0, 200) : '';
    const body = typeof p.params.body === 'string' ? p.params.body : '';
    if (!subject || !body) return { kind: 'suppressed', reason: 'subject and body are required' };

    let finalBody = body;
    if (p.params.purpose === 'marketing') {
      const contactId = p.params.contactId;
      if (typeof contactId !== 'number') return { kind: 'suppressed', reason: 'marketing email needs a contactId' };
      const rows = await this.db
        .select()
        .from(consents)
        .where(and(eq(consents.contactId, contactId), eq(consents.channel, 'email'), eq(consents.purpose, 'marketing')));
      const records = rows.map((r): ConsentRecord => ({
        channel: r.channel as Channel,
        purpose: 'marketing',
        status: r.status as 'granted' | 'withdrawn',
        recordedAt: r.recordedAt,
      }));
      const check = canMarket(records, 'email');
      if (!check.ok) return { kind: 'suppressed', reason: check.reason ?? 'no marketing consent' };

      // Config problems are errors, not suppressions: the row retries once the setting is fixed.
      const footer = marketingBodyWithFooter(body, this.env.API_PUBLIC_URL, this.env.AES_SECRET_KEY, contactId);
      if (!footer.ok) return { kind: 'error', error: footer.reason };
      finalBody = footer.body;
    }

    await this.email.send(to, subject, finalBody);
    return { kind: 'sent' };
  }
}
