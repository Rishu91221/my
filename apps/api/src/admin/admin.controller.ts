import { Body, Controller, Get, HttpException, HttpStatus, Inject, Ip, Param, Put, Query, Req, UseGuards } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { AuditService } from '../common/audit.service';
import { decryptField } from '../common/crypto';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { DB, Db } from '../db/db.module';
import { contentEntries, leads } from '../db/schema';
import { DEFAULT_TENANT_ID } from '../common/tenant.rules';
import { requestTenant } from '../common/request-tenant';
import { PUBLIC_CONTENT_KEYS } from '../content/content.controller';

/** Every route here requires a valid admin session (AdminGuard). Writes also require a fresh 2FA code. */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ConfigToken) private readonly env: Env,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  @Get('content/:key')
  async getContent(@Param('key') key: string, @Req() req: Request & { tenantId?: string }) {
    const tenant = requestTenant(req);
    if (!PUBLIC_CONTENT_KEYS.has(key)) throw new HttpException('Unknown content key', HttpStatus.BAD_REQUEST);
    const [row] = await this.db.select().from(contentEntries).where(and(eq(contentEntries.key, key), eq(contentEntries.tenantId, tenant))).limit(1);
    return { content: row?.data ?? null };
  }

  /** Audit first, then write: if the audit row cannot be stored, the change does not happen. */
  @Put('content/:key')
  async saveContent(
    @Param('key') key: string,
    @Body() body: { data?: unknown; totpCode?: string },
    @Ip() ip: string,
    @Req() req: Request & { adminUser?: string },
  ) {
    const actor = req.adminUser as string;
    if (!PUBLIC_CONTENT_KEYS.has(key)) throw new HttpException('Unknown content key', HttpStatus.BAD_REQUEST);
    if (body?.data === undefined) throw new HttpException('Missing data', HttpStatus.BAD_REQUEST);

    await this.auth.requireStepUp(actor, body.totpCode);
    await this.audit.record(actor, `Updated ${key}`, ip);

    await this.db
      .insert(contentEntries)
      .values({ key, data: body.data as object, tenantId: requestTenant(req) })
      .onConflictDoUpdate({
        target: [contentEntries.tenantId, contentEntries.key],
        set: { data: sql`excluded.data`, updatedAt: sql`now()` },
      });
    return { success: true };
  }

  /** Leads are decrypted only for an authenticated admin. Rows from before encryption pass through unchanged. */
  @Get('leads')
  async listLeads() {
    const rows = await this.db.select().from(leads).orderBy(sql`id desc`).limit(500);
    const key = this.env.AES_SECRET_KEY;
    const decrypted = rows.map((lead) => {
      const read = (v: string | null) => {
        if (!v) return '';
        try {
          return decryptField(v, key);
        } catch {
          return v;
        }
      };
      return {
        ...lead,
        email: read(lead.email),
        phone: read(lead.phone),
        message: read(lead.message),
      };
    });
    return { leads: decrypted };
  }

  @Get('audit')
  async listAudit(@Query('limit') limit?: string) {
    const n = Math.min(Math.max(parseInt(limit ?? '100', 10) || 100, 1), 500);
    return { events: await this.audit.recent(n) };
  }
}
