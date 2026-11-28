import { LifecycleService } from '../lifecycle/lifecycle.service';
import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, isNull, lte, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { decryptField, emailHash, encryptField } from '../common/crypto';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { DB, Db } from '../db/db.module';
import { activities, companies, contacts, leads, opportunities } from '../db/schema';
import { STAGE_PROBABILITY } from './lead-score';

export const OPEN_STAGES = ['new', 'qualified', 'proposal', 'negotiation'] as const;
export const ALL_STAGES = [...OPEN_STAGES, 'won', 'lost'] as const;
export const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'disqualified', 'converted'] as const;
export const ACTIVITY_KINDS = ['note', 'call', 'email', 'meeting', 'task'] as const;

function openField(v: string, key: string): string {
  try {
    return decryptField(v, key);
  } catch {
    return '[unreadable]';
  }
}

/**
 * Every method takes the tenant first. Reads are filtered by it and inserts record it. A row from another
 * tenant behaves as if it does not exist, so an id from one tenant cannot be used from another.
 */
@Injectable()
export class CrmService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ConfigToken) private readonly env: Env,
    private readonly audit: AuditService,
    private readonly lifecycle: LifecycleService,
  ) {}

  /* ---------- companies and contacts ---------- */

  async createCompany(tenantId: string, actor: string, ip: string, input: { name: string; domain?: string; industry?: string }) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(companies)
        .values({ tenantId, name: input.name.trim(), domain: input.domain?.toLowerCase() ?? null, industry: input.industry ?? null })
        .returning();
      await this.audit.record(actor, `Created company ${row.id}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /** Finds contacts that share an email. Used before creating one, and by the admin to review duplicates. */
  async findDuplicates(tenantId: string, email: string) {
    return this.db
      .select({ id: contacts.id, name: contacts.name, companyId: contacts.companyId })
      .from(contacts)
      .where(and(eq(contacts.tenantId, tenantId), eq(contacts.emailHash, emailHash(email))));
  }

  async createContact(tenantId: string, actor: string, ip: string, input: { name: string; email: string; phone?: string; companyId?: number }) {
    const dup = await this.findDuplicates(tenantId, input.email);
    if (dup.length) throw new ConflictException(`A contact with this email already exists (contact ${dup[0].id})`);
    if (input.companyId) await this.assertCompany(tenantId, input.companyId);

    const key = this.env.AES_SECRET_KEY;
    const created = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(contacts)
        .values({
          tenantId,
          name: input.name.trim(),
          email: encryptField(input.email.trim(), key),
          emailHash: emailHash(input.email),
          phone: input.phone ? encryptField(input.phone.trim(), key) : null,
          companyId: input.companyId ?? null,
        })
        .returning({ id: contacts.id, name: contacts.name, companyId: contacts.companyId });
      await this.audit.record(actor, `Created contact ${row.id}`, ip, tx, undefined, tenantId);
      return row;
    });
    // The customer's journey starts at discovery the moment they are known to us (blueprint section 27).
    await this.lifecycle.start(tenantId, 'contact', created.id, actor, ip);
    return created;
  }

  async assertContact(tenantId: string, contactId: number) {
    const [row] = await this.db
      .select({ id: contacts.id })
      .from(contacts)
      .where(and(eq(contacts.id, contactId), eq(contacts.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new NotFoundException('Contact not found');
  }

  private async assertCompany(tenantId: string, companyId: number) {
    const [row] = await this.db
      .select({ id: companies.id })
      .from(companies)
      .where(and(eq(companies.id, companyId), eq(companies.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new NotFoundException('Company not found');
  }

  /* ---------- opportunities and pipeline ---------- */

  async createOpportunity(
    tenantId: string,
    actor: string,
    ip: string,
    input: { contactId: number; title: string; valueMinor?: number; companyId?: number; source?: string; owner?: string },
  ) {
    await this.assertContact(tenantId, input.contactId);
    if (input.companyId) await this.assertCompany(tenantId, input.companyId);
    const value = input.valueMinor ?? 0;
    if (!Number.isInteger(value) || value < 0) throw new BadRequestException('Value must be a whole number of paise');
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(opportunities)
        .values({
          tenantId,
          contactId: input.contactId,
          companyId: input.companyId ?? null,
          title: input.title.trim(),
          valueMinor: value,
          source: input.source ?? null,
          owner: input.owner ?? actor,
        })
        .returning();
      await this.audit.record(actor, `Created opportunity ${row.id}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /** Moves a deal to a new stage. Closed deals stay closed. A loss needs a reason. */
  async moveStage(tenantId: string, actor: string, ip: string, id: number, stage: string, lostReason?: string) {
    if (!(ALL_STAGES as readonly string[]).includes(stage)) throw new BadRequestException('Unknown stage');
    const [current] = await this.db
      .select()
      .from(opportunities)
      .where(and(eq(opportunities.id, id), eq(opportunities.tenantId, tenantId)))
      .limit(1);
    if (!current) throw new NotFoundException('Opportunity not found');
    if (current.stage === 'won' || current.stage === 'lost') {
      throw new ConflictException(`This deal is already ${current.stage}`);
    }
    if (stage === 'lost' && !(lostReason ?? '').trim()) throw new BadRequestException('A reason is needed to mark a deal lost');
    if (stage === 'qualified' && current.contactId) {
      await this.lifecycle.applyEvent(tenantId, 'contact', current.contactId, 'lead.qualified');
    }

    const closing = stage === 'won' || stage === 'lost';
    const [row] = await this.db.transaction(async (tx) => {
      await this.audit.record(actor, `Moved opportunity ${id} to ${stage}`, ip, tx, undefined, tenantId);
      return tx
        .update(opportunities)
        .set({
          stage,
          updatedAt: new Date(),
          closedAt: closing ? new Date() : null,
          lostReason: stage === 'lost' ? lostReason!.trim() : null,
        })
        .where(and(eq(opportunities.id, id), eq(opportunities.tenantId, tenantId)))
        .returning();
    });
    return row;
  }

  /** Customer profile: contact, company, deals and recent activity. Contact fields are decrypted here only, for signed-in staff. */
  async contactProfile(tenantId: string, id: number) {
    const [contact] = await this.db
      .select()
      .from(contacts)
      .where(and(eq(contacts.id, id), eq(contacts.tenantId, tenantId)))
      .limit(1);
    if (!contact) throw new NotFoundException('Contact not found');
    const key = this.env.AES_SECRET_KEY;
    const [company] = contact.companyId
      ? await this.db
          .select()
          .from(companies)
          .where(and(eq(companies.id, contact.companyId), eq(companies.tenantId, tenantId)))
          .limit(1)
      : [undefined];
    const deals = await this.db
      .select()
      .from(opportunities)
      .where(and(eq(opportunities.contactId, id), eq(opportunities.tenantId, tenantId)))
      .orderBy(desc(opportunities.updatedAt))
      .limit(100);
    const recent = await this.db
      .select()
      .from(activities)
      .where(and(eq(activities.contactId, id), eq(activities.tenantId, tenantId)))
      .orderBy(desc(activities.createdAt))
      .limit(50);
    return {
      id: contact.id,
      name: contact.name,
      email: openField(contact.email, key),
      phone: contact.phone ? openField(contact.phone, key) : null,
      createdAt: contact.createdAt,
      company: company ? { id: company.id, name: company.name, industry: company.industry, domain: company.domain } : null,
      deals: deals.map((d) => ({
        id: d.id,
        title: d.title,
        stage: d.stage,
        valueMinor: Number(d.valueMinor),
        source: d.source,
        lostReason: d.lostReason,
        updatedAt: d.updatedAt,
      })),
      activities: recent.map((a) => ({
        id: a.id,
        kind: a.kind,
        body: a.body,
        dueAt: a.dueAt,
        doneAt: a.doneAt,
        actor: a.actor,
        createdAt: a.createdAt,
      })),
    };
  }

  /** Deals for the pipeline board, newest activity first. Optional stage filter. */
  async listOpportunities(tenantId: string, filter: { stage?: string }) {
    if (filter.stage && !(ALL_STAGES as readonly string[]).includes(filter.stage)) {
      throw new BadRequestException('Unknown stage');
    }
    const conditions = [eq(opportunities.tenantId, tenantId)];
    if (filter.stage) conditions.push(eq(opportunities.stage, filter.stage));
    return this.db
      .select({
        id: opportunities.id,
        title: opportunities.title,
        stage: opportunities.stage,
        valueMinor: opportunities.valueMinor,
        owner: opportunities.owner,
        source: opportunities.source,
        contactId: opportunities.contactId,
        companyId: opportunities.companyId,
        lostReason: opportunities.lostReason,
        updatedAt: opportunities.updatedAt,
      })
      .from(opportunities)
      .where(and(...conditions))
      .orderBy(desc(opportunities.updatedAt), desc(opportunities.id))
      .limit(500);
  }

  /** Open pipeline by stage, with a weighted forecast from the stage probabilities. */
  async pipeline(tenantId: string) {
    const rows = await this.db
      .select({
        stage: opportunities.stage,
        count: sql<number>`count(*)::int`,
        valueMinor: sql<number>`coalesce(sum(${opportunities.valueMinor}), 0)::bigint`,
      })
      .from(opportunities)
      .where(eq(opportunities.tenantId, tenantId))
      .groupBy(opportunities.stage);

    const byStage = ALL_STAGES.map((stage) => {
      const row = rows.find((r) => r.stage === stage);
      return {
        stage,
        count: row?.count ?? 0,
        valueMinor: Number(row?.valueMinor ?? 0),
        probability: STAGE_PROBABILITY[stage],
      };
    });
    const forecastMinor = byStage
      .filter((s) => (OPEN_STAGES as readonly string[]).includes(s.stage))
      .reduce((sum, s) => sum + Math.round(s.valueMinor * s.probability), 0);
    return { stages: byStage, forecastMinor };
  }

  /* ---------- activities and follow-ups ---------- */

  async addActivity(
    tenantId: string,
    actor: string,
    ip: string,
    input: { opportunityId?: number; contactId?: number; kind: string; body?: string; dueAt?: string },
  ) {
    if (!(ACTIVITY_KINDS as readonly string[]).includes(input.kind)) throw new BadRequestException('Unknown activity type');
    if (!input.opportunityId && !input.contactId) throw new BadRequestException('Link the activity to a deal or a contact');
    if (input.kind === 'task' && !input.dueAt) throw new BadRequestException('A task needs a due date');
    const dueAt = input.dueAt ? new Date(input.dueAt) : null;
    if (dueAt && Number.isNaN(dueAt.getTime())) throw new BadRequestException('Due date is not valid');
    if (input.contactId) await this.assertContact(tenantId, input.contactId);
    if (input.opportunityId) await this.assertOpportunity(tenantId, input.opportunityId);

    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(activities)
        .values({
          tenantId,
          opportunityId: input.opportunityId ?? null,
          contactId: input.contactId ?? null,
          kind: input.kind,
          body: input.body ?? null,
          dueAt,
          actor,
        })
        .returning();
      await this.audit.record(actor, `Added ${input.kind} ${row.id}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  private async assertOpportunity(tenantId: string, id: number) {
    const [row] = await this.db
      .select({ id: opportunities.id })
      .from(opportunities)
      .where(and(eq(opportunities.id, id), eq(opportunities.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new NotFoundException('Opportunity not found');
  }

  async completeTask(tenantId: string, actor: string, ip: string, id: number) {
    const [task] = await this.db
      .select()
      .from(activities)
      .where(and(eq(activities.id, id), eq(activities.tenantId, tenantId)))
      .limit(1);
    if (!task || task.kind !== 'task') throw new NotFoundException('Task not found');
    if (task.doneAt) throw new ConflictException('Task is already done');
    const [row] = await this.db
      .update(activities)
      .set({ doneAt: new Date() })
      .where(and(eq(activities.id, id), eq(activities.tenantId, tenantId)))
      .returning();
    await this.audit.record(actor, `Completed task ${id}`, ip, this.db, undefined, tenantId);
    return row;
  }

  /** Open tasks that are due now or overdue, most overdue first. */
  async dueTasks(tenantId: string, now: Date = new Date()) {
    return this.db
      .select()
      .from(activities)
      .where(
        and(
          eq(activities.tenantId, tenantId),
          eq(activities.kind, 'task'),
          isNull(activities.doneAt),
          lte(activities.dueAt, now),
        ),
      )
      .orderBy(asc(activities.dueAt));
  }

  /* ---------- leads ---------- */

  async listLeads(tenantId: string, filter: { status?: string; owner?: string }) {
    const conditions = [eq(leads.tenantId, tenantId)];
    if (filter.status) conditions.push(eq(leads.status, filter.status));
    if (filter.owner) conditions.push(eq(leads.owner, filter.owner));
    return this.db
      .select({ id: leads.id, name: leads.name, status: leads.status, owner: leads.owner, score: leads.score, source: leads.source, createdAt: leads.createdAt })
      .from(leads)
      .where(and(...conditions))
      .orderBy(desc(leads.score), desc(leads.id))
      .limit(500);
  }

  async assignLead(tenantId: string, actor: string, ip: string, id: number, owner: string) {
    if (!owner.trim()) throw new BadRequestException('Owner is required');
    const [row] = await this.db.transaction(async (tx) => {
      await this.audit.record(actor, `Assigned lead ${id} to ${owner}`, ip, tx, undefined, tenantId);
      return tx
        .update(leads)
        .set({ owner: owner.trim() })
        .where(and(eq(leads.id, id), eq(leads.tenantId, tenantId)))
        .returning();
    });
    if (!row) throw new NotFoundException('Lead not found');
    return row;
  }

  async setLeadStatus(tenantId: string, actor: string, ip: string, id: number, status: string) {
    if (!(LEAD_STATUSES as readonly string[]).includes(status) || status === 'converted') {
      throw new BadRequestException('Unknown lead status');
    }
    const [current] = await this.db
      .select()
      .from(leads)
      .where(and(eq(leads.id, id), eq(leads.tenantId, tenantId)))
      .limit(1);
    if (!current) throw new NotFoundException('Lead not found');
    if (current.status === 'converted') throw new ConflictException('A converted lead cannot change status');
    await this.db.transaction(async (tx) => {
      await this.audit.record(actor, `Lead ${id} status ${status}`, ip, tx, undefined, tenantId);
      await tx
        .update(leads)
        .set({ status })
        .where(and(eq(leads.id, id), eq(leads.tenantId, tenantId)));
    });
    return { id, status };
  }

  /**
   * Turns a lead into a contact and a deal. An existing contact with the same email in the same tenant is reused,
   * so one customer never ends up with two records.
   */
  async convertLead(tenantId: string, actor: string, ip: string, id: number) {
    const [lead] = await this.db
      .select()
      .from(leads)
      .where(and(eq(leads.id, id), eq(leads.tenantId, tenantId)))
      .limit(1);
    if (!lead) throw new NotFoundException('Lead not found');
    if (lead.status === 'converted') throw new ConflictException('This lead is already converted');
    if (!lead.email) throw new BadRequestException('This lead has no email address to match a contact');

    const encryptedEmail: string = lead.email;
    const plainEmail = decryptField(encryptedEmail, this.env.AES_SECRET_KEY);
    const hash = emailHash(plainEmail);

    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: contacts.id })
        .from(contacts)
        .where(and(eq(contacts.tenantId, tenantId), eq(contacts.emailHash, hash)))
        .limit(1);
      let contactId = existing?.id;
      if (!contactId) {
        const [created] = await tx
          .insert(contacts)
          .values({ tenantId, name: lead.name, email: encryptedEmail, emailHash: hash, phone: lead.phone })
          .returning({ id: contacts.id });
        contactId = created.id;
      }
      const [opp] = await tx
        .insert(opportunities)
        .values({
          tenantId,
          contactId,
          title: `Enquiry: ${lead.name}`,
          stage: 'new',
          source: lead.source,
          owner: lead.owner ?? actor,
        })
        .returning({ id: opportunities.id });
      await tx
        .update(leads)
        .set({ status: 'converted', contactId })
        .where(and(eq(leads.id, id), eq(leads.tenantId, tenantId)));
      await this.audit.record(actor, `Converted lead ${id} to contact ${contactId}`, ip, tx, undefined, tenantId);
      return { contactId, opportunityId: opp.id, reusedContact: Boolean(existing) };
    });
  }
}
