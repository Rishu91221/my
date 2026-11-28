import { notifications } from '../db/schema';
import { LifecycleService } from '../lifecycle/lifecycle.service';
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { randomBytes } from 'crypto';
import { AuditService } from '../common/audit.service';
import { WorkflowsService } from '../workflows/workflows.service';
import { DB, Db } from '../db/db.module';
import { contacts, kbArticles, supportTickets, ticketNotes } from '../db/schema';
import { deadlinesFor, escalationFor, generateSurveyToken, Priority, slaState, SlaSubject, TicketStatus } from './sla';

/** Narrows the DB's text priority to the SLA type. Values are checked by the API schema on write. */
const asSla = <T extends { priority: string }>(t: T): T & { priority: Priority } => t as T & { priority: Priority };

export type TicketInput = {
  subject: string;
  body: string;
  contactId?: number;
  category: string;
  priority: Priority;
  assignee?: string;
};

const ticketNumber = (id: number) => `SUP-${String(id).padStart(6, '0')}`;

@Injectable()
export class SupportService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService, private readonly workflows: WorkflowsService, private readonly lifecycle: LifecycleService) {}

  /**
   * Starts workflows for a ticket event. Best effort: the ticket change is already committed, so a
   * failure here is logged and not retried. Event keys stop a repeated call from starting a workflow twice.
   */
  private async emitEvent(trigger: 'ticket.opened' | 'ticket.escalated', eventId: string, data: Record<string, unknown>) {
    try {
      await this.workflows.emit(trigger, eventId, data);
    } catch (e) {
      console.error(`workflow emit failed (${trigger}, ${eventId}):`, e);
    }
  }

  /* ---------- tickets ---------- */

  async createTicket(tenantId: string, actor: string, ip: string, input: TicketInput) {
    if (input.contactId) {
      const [c] = await this.db.select({ id: contacts.id }).from(contacts).where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, input.contactId))).limit(1);
      if (!c) throw new NotFoundException('Contact not found');
    }
    const now = new Date();
    const dl = deadlinesFor(input.priority, now);
    const ticket = await this.db.transaction(async (tx) => {
      // Insert with a placeholder number, then set SUP-<id> once the serial id is known.
      const [row] = await tx
        .insert(supportTickets)
        .values({
          tenantId,
          number: `pending-${randomBytes(8).toString('hex')}`,
          contactId: input.contactId ?? null,
          subject: input.subject.trim(),
          category: input.category,
          priority: input.priority,
          assignee: input.assignee ?? null,
          firstResponseDueAt: dl.firstResponseDueAt,
          resolutionDueAt: dl.resolutionDueAt,
          createdBy: actor,
        })
        .returning();
      const [ticket] = await tx
        .update(supportTickets)
        .set({ number: ticketNumber(row.id) })
        .where(eq(supportTickets.id, row.id))
        .returning();
      await tx.insert(ticketNotes).values({ ticketId: ticket.id, author: actor, kind: 'reply', body: input.body.trim() });
      await this.audit.record(actor, `Created ticket ${ticket.number}`, ip, tx);
      return ticket;
    });
    if (ticket.contactId) await this.lifecycle.applyEvent(tenantId, 'contact', ticket.contactId, 'ticket.opened');
    await this.emitEvent('ticket.opened', `ticket-${ticket.id}-opened`, {
      ticketId: ticket.id,
      number: ticket.number,
      priority: ticket.priority,
      category: ticket.category,
      contactId: ticket.contactId,
      assignee: ticket.assignee,
    });
    return ticket;
  }

  async listTickets(filter: { status?: string; priority?: string; assignee?: string; category?: string; q?: string }) {
    const conditions = [];
    if (filter.status) conditions.push(eq(supportTickets.status, filter.status));
    if (filter.priority) conditions.push(eq(supportTickets.priority, filter.priority));
    if (filter.assignee) conditions.push(eq(supportTickets.assignee, filter.assignee));
    if (filter.category) conditions.push(eq(supportTickets.category, filter.category));
    if (filter.q?.trim()) {
      const term = `%${filter.q.trim().replace(/[%_]/g, '\\$&')}%`;
      conditions.push(or(ilike(supportTickets.subject, term), ilike(supportTickets.number, term))!);
    }
    return this.db
      .select()
      .from(supportTickets)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(asc(supportTickets.resolutionDueAt), desc(supportTickets.id))
      .limit(200);
  }

  async getTicket(id: number) {
    const [ticket] = await this.db.select().from(supportTickets).where(eq(supportTickets.id, id)).limit(1);
    if (!ticket) throw new NotFoundException('Ticket not found');
    const [contact] = ticket.contactId
      ? await this.db.select({ id: contacts.id, name: contacts.name, companyId: contacts.companyId }).from(contacts).where(eq(contacts.id, ticket.contactId)).limit(1)
      : [null];
    const notes = await this.db.select().from(ticketNotes).where(eq(ticketNotes.ticketId, id)).orderBy(asc(ticketNotes.id));
    return { ...ticket, contact: contact ?? null, notes };
  }

  /* ---------- client-facing (portal) ---------- */

  /** Tickets raised by one client's contact. Other customers' tickets are never returned. */
  listContactTickets(contactId: number) {
    return this.db
      .select({
        id: supportTickets.id,
        number: supportTickets.number,
        subject: supportTickets.subject,
        status: supportTickets.status,
        priority: supportTickets.priority,
        createdAt: supportTickets.createdAt,
        resolvedAt: supportTickets.resolvedAt,
        csatScore: supportTickets.csatScore,
      })
      .from(supportTickets)
      .where(eq(supportTickets.contactId, contactId))
      .orderBy(desc(supportTickets.id))
      .limit(200);
  }

  /** One ticket for its owner. Internal notes are removed, so the client only sees the conversation. */
  async getContactTicket(contactId: number, id: number) {
    const [ticket] = await this.db
      .select()
      .from(supportTickets)
      .where(and(eq(supportTickets.id, id), eq(supportTickets.contactId, contactId)))
      .limit(1);
    if (!ticket) throw new NotFoundException('Ticket not found');
    const notes = await this.db
      .select({ id: ticketNotes.id, author: ticketNotes.author, kind: ticketNotes.kind, body: ticketNotes.body, createdAt: ticketNotes.createdAt })
      .from(ticketNotes)
      .where(and(eq(ticketNotes.ticketId, id), inArray(ticketNotes.kind, ['reply', 'system'])))
      .orderBy(asc(ticketNotes.id));
    return {
      id: ticket.id,
      number: ticket.number,
      subject: ticket.subject,
      category: ticket.category,
      status: ticket.status,
      priority: ticket.priority,
      createdAt: ticket.createdAt,
      resolvedAt: ticket.resolvedAt,
      csatScore: ticket.csatScore,
      notes,
    };
  }

  /** A client reply. It reopens a pending or resolved ticket, and is refused on closed ones. */
  async clientReply(contactId: number, actor: string, ip: string, id: number, body: string) {
    return this.db.transaction(async (tx) => {
      const [ticket] = await tx
        .select()
        .from(supportTickets)
        .where(and(eq(supportTickets.id, id), eq(supportTickets.contactId, contactId)))
        .for('update')
        .limit(1);
      if (!ticket) throw new NotFoundException('Ticket not found');
      if (ticket.status === 'closed') throw new ConflictException('This ticket is closed. Open a new one if you still need help.');
      const [note] = await tx
        .insert(ticketNotes)
        .values({ ticketId: id, author: actor, kind: 'reply', body: body.trim() })
        .returning({ id: ticketNotes.id, createdAt: ticketNotes.createdAt });
      await tx
        .update(supportTickets)
        .set({ status: 'open', resolvedAt: null, updatedAt: new Date() })
        .where(eq(supportTickets.id, id));
      await this.audit.record(actor, `Client replied on ${ticket.number}`, ip, tx);
      return note;
    });
  }

  /** Staff note or reply. A first staff reply stops the first-response clock; a reply puts the ticket to pending. */
  async addNote(actor: string, ip: string, id: number, input: { kind: 'internal' | 'reply'; body: string }) {
    return this.db.transaction(async (tx) => {
      const [ticket] = await tx.select().from(supportTickets).where(eq(supportTickets.id, id)).for('update').limit(1);
      if (!ticket) throw new NotFoundException('Ticket not found');
      if (ticket.status === 'closed') throw new ConflictException('Closed tickets cannot be changed. Reopen it first.');
      const [note] = await tx
        .insert(ticketNotes)
        .values({ ticketId: id, author: actor, kind: input.kind, body: input.body.trim() })
        .returning();
      if (input.kind === 'reply') {
        await tx
          .update(supportTickets)
          .set({
            firstResponseAt: ticket.firstResponseAt ?? new Date(),
            status: ticket.status === 'open' ? 'pending' : ticket.status,
            updatedAt: new Date(),
          })
          .where(eq(supportTickets.id, id));
      }
      await this.audit.record(actor, `Added ${input.kind} note to ${ticket.number}`, ip, tx);
      return note;
    });
  }

  /** Changes status. Resolving issues a single-use survey token. Reopening clears the resolution. */
  async setStatus(actor: string, ip: string, id: number, status: TicketStatus) {
    return this.db.transaction(async (tx) => {
      const [ticket] = await tx.select().from(supportTickets).where(eq(supportTickets.id, id)).for('update').limit(1);
      if (!ticket) throw new NotFoundException('Ticket not found');
      if (ticket.status === status) return ticket;
      if (status === 'closed' && ticket.status !== 'resolved') {
        throw new ConflictException('Only resolved tickets can be closed');
      }
      const patch: Partial<typeof supportTickets.$inferInsert> = { status, updatedAt: new Date() };
      if (status === 'resolved') {
        patch.resolvedAt = new Date();
        if (!ticket.surveyToken) patch.surveyToken = generateSurveyToken(randomBytes(24));
      }
      if (status === 'open' || status === 'pending') patch.resolvedAt = null;
      const [updated] = await tx.update(supportTickets).set(patch).where(eq(supportTickets.id, id)).returning();
      await tx.insert(ticketNotes).values({ ticketId: id, author: actor, kind: 'system', body: `Status changed from ${ticket.status} to ${status}` });
      await this.audit.record(actor, `Ticket ${ticket.number} status ${ticket.status} -> ${status}`, ip, tx);
      return updated;
    });
  }

  async assign(actor: string, ip: string, id: number, assignee: string | null) {
    return this.db.transaction(async (tx) => {
      const [ticket] = await tx.select().from(supportTickets).where(eq(supportTickets.id, id)).for('update').limit(1);
      if (!ticket) throw new NotFoundException('Ticket not found');
      const [updated] = await tx
        .update(supportTickets)
        .set({ assignee, updatedAt: new Date() })
        .where(eq(supportTickets.id, id))
        .returning();
      await tx.insert(ticketNotes).values({ ticketId: id, author: actor, kind: 'system', body: `Assigned to ${assignee ?? 'nobody'}` });
      await this.audit.record(actor, `Assigned ${ticket.number} to ${assignee ?? 'nobody'}`, ip, tx);
      return updated;
    });
  }

  /** Changing priority restarts the SLA clocks from ticket creation, so the new targets apply to the whole ticket. */
  async setPriority(actor: string, ip: string, id: number, priority: Priority) {
    return this.db.transaction(async (tx) => {
      const [ticket] = await tx.select().from(supportTickets).where(eq(supportTickets.id, id)).for('update').limit(1);
      if (!ticket) throw new NotFoundException('Ticket not found');
      const dl = deadlinesFor(priority, ticket.createdAt);
      const [updated] = await tx
        .update(supportTickets)
        .set({
          priority,
          resolutionDueAt: dl.resolutionDueAt,
          firstResponseDueAt: ticket.firstResponseAt ? ticket.firstResponseDueAt : dl.firstResponseDueAt,
          updatedAt: new Date(),
        })
        .where(eq(supportTickets.id, id))
        .returning();
      await tx.insert(ticketNotes).values({ ticketId: id, author: actor, kind: 'system', body: `Priority set to ${priority}` });
      await this.audit.record(actor, `Ticket ${ticket.number} priority ${ticket.priority} -> ${priority}`, ip, tx);
      return updated;
    });
  }

  /**
   * Raises every overdue open ticket one priority level and restarts its resolution clock.
   * Run from the admin screen now; a scheduled worker replaces this later (blueprint section 23).
   */
  async escalateBreaches(actor: string, ip: string, now: Date = new Date()) {
    const candidates = await this.db
      .select()
      .from(supportTickets)
      .where(and(inArray(supportTickets.status, ['open', 'pending']), sql`${supportTickets.resolutionDueAt} < ${now}`))
      .limit(500);

    const escalated: { id: number; number: string; from: Priority; to: Priority }[] = [];
    for (const ticket of candidates) {
      const next = escalationFor(asSla(ticket) as SlaSubject, now);
      if (!next) continue;
      await this.db.transaction(async (tx) => {
        await tx
          .update(supportTickets)
          .set({ priority: next.priority, resolutionDueAt: next.resolutionDueAt, escalatedAt: now, updatedAt: now })
          .where(eq(supportTickets.id, ticket.id));
        await tx.insert(ticketNotes).values({
          ticketId: ticket.id,
          author: 'system',
          kind: 'system',
          body: `Escalated from ${ticket.priority} to ${next.priority}: resolution deadline passed`,
        });
        await this.audit.record(actor, `Escalated ${ticket.number} to ${next.priority}`, ip, tx);
        await tx.insert(notifications).values({
          recipient: ticket.assignee ?? 'support-queue',
          title: `SLA escalated: ${ticket.number}`,
          body: JSON.stringify({ ticketId: ticket.id, from: ticket.priority, to: next.priority }),
        });
      });
      escalated.push({ id: ticket.id, number: ticket.number, from: asSla(ticket).priority, to: next.priority });
      await this.emitEvent('ticket.escalated', `ticket-${ticket.id}-escalated-${next.priority}`, {
        ticketId: ticket.id,
        number: ticket.number,
        from: ticket.priority,
        to: next.priority,
        assignee: ticket.assignee ?? null,
      });
    }
    return { checked: candidates.length, escalated: escalated.length, tickets: escalated };
  }

  /** Counts for the queue header, plus how many open tickets are in each SLA state. */
  async summary(now: Date = new Date()) {
    const rows = await this.db.select().from(supportTickets).limit(5000);
    const byStatus: Record<string, number> = { open: 0, pending: 0, resolved: 0, closed: 0 };
    const sla = { breached: 0, at_risk: 0, on_track: 0 };
    for (const t of rows) {
      byStatus[t.status] = (byStatus[t.status] ?? 0) + 1;
      const s = slaState(asSla(t), t.createdAt, now);
      if (s !== 'done') sla[s] += 1;
    }
    return { total: rows.length, byStatus, sla };
  }

  /* ---------- customer survey (public, token-gated) ---------- */

  async recordSurvey(token: string, score: number, comment?: string) {
    const [ticket] = await this.db.select().from(supportTickets).where(eq(supportTickets.surveyToken, token)).limit(1);
    if (!ticket) throw new NotFoundException('Survey not found');
    if (ticket.csatScore !== null) throw new ConflictException('This survey has already been answered');
    if (!Number.isInteger(score) || score < 1 || score > 5) throw new BadRequestException('Score must be 1 to 5');
    await this.db
      .update(supportTickets)
      .set({ csatScore: score, csatComment: comment?.trim() || null, updatedAt: new Date() })
      .where(eq(supportTickets.id, ticket.id));
    return { ok: true };
  }

  /* ---------- knowledge base ---------- */

  listArticles(publishedOnly: boolean) {
    return this.db
      .select({
        id: kbArticles.id,
        slug: kbArticles.slug,
        title: kbArticles.title,
        category: kbArticles.category,
        published: kbArticles.published,
        updatedAt: kbArticles.updatedAt,
        ...(publishedOnly ? {} : { body: kbArticles.body, author: kbArticles.author }),
      })
      .from(kbArticles)
      .where(publishedOnly ? eq(kbArticles.published, true) : undefined)
      .orderBy(asc(kbArticles.title))
      .limit(500);
  }

  async getArticle(slug: string, publishedOnly: boolean) {
    const [row] = await this.db.select().from(kbArticles).where(eq(kbArticles.slug, slug)).limit(1);
    if (!row || (publishedOnly && !row.published)) throw new NotFoundException('Article not found');
    return row;
  }

  async createArticle(actor: string, ip: string, input: { slug: string; title: string; category: string; body: string; published: boolean }) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(kbArticles).values({ ...input, author: actor }).returning();
      await this.audit.record(actor, `Created article ${row.slug}`, ip, tx);
      return row;
    });
  }

  async updateArticle(actor: string, ip: string, id: number, patch: Partial<{ slug: string; title: string; category: string; body: string; published: boolean }>) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(kbArticles)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(kbArticles.id, id))
        .returning();
      if (!row) throw new NotFoundException('Article not found');
      await this.audit.record(actor, `Updated article ${row.slug}`, ip, tx);
      return row;
    });
  }
}

