import { BadRequestException, Body, Controller, Get, Ip, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { requestTenant } from '../common/request-tenant';
import { parse } from '../common/validate';
import { CmsDocumentsService } from './cms-documents.service';

const createSchema = z.object({
  kind: z.enum(['page', 'site']),
  slug: z.string().max(80).optional(),
  title: z.string().trim().min(1).max(160),
});
const draftSchema = z.object({ locale: z.string().min(2).max(10), document: z.unknown() });
const scheduleSchema = z.object({ at: z.string(), totpCode: z.string().min(6).max(10) });
const stepUpSchema = z.object({ totpCode: z.string().min(6).max(10) });
const archiveSchema = z.object({ archived: z.boolean(), totpCode: z.string().min(6).max(10) });

function idOf(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
  return n;
}

type AdminReq = Request & { adminUser?: string };

/** Editing pages and site settings. Only the owner signs in here, so every change is the owner's. Publishing, scheduling and archiving need a 2FA code. */
@Controller('admin/cms-documents')
@UseGuards(AdminGuard)
export class CmsDocumentsController {
  constructor(private readonly docs: CmsDocumentsService, private readonly auth: AuthService) {}

  @Get()
  list(@Req() req: AdminReq) {
    return this.docs.listDocuments(requestTenant(req));
  }

  @Post()
  create(@Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.docs.createDocument(requestTenant(req), req.adminUser as string, ip, parse(createSchema, body));
  }

  @Get(':id')
  get(@Param('id') id: string, @Req() req: AdminReq) {
    return this.docs.getDocument(requestTenant(req), idOf(id));
  }

  @Post(':id/drafts')
  saveDraft(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const input = parse(draftSchema, body);
    return this.docs.saveDraft(requestTenant(req), req.adminUser as string, ip, idOf(id), input.locale, input.document);
  }

  @Post('revisions/:revId/schedule')
  async schedule(@Param('revId') revId: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const input = parse(scheduleSchema, body);
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, input.totpCode);
    return this.docs.schedule(requestTenant(req), actor, ip, idOf(revId), new Date(input.at));
  }

  @Post('revisions/:revId/publish')
  async publish(@Param('revId') revId: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const input = parse(stepUpSchema, body);
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, input.totpCode);
    return this.docs.publish(requestTenant(req), actor, ip, idOf(revId));
  }

  @Post('revisions/:revId/copy-to-draft')
  copyToDraft(@Param('revId') revId: string, @Req() req: AdminReq, @Ip() ip: string) {
    return this.docs.copyToDraft(requestTenant(req), req.adminUser as string, ip, idOf(revId));
  }

  @Post(':id/archive')
  async archive(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const input = parse(archiveSchema, body);
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, input.totpCode);
    return this.docs.setArchived(requestTenant(req), actor, ip, idOf(id), input.archived);
  }
}
