import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, lte, isNull } from 'drizzle-orm';
import { randomBytes } from 'crypto';
import { ConfigToken } from '../config.token';
import type { Env } from '../config';
import { decryptField, emailHash, encryptField } from '../common/crypto';
import { DB, Db } from '../db/db.module';
import { enquiryDrafts, outbox } from '../db/schema';
import { DRAFT_LIFETIME_MS, nextDraftAction, REMINDER_AFTER_MS, reminderEmail, DraftInput } from './enquiry-drafts.rules';

@Injectable()
export class EnquiryDraftsService {
  constructor(@Inject(DB) private readonly db: Db, @Inject(ConfigToken) private readonly env: Env) {}

  /** Saves an enquiry. A second save from the same email updates the existing draft rather than adding another. */
  async save(tenantId: string, input: DraftInput, now: Date = new Date()): Promise<{ token: string }> {
    const hash = emailHash(input.email);
    const key = this.env.AES_SECRET_KEY;
    const fields = {
      nameEnc: encryptField(input.name, key),
      emailEnc: encryptField(input.email, key),
      messageEnc: input.message ? encryptField(input.message, key) : null,
      consentAt: now,
      status: 'pending',
      reminderDueAt: new Date(now.getTime() + REMINDER_AFTER_MS),
      reminderSentAt: null,
      expiresAt: new Date(now.getTime() + DRAFT_LIFETIME_MS),
      updatedAt: now,
    };
    const [existing] = await this.db
      .select({ id: enquiryDrafts.id, token: enquiryDrafts.token })
      .from(enquiryDrafts)
      .where(and(eq(enquiryDrafts.tenantId, tenantId), eq(enquiryDrafts.emailHash, hash), eq(enquiryDrafts.status, 'pending')))
      .limit(1);
    if (existing) {
      await this.db.update(enquiryDrafts).set(fields).where(eq(enquiryDrafts.id, existing.id));
      return { token: existing.token };
    }
    const token = randomBytes(24).toString('hex');
    await this.db.insert(enquiryDrafts).values({ tenantId, token, emailHash: hash, ...fields });
    return { token };
  }

  /** Withdrawing erases what was saved. The answer is the same whether or not the token exists, so tokens cannot be probed. */
  async withdraw(tenantId: string, token: string, now: Date = new Date()): Promise<{ withdrawn: true }> {
    const [row] = await this.db
      .select({ id: enquiryDrafts.id })
      .from(enquiryDrafts)
      .where(and(eq(enquiryDrafts.tenantId, tenantId), eq(enquiryDrafts.token, token)))
      .limit(1);
    if (row) {
      await this.db
        .update(enquiryDrafts)
        .set({ status: 'withdrawn', nameEnc: null, emailEnc: null, messageEnc: null, updatedAt: now })
        .where(eq(enquiryDrafts.id, row.id));
    }
    return { withdrawn: true };
  }

  async countsByStatus(tenantId: string): Promise<Record<string, number>> {
    const rows = await this.db
      .select({ status: enquiryDrafts.status })
      .from(enquiryDrafts)
      .where(eq(enquiryDrafts.tenantId, tenantId));
    const out: Record<string, number> = {};
    for (const r of rows) out[r.status] = (out[r.status] ?? 0) + 1;
    return out;
  }

  /**
   * Run by the worker. Sends each due reminder through the outbox (so delivery retries and failures are handled there)
   * and erases drafts past their lifetime. Returns how many of each it handled.
   */
  async runDue(now: Date = new Date()): Promise<{ reminded: number; expired: number }> {
    const candidates = await this.db
      .select()
      .from(enquiryDrafts)
      .where(
        and(
          inArray(enquiryDrafts.status, ['pending', 'reminded']),
          lte(enquiryDrafts.expiresAt, now),
        ),
      )
      .limit(200);
    let expired = 0;
    for (const d of candidates) {
      if (nextDraftAction(d, now) !== 'expire') continue;
      await this.db
        .update(enquiryDrafts)
        .set({ status: 'expired', nameEnc: null, emailEnc: null, messageEnc: null, updatedAt: now })
        .where(eq(enquiryDrafts.id, d.id));
      expired += 1;
    }

    const due = await this.db
      .select()
      .from(enquiryDrafts)
      .where(
        and(
          eq(enquiryDrafts.status, 'pending'),
          isNull(enquiryDrafts.reminderSentAt),
          lte(enquiryDrafts.reminderDueAt, now),
        ),
      )
      .limit(200);
    let reminded = 0;
    const key = this.env.AES_SECRET_KEY;
    for (const d of due) {
      if (nextDraftAction(d, now) !== 'remind' || !d.emailEnc || !d.nameEnc) continue;
      const email = decryptField(d.emailEnc, key);
      const name = decryptField(d.nameEnc, key);
      // The link opens a web page that asks for one more click. Scanners that follow links never withdraw a draft.
      const withdrawUrl = `${this.env.WEB_ORIGIN}/enquiry/withdraw?token=${d.token}`;
      const mail = reminderEmail(name, this.env.WEB_ORIGIN, withdrawUrl);
      await this.db.transaction(async (tx) => {
        await tx.insert(outbox).values({ kind: 'send_email', payload: { params: { to: email, subject: mail.subject, body: mail.body } } });
        await tx
          .update(enquiryDrafts)
          .set({ status: 'reminded', reminderSentAt: now, updatedAt: now })
          .where(eq(enquiryDrafts.id, d.id));
      });
      reminded += 1;
    }
    return { reminded, expired };
  }

  /** Lets a token holder confirm they exist before withdrawing (used by the withdraw page). */
  async assertExists(tenantId: string, token: string): Promise<void> {
    const [row] = await this.db
      .select({ id: enquiryDrafts.id })
      .from(enquiryDrafts)
      .where(and(eq(enquiryDrafts.tenantId, tenantId), eq(enquiryDrafts.token, token)))
      .limit(1);
    if (!row) throw new NotFoundException('This link is no longer valid');
  }
}
