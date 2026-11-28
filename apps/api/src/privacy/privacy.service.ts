import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { decryptField, encryptField, emailHash } from '../common/crypto';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { DB, Db } from '../db/db.module';
import {
  activities, companies, consents, contacts, followUps, leads, opportunities, privacyRequests, supportTickets, ticketNotes,
} from '../db/schema';
import {
  ERASED_NAME, ERASED_TEXT, ERASURE_PLAN, erasedEmail, erasedEmailHash, exportFilename, isAlreadyErased, RequestKind,
} from './privacy.rules';

/** Decrypts a stored value. A value that cannot be read is marked, so the export never hides a gap silently. */
const open = (value: string | null, key: string): string | null => {
  if (value === null) return null;
  try {
    return decryptField(value, key);
  } catch {
    return '[unreadable]';
  }
};

@Injectable()
export class PrivacyService {
  constructor(@Inject(DB) private readonly db: Db, @Inject(ConfigToken) private readonly env: Env, private readonly audit: AuditService) {}

  /** Always resolves the same way, so a caller cannot learn whether an address is a customer. */
  async submitPublicRequest(kind: RequestKind, email: string, ip: string | null): Promise<void> {
    const hash = emailHash(email);
    const [match] = await this.db.select({ id: contacts.id }).from(contacts).where(eq(contacts.emailHash, hash)).limit(1);
    await this.db.insert(privacyRequests).values({
      kind,
      emailHash: hash,
      emailEnc: encryptField(email, this.env.AES_SECRET_KEY),
      contactId: match?.id ?? null,
    });
    await this.audit.record('public-form', `privacy.request:${kind}:${match ? 'matched' : 'unmatched'}`, ip);
  }

  async listRequests() {
    const rows = await this.db.select().from(privacyRequests).orderBy(desc(privacyRequests.id)).limit(200);
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      status: r.status,
      email: open(r.emailEnc, this.env.AES_SECRET_KEY),
      contactId: r.contactId,
      handledBy: r.handledBy,
      handledAt: r.handledAt,
      createdAt: r.createdAt,
    }));
  }

  async findContact(email: string) {
    const [c] = await this.db.select({ id: contacts.id, name: contacts.name }).from(contacts).where(eq(contacts.emailHash, emailHash(email))).limit(1);
    return c ? { id: c.id, name: c.name } : null;
  }

  /** Everything held about one contact, decrypted, as one JSON document. Audited. */
  async exportContact(contactId: number, actor: string, ip: string | null, now: Date = new Date()) {
    const key = this.env.AES_SECRET_KEY;
    const [c] = await this.db.select().from(contacts).where(eq(contacts.id, contactId)).limit(1);
    if (!c) throw new NotFoundException('Contact not found');

    const [company] = c.companyId ? await this.db.select().from(companies).where(eq(companies.id, c.companyId)).limit(1) : [];
    const matchingLeads = await this.db.select().from(leads).where(eq(leads.emailHash, c.emailHash));
    const opps = await this.db.select().from(opportunities).where(eq(opportunities.contactId, contactId));
    const acts = await this.db.select().from(activities).where(eq(activities.contactId, contactId));
    const cons = await this.db.select().from(consents).where(eq(consents.contactId, contactId));
    const fus = await this.db.select().from(followUps).where(eq(followUps.contactId, contactId));
    const tickets = await this.db.select().from(supportTickets).where(eq(supportTickets.contactId, contactId));
    const ticketIds = tickets.map((t) => t.id);
    const notes = ticketIds.length ? await this.db.select().from(ticketNotes).where(inArray(ticketNotes.ticketId, ticketIds)) : [];

    const body = {
      exportedAt: now.toISOString(),
      subject: { contactId, name: c.name, email: open(c.email, key), phone: open(c.phone, key) },
      company: company ? { name: company.name, domain: company.domain, industry: company.industry } : null,
      enquiries: matchingLeads.map((l) => ({
        name: l.name, email: open(l.email, key), phone: open(l.phone, key), budget: l.budget, message: open(l.message, key), source: l.source, createdAt: l.createdAt,
      })),
      opportunities: opps.map((o) => ({ title: o.title, stage: o.stage, value: o.valueMinor, currency: o.currency, createdAt: o.createdAt })),
      activities: acts.map((a) => ({ kind: a.kind, body: a.body, createdAt: a.createdAt })),
      consents: cons.map((x) => ({ channel: x.channel, purpose: x.purpose, status: x.status, source: x.source, recordedAt: x.recordedAt })),
      followUps: fus.map((f) => ({ note: f.note, dueAt: f.dueAt, status: f.status })),
      supportTickets: tickets.map((t) => ({
        number: t.number, subject: t.subject, category: t.category, status: t.status, createdAt: t.createdAt,
        notes: notes.filter((n) => n.ticketId === t.id).map((n) => ({ kind: n.kind, body: n.body, createdAt: n.createdAt })),
      })),
      notExported: ['Invoices and payments are tax records and are provided on request.'],
    };

    await this.db.transaction(async (tx) => {
      await tx.insert(privacyRequests).values({ kind: 'export', status: 'completed', emailHash: c.emailHash, emailEnc: c.email, contactId, handledBy: actor, handledAt: now });
      await this.audit.record(actor, `privacy.export:contact:${contactId}`, ip, tx);
    });
    return { filename: exportFilename(contactId, now), body };
  }

  /** The erasure plan the screen shows before a confirmed erase. */
  plan() {
    return ERASURE_PLAN;
  }

  /**
   * Replaces the identifying fields for one contact and clears the matching enquiries and notes.
   * Callers must check the 2FA code first. Everything runs in one transaction with the audit row.
   */
  async eraseContact(contactId: number, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [c] = await tx.select().from(contacts).where(eq(contacts.id, contactId)).limit(1).for('update');
      if (!c) throw new NotFoundException('Contact not found');
      if (isAlreadyErased(c.name, c.emailHash)) throw new ConflictException('This contact has already been erased');

      const oldHash = c.emailHash;
      await tx
        .update(contacts)
        .set({ name: ERASED_NAME, email: encryptField(erasedEmail(contactId), this.env.AES_SECRET_KEY), emailHash: erasedEmailHash(contactId), phone: null })
        .where(eq(contacts.id, contactId));

      const leadRows = await tx
        .update(leads)
        .set({ name: 'Erased enquiry', email: null, phone: null, message: null, emailHash: null })
        .where(eq(leads.emailHash, oldHash))
        .returning({ id: leads.id });

      const actRows = await tx
        .update(activities)
        .set({ body: ERASED_TEXT })
        .where(and(eq(activities.contactId, contactId), sql`${activities.body} is not null`))
        .returning({ id: activities.id });

      const fuRows = await tx.update(followUps).set({ note: null }).where(and(eq(followUps.contactId, contactId), sql`${followUps.note} is not null`)).returning({ id: followUps.id });

      const tickets = await tx.select({ id: supportTickets.id }).from(supportTickets).where(eq(supportTickets.contactId, contactId));
      const ticketIds = tickets.map((t) => t.id);
      let noteCount = 0;
      if (ticketIds.length) {
        const noteRows = await tx.update(ticketNotes).set({ body: ERASED_TEXT }).where(inArray(ticketNotes.ticketId, ticketIds)).returning({ id: ticketNotes.id });
        noteCount = noteRows.length;
        await tx
          .update(supportTickets)
          .set({ subject: 'Erased request', csatComment: null })
          .where(inArray(supportTickets.id, ticketIds));
      }

      await tx
        .update(privacyRequests)
        .set({ status: 'completed', handledBy: actor, handledAt: new Date() })
        .where(and(eq(privacyRequests.contactId, contactId), eq(privacyRequests.status, 'open')));

      const summary = { contact: true, enquiries: leadRows.length, activities: actRows.length, followUps: fuRows.length, tickets: ticketIds.length, ticketNotes: noteCount };
      await this.audit.record(actor, `privacy.erase:contact:${contactId}:${JSON.stringify(summary)}`, ip, tx);
      return { ok: true, erased: summary };
    });
  }

  async closeRequest(id: number, status: 'completed' | 'rejected', note: string | undefined, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(privacyRequests).where(eq(privacyRequests.id, id)).limit(1).for('update');
      if (!row) throw new NotFoundException('Request not found');
      if (row.status !== 'open') throw new BadRequestException('This request is already closed');
      await tx.update(privacyRequests).set({ status, note: note ?? null, handledBy: actor, handledAt: new Date() }).where(eq(privacyRequests.id, id));
      await this.audit.record(actor, `privacy.request.${status}:${id}`, ip, tx);
      return { ok: true };
    });
  }
}
