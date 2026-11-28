import { Body, Controller, Get, Inject, Ip, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { AuditService } from '../common/audit.service';
import { parse } from '../common/validate';
import { DB, Db } from '../db/db.module';
import { clientUsers, contacts } from '../db/schema';
import { ClientAuthService } from './client-auth.service';
import { CLIENT_ROLES } from './client-roles.rules';

const schema = z.object({
  contactId: z.number().int().positive(),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(256),
  totpCode: z.string(),
});
const roleSchema = z.object({ role: z.enum(CLIENT_ROLES), totpCode: z.string() });

@Controller('admin/client-accounts')
@UseGuards(AdminGuard)
export class ClientAccountsController {
  constructor(
    private readonly clients: ClientAuthService,
    private readonly auth: AuthService,
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  /** Every client login with its contact and role. Staff only. */
  @Get()
  list() {
    return this.db
      .select({
        id: clientUsers.id,
        email: clientUsers.email,
        role: clientUsers.role,
        lastLoginAt: clientUsers.lastLoginAt,
        createdAt: clientUsers.createdAt,
        contactId: contacts.id,
        contactName: contacts.name,
        companyId: contacts.companyId,
      })
      .from(clientUsers)
      .innerJoin(contacts, eq(clientUsers.contactId, contacts.id))
      .orderBy(desc(clientUsers.createdAt))
      .limit(200);
  }

  @Post()
  async create(@Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(schema, body);
    await this.auth.requireStepUp(req.adminUser as string, input.totpCode);
    return this.clients.createAccount(req.adminUser as string, ip, input.contactId, input.email, input.password);
  }

  /** Changing a role takes effect on the next request, because the guard reads the role from the database each time. */
  @Post(':id/role')
  async setRole(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(roleSchema, body);
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, input.totpCode);
    const n = Number(id);
    if (!Number.isInteger(n) || n <= 0) throw new Error('Invalid id');
    return this.db.transaction(async (tx) => {
      await this.audit.record(actor, `client_account.role:${n}:${input.role}`, ip, tx);
      const [row] = await tx
        .update(clientUsers)
        .set({ role: input.role })
        .where(eq(clientUsers.id, n))
        .returning({ id: clientUsers.id, role: clientUsers.role });
      return row;
    });
  }
}
