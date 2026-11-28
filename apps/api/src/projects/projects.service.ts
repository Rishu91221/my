import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, max } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { LifecycleService } from '../lifecycle/lifecycle.service';
import { WorkflowsService } from '../workflows/workflows.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { assertProjectWritable, canArchive, canUnarchive } from './archive.rules';
import { DB, Db } from '../db/db.module';
import { contacts, deliverables, milestones, notifications, projectMessages, projects, quotes } from '../db/schema';
import { clientRecipient } from '../portal/client-notifications.rules';

export const MILESTONE_ADMIN_STATUSES = ['pending', 'in_progress', 'awaiting_approval'] as const;

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly lifecycle: LifecycleService,
    private readonly workflows: WorkflowsService,
    private readonly webhooks: WebhooksService,
  ) {}

  async create(tenantId: string, actor: string, ip: string, input: { contactId: number; quoteId?: number; name: string; startDate?: string; dueDate?: string }) {
    const [contact] = await this.db.select({ id: contacts.id }).from(contacts).where(and(eq(contacts.tenantId, tenantId), eq(contacts.id, input.contactId))).limit(1);
    if (!contact) throw new NotFoundException('Contact not found');
    if (input.quoteId) {
      const [q] = await this.db.select().from(quotes).where(and(eq(quotes.tenantId, tenantId), eq(quotes.id, input.quoteId))).limit(1);
      if (!q || q.contactId !== input.contactId) throw new BadRequestException('That quote does not belong to this contact');
      if (q.status !== 'accepted') throw new ConflictException('A project can only start from an accepted quote');
    }
    const created = await this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(projects)
        .values({
          tenantId,
          contactId: input.contactId,
          quoteId: input.quoteId ?? null,
          name: input.name.trim(),
          startDate: input.startDate ? new Date(input.startDate) : null,
          dueDate: input.dueDate ? new Date(input.dueDate) : null,
          status: 'active',
        })
        .returning();
      await this.audit.record(actor, `Created project ${row.id}`, ip, tx);
      return row;
    });
    await this.lifecycle.applyEvent(tenantId, 'contact', created.contactId, 'project.created');
    await this.workflows.emit('project.created', `project-${created.id}-created`, {
      project: { id: created.id, name: created.name },
      contactId: created.contactId,
      projectId: created.id,
    });
    try {
      await this.webhooks.enqueue('project.created', String(created.id), { projectId: created.id, name: created.name, contactId: created.contactId });
    } catch (err) {
      // The project is already saved. A failed enqueue must not turn that into an error for the caller.
      console.error('webhook enqueue failed:', err instanceof Error ? err.message : err);
    }
    return created;
  }

  /** Archives or unarchives a project. The status rule is in archive.rules.ts; the row is locked while checked. */
  async setArchived(actor: string, ip: string, id: number, archive: boolean, now = new Date()) {
    return this.db.transaction(async (tx) => {
      const [project] = await tx.select().from(projects).where(eq(projects.id, id)).limit(1).for('update');
      if (!project) throw new NotFoundException('Project not found');
      const check = archive ? canArchive(project) : canUnarchive(project);
      if (!check.ok) throw new ConflictException(check.error);
      const [row] = await tx
        .update(projects)
        .set({ archivedAt: archive ? now : null })
        .where(eq(projects.id, id))
        .returning();
      await this.audit.record(actor, `${archive ? 'Archived' : 'Unarchived'} project ${id}`, ip, tx);
      return row;
    });
  }

  /** Loads a project for a write. Refuses archived projects, so the read-only lock holds on the server. */
  private async writableProject(projectId: number) {
    const [project] = await this.db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
    if (!project) throw new NotFoundException('Project not found');
    const check = assertProjectWritable(project);
    if (!check.ok) throw new ConflictException(check.error);
    return project;
  }

  async get(id: number) {
    const [project] = await this.db.select().from(projects).where(eq(projects.id, id)).limit(1);
    if (!project) throw new NotFoundException('Project not found');
    const ms = await this.db.select().from(milestones).where(eq(milestones.projectId, id)).orderBy(asc(milestones.position));
    const files = await this.db.select().from(deliverables).where(eq(deliverables.projectId, id)).orderBy(asc(deliverables.id));
    const messages = await this.db.select().from(projectMessages).where(eq(projectMessages.projectId, id)).orderBy(asc(projectMessages.id));
    return { ...project, milestones: ms, deliverables: files, messages };
  }

  async addMilestone(actor: string, ip: string, projectId: number, input: { title: string; dueDate?: string }) {
    await this.writableProject(projectId);
    const [{ position }] = await this.db.select({ position: max(milestones.position) }).from(milestones).where(eq(milestones.projectId, projectId));
    const [row] = await this.db
      .insert(milestones)
      .values({ projectId, title: input.title.trim(), position: (position ?? 0) + 1, dueDate: input.dueDate ? new Date(input.dueDate) : null })
      .returning();
    await this.audit.record(actor, `Added milestone ${row.id} to project ${projectId}`, ip);
    return row;
  }

  /** Admins can move a milestone forward, but only the client can mark it approved. */
  async setMilestoneStatus(actor: string, ip: string, id: number, status: string) {
    if (!(MILESTONE_ADMIN_STATUSES as readonly string[]).includes(status)) {
      throw new BadRequestException('Milestones become approved only when the client approves them');
    }
    const [current] = await this.db.select().from(milestones).where(eq(milestones.id, id)).limit(1);
    if (!current) throw new NotFoundException('Milestone not found');
    await this.writableProject(current.projectId);
    if (current.status === 'approved') throw new ConflictException('An approved milestone cannot change');
    const [row] = await this.db.transaction(async (tx) => {
      await this.audit.record(actor, `Milestone ${id} is ${status}`, ip, tx);
      return tx.update(milestones).set({ status }).where(eq(milestones.id, id)).returning();
    });
    return row;
  }

  /** Each upload with the same title gets the next version number. Only https links are accepted. */
  async addDeliverable(actor: string, ip: string, projectId: number, input: { title: string; fileUrl: string; milestoneId?: number }) {
    await this.writableProject(projectId);
    let url: URL;
    try {
      url = new URL(input.fileUrl);
    } catch {
      throw new BadRequestException('File link is not a valid URL');
    }
    if (url.protocol !== 'https:') throw new BadRequestException('File links must use https');
    const [{ last }] = await this.db
      .select({ last: max(deliverables.version) })
      .from(deliverables)
      .where(and(eq(deliverables.projectId, projectId), eq(deliverables.title, input.title.trim())));
    const [row] = await this.db
      .insert(deliverables)
      .values({
        projectId,
        milestoneId: input.milestoneId ?? null,
        title: input.title.trim(),
        fileUrl: url.toString(),
        version: (last ?? 0) + 1,
      })
      .returning();
    const [proj] = await this.db.select({ contactId: projects.contactId }).from(projects).where(eq(projects.id, projectId)).limit(1);
    if (proj) {
      await this.db.insert(notifications).values({
        recipient: clientRecipient(proj.contactId),
        title: `New file: ${row.title} v${row.version}`,
        body: JSON.stringify({ projectId, deliverableId: row.id }),
      });
    }
    await this.audit.record(actor, `Added deliverable ${row.id} v${row.version}`, ip);
    return row;
  }

  async addMessage(actor: string, projectId: number, body: string) {
    await this.writableProject(projectId);
    const [row] = await this.db
      .insert(projectMessages)
      .values({ projectId, authorType: 'admin', authorName: actor, body: body.trim() })
      .returning();
    return row;
  }
}
