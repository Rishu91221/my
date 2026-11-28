import { BadRequestException, ConflictException, HttpException, HttpStatus, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { and, asc, eq, ne } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { RateLimitService } from '../common/rate-limit.service';
import { DB, Db } from '../db/db.module';
import { clientSessions, clientUsers, projects, projectTasks } from '../db/schema';
import { hashPassword, verifyPassword } from '../auth/password';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { SupportService } from '../support/support.service';
import { ClientIdentity } from './client-auth.service';

const MIN_PASSWORD = 12;
const MAX_PASSWORD = 256;

/** Portal features beyond quotes, invoices and approvals: tickets, task visibility and account settings. */
@Injectable()
export class ClientExtrasService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ConfigToken) private readonly env: Env,
    private readonly audit: AuditService,
    private readonly rate: RateLimitService,
    private readonly support: SupportService,
  ) {}

  listTickets(client: ClientIdentity) {
    return this.support.listContactTickets(client.contactId);
  }

  async openTicket(client: ClientIdentity, ip: string, input: { subject: string; body: string; category: string }) {
    const ticket = await this.support.createTicket(client.tenantId, `client:${client.email}`, ip, {
      subject: input.subject,
      body: input.body,
      contactId: client.contactId,
      category: input.category,
      priority: 'normal',
    });
    return { id: ticket.id, number: ticket.number };
  }

  getTicket(client: ClientIdentity, id: number) {
    return this.support.getContactTicket(client.contactId, id);
  }

  async replyToTicket(client: ClientIdentity, ip: string, id: number, body: string) {
    return this.support.clientReply(client.contactId, `client:${client.email}`, ip, id, body);
  }

  /** Task names and due dates only. Assignees and internal priority stay with the team. */
  async projectTasks(client: ClientIdentity, projectId: number) {
    const [p] = await this.db
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.contactId, client.contactId)))
      .limit(1);
    if (!p) throw new NotFoundException('Project not found');
    return this.db
      .select({ id: projectTasks.id, title: projectTasks.title, status: projectTasks.status, dueDate: projectTasks.dueDate, milestoneId: projectTasks.milestoneId })
      .from(projectTasks)
      .where(eq(projectTasks.projectId, projectId))
      .orderBy(asc(projectTasks.position), asc(projectTasks.id));
  }

  /**
   * Changes the portal password. Needs the current one. Every other portal session is ended,
   * so a stolen session cannot survive a password change.
   */
  async changePassword(client: ClientIdentity, currentSid: string, ip: string, current: string, next: string) {
    if (!(await this.rate.hit(`client-pw:${client.id}`, 5, 15 * 60_000))) {
      throw new HttpException('Too many attempts. Try again in 15 minutes.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (next.length < MIN_PASSWORD) throw new BadRequestException(`Password must be at least ${MIN_PASSWORD} characters`);
    if (next.length > MAX_PASSWORD) throw new BadRequestException('Password is too long');
    if (next === current) throw new BadRequestException('Choose a password you have not used here before');

    const [user] = await this.db.select().from(clientUsers).where(eq(clientUsers.id, client.id)).limit(1);
    if (!user) throw new UnauthorizedException('Please sign in again');
    if (!(await verifyPassword(current, user.passwordHash))) {
      throw new ConflictException('Your current password is not correct');
    }
    const passwordHash = await hashPassword(next);
    await this.db.transaction(async (tx) => {
      await tx.update(clientUsers).set({ passwordHash }).where(eq(clientUsers.id, client.id));
      await tx.delete(clientSessions).where(and(eq(clientSessions.clientUserId, client.id), ne(clientSessions.id, currentSid)));
      await this.audit.record(`client:${client.email}`, 'Client changed password; other sessions ended', ip, tx);
    });
    await this.rate.reset(`client-pw:${client.id}`);
    return { ok: true };
  }
}
