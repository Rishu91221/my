import { BadRequestException, Body, Controller, Get, Ip, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { PUBLIC_CONTENT_KEYS } from '../content/content.controller';
import { requestTenant } from '../common/request-tenant';
import { CmsService } from './cms.service';

const draftSchema = z.object({ data: z.unknown() });
const scheduleSchema = z.object({ at: z.string(), totpCode: z.string() });
const stepUpSchema = z.object({ totpCode: z.string() });

function idOf(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
  return n;
}

type AdminReq = Request & { adminUser?: string };

@Controller('admin/cms')
@UseGuards(AdminGuard)
export class CmsController {
  constructor(private readonly cms: CmsService, private readonly auth: AuthService) {}

  /** The keys an editor can publish. Drives the CMS screen's key picker. */
  @Get('keys')
  keys() {
    return [...PUBLIC_CONTENT_KEYS];
  }

  @Get(':key/revisions')
  list(@Param('key') key: string, @Req() req: AdminReq) {
    return this.cms.listRevisions(requestTenant(req), key);
  }

  /** Drafts need no second code. Nothing is public until it is published. */
  @Post(':key/drafts')
  saveDraft(@Param('key') key: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const parsed = draftSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Missing data');
    return this.cms.saveDraft(requestTenant(req), key, parsed.data.data, req.adminUser as string, ip);
  }

  @Post('revisions/:id/schedule')
  async schedule(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const parsed = scheduleSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Time and 2FA code are required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.cms.schedule(requestTenant(req), idOf(id), new Date(parsed.data.at), actor, ip);
  }

  @Post('revisions/:id/publish')
  async publish(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const parsed = stepUpSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('2FA code is required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.cms.publish(requestTenant(req), idOf(id), actor, ip);
  }

  @Post('revisions/:id/copy-to-draft')
  copyToDraft(@Param('id') id: string, @Req() req: AdminReq, @Ip() ip: string) {
    return this.cms.copyToDraft(requestTenant(req), idOf(id), req.adminUser as string, ip);
  }
}
