import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { LifecycleService } from '../lifecycle/lifecycle.service';
import { projects as projectRows } from '../db/schema';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { deliverables, invoices, milestones, projectMessages, projects, quotes } from '../db/schema';
import { ProjectsService } from '../projects/projects.service';
import { SalesService } from '../sales/sales.service';
import type { ClientIdentity } from './client-auth.service';
import { lockWritableProject } from '../projects/project-lock';

/**
 * Every method takes the signed-in client and checks ownership before returning or changing
 * anything. A record that belongs to someone else returns 404, not 403, so ids cannot be probed.
 */
@Injectable()
export class PortalService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly sales: SalesService,
    private readonly projectsSvc: ProjectsService,
    private readonly lifecycle: LifecycleService,
  ) {}

  private who(client: ClientIdentity) {
    return `client:${client.email}`;
  }

  async quotes(client: ClientIdentity) {
    // Drafts and internal approvals are never shown to the client.
    const rows = await this.db
      .select({ id: quotes.id })
      .from(quotes)
      .where(and(eq(quotes.contactId, client.contactId), inArray(quotes.status, ['sent', 'accepted', 'rejected'])))
      .orderBy(desc(quotes.id));
    return Promise.all(rows.map((r) => this.sales.getQuote(r.id)));
  }

  private async ownedQuote(client: ClientIdentity, id: number) {
    const quote = await this.sales.getQuote(id).catch(() => null);
    if (!quote || quote.contactId !== client.contactId || quote.status === 'draft' || quote.status === 'pending_approval') {
      throw new NotFoundException('Quote not found');
    }
    return quote;
  }

  async acceptQuote(client: ClientIdentity, ip: string, id: number) {
    await this.ownedQuote(client, id);
    return this.sales.signQuote(client.tenantId, this.who(client), ip, id, { name: client.email, accepted: true });
  }

  async rejectQuote(client: ClientIdentity, ip: string, id: number, reason: string) {
    await this.ownedQuote(client, id);
    return this.sales.decide(this.who(client), ip, id, 'rejected', reason.trim() || 'Rejected in the client portal');
  }

  async invoices(client: ClientIdentity) {
    const rows = await this.db.select({ id: invoices.id }).from(invoices).where(eq(invoices.contactId, client.contactId)).orderBy(desc(invoices.id));
    return Promise.all(rows.map((r) => this.sales.getInvoice(r.id)));
  }

  async projects(client: ClientIdentity) {
    return this.db.select().from(projects).where(eq(projects.contactId, client.contactId)).orderBy(desc(projects.id));
  }

  private async ownedProject(client: ClientIdentity, id: number) {
    const [p] = await this.db.select().from(projects).where(and(eq(projects.id, id), eq(projects.contactId, client.contactId))).limit(1);
    if (!p) throw new NotFoundException('Project not found');
    return p;
  }

  async project(client: ClientIdentity, id: number) {
    await this.ownedProject(client, id);
    return this.projectsSvc.get(id);
  }

  async postMessage(client: ClientIdentity, projectId: number, body: string) {
    await this.ownedProject(client, projectId);
    await lockWritableProject(this.db, projectId);
    const text = body.trim();
    if (!text) throw new BadRequestException('Message is empty');
    const [row] = await this.db
      .insert(projectMessages)
      .values({ projectId, authorType: 'client', authorName: client.email, body: text })
      .returning();
    return row;
  }

  /** Approving a milestone is the client's sign-off. Admins cannot do it for them. */
  async approveMilestone(client: ClientIdentity, ip: string, milestoneId: number) {
    const [m] = await this.db.select().from(milestones).where(eq(milestones.id, milestoneId)).limit(1);
    if (!m) throw new NotFoundException('Milestone not found');
    await this.ownedProject(client, m.projectId);
    await lockWritableProject(this.db, m.projectId);
    if (m.status !== 'awaiting_approval') throw new ConflictException('This milestone is not waiting for approval');
    await this.db.transaction(async (tx) => {
      await this.audit.record(this.who(client), `Approved milestone ${milestoneId}`, ip, tx);
      await tx
        .update(milestones)
        .set({ status: 'approved', approvedAt: new Date(), approvedBy: client.email })
        .where(eq(milestones.id, milestoneId));
    });
    // Client sign-off moves the project's contact on in the lifecycle.
    const [proj] = await this.db.select({ contactId: projectRows.contactId }).from(projectRows).where(eq(projectRows.id, m.projectId)).limit(1);
    if (proj) await this.lifecycle.applyEvent(client.tenantId, 'contact', proj.contactId, 'milestone.approved');
    const [row] = await this.db.select().from(milestones).where(eq(milestones.id, milestoneId)).limit(1);
    return row;
  }

  async decideDeliverable(client: ClientIdentity, ip: string, id: number, decision: 'approve' | 'request_changes', feedback?: string) {
    const [d] = await this.db.select().from(deliverables).where(eq(deliverables.id, id)).limit(1);
    if (!d) throw new NotFoundException('Deliverable not found');
    await this.ownedProject(client, d.projectId);
    await lockWritableProject(this.db, d.projectId);
    if (decision === 'request_changes' && !(feedback ?? '').trim()) {
      throw new BadRequestException('Tell the team what to change');
    }
    const status = decision === 'approve' ? 'approved' : 'changes_requested';
    await this.db.transaction(async (tx) => {
      await this.audit.record(this.who(client), `Deliverable ${id} ${status}`, ip, tx);
      await tx
        .update(deliverables)
        .set({ status, feedback: decision === 'request_changes' ? feedback!.trim() : null, decidedAt: new Date() })
        .where(eq(deliverables.id, id));
    });
    const [row] = await this.db.select().from(deliverables).where(eq(deliverables.id, id)).limit(1);
    return row;
  }
}
