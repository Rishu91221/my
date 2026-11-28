import { Body, Controller, Delete, Get, HttpCode, Ip, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { requestTenant } from '../common/request-tenant';
import { parse } from '../common/validate';
import { SecurityService } from './security.service';

const SID = z.string().regex(/^[0-9a-f-]{36}$/, 'Invalid session id');
const stepUpSchema = z.object({ totpCode: z.string().min(6).max(20) });

type AdminReq = Request & { adminUser?: string; adminSessionId?: string };

@Controller('admin/security')
@UseGuards(AdminGuard)
export class SecurityController {
  constructor(private readonly security: SecurityService, private readonly auth: AuthService) {}

  @Get('sessions')
  sessions(@Req() req: AdminReq) {
    return this.security.listSessions(requestTenant(req), req.adminUser as string, req.adminSessionId as string);
  }

  @Delete('sessions/:sid')
  revoke(@Param('sid') sid: string, @Ip() ip: string, @Req() req: AdminReq) {
    const id = parse(SID, sid);
    return this.security.revokeSession(requestTenant(req), req.adminUser as string, ip, req.adminSessionId as string, id);
  }

  /** Ends every other session. Needs a fresh 2FA code, because a stolen session could otherwise lock the owner out. */
  @Post('sessions/sign-out-others')
  @HttpCode(200)
  async signOutOthers(@Body() body: unknown, @Ip() ip: string, @Req() req: AdminReq) {
    const input = parse(stepUpSchema, body);
    await this.auth.requireStepUp(req.adminUser as string, input.totpCode);
    return this.security.signOutOthers(requestTenant(req), req.adminUser as string, ip, req.adminSessionId as string);
  }

  @Get('audit')
  audit(
    @Req() req: AdminReq,
    @Query('q') q?: string,
    @Query('actor') actor?: string,
    @Query('action') action?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('before') before?: string,
    @Query('limit') limit?: string,
  ) {
    return this.security.searchAudit({
      tenantId: requestTenant(req),
      q,
      actor,
      action,
      from: from ? parse(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), from) : undefined,
      to: to ? parse(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to) : undefined,
      before: before ? Number(before) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('audit/export')
  auditExport(@Req() req: AdminReq, @Query('q') q?: string, @Query('actor') actor?: string, @Query('action') action?: string, @Query('from') from?: string, @Query('to') to?: string) {
    return this.security.auditCsv({ tenantId: requestTenant(req), q, actor, action, from, to });
  }

  /** Login, failed login and logout events. Admins see the whole tenant; the username filter narrows it. */
  @Get('login-activity')
  loginActivity(@Req() req: AdminReq, @Query('username') username?: string, @Query('limit') limit?: string) {
    return this.security.loginActivity(requestTenant(req), { username, limit });
  }
}
