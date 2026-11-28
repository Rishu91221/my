import { Body, Controller, Get, Ip, NotFoundException, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { validateSlug } from '../cms/document.rules';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { requestTenant } from '../common/request-tenant';
import { PublicTenantService } from '../common/public-tenant.service';
import { idParam, parse } from '../common/validate';
import { CaseStudyService } from './case-study.service';

type AdminReq = Request & { adminUser?: string };
const stepUpSchema = z.object({ totpCode: z.string().min(6).max(10) });
const archiveSchema = z.object({ archived: z.boolean(), totpCode: z.string().min(6).max(10) });

@Controller('admin/case-studies')
@UseGuards(AdminGuard)
export class CaseStudyAdminController {
  constructor(private readonly cases: CaseStudyService, private readonly auth: AuthService) {}

  @Get()
  list(@Req() req: AdminReq, @Query('status') status?: string) {
    const s = status && ['draft', 'published', 'archived'].includes(status) ? status : null;
    return this.cases.list(requestTenant(req), s);
  }

  @Get(':id')
  get(@Param('id') id: string, @Req() req: AdminReq) {
    return this.cases.get(requestTenant(req), idParam(id));
  }

  @Post()
  create(@Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.cases.create(requestTenant(req), req.adminUser as string, ip, body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.cases.update(requestTenant(req), req.adminUser as string, ip, idParam(id), body);
  }

  @Post(':id/publish')
  async publish(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const input = parse(stepUpSchema, body);
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, input.totpCode);
    return this.cases.publish(requestTenant(req), actor, ip, idParam(id));
  }

  @Post(':id/unpublish')
  async unpublish(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const input = parse(stepUpSchema, body);
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, input.totpCode);
    return this.cases.unpublish(requestTenant(req), actor, ip, idParam(id));
  }

  @Post(':id/archive')
  async archive(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const input = parse(archiveSchema, body);
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, input.totpCode);
    return this.cases.setArchived(requestTenant(req), actor, ip, idParam(id), input.archived);
  }
}

@Controller('case-studies')
export class CaseStudyPublicController {
  constructor(private readonly cases: CaseStudyService, private readonly tenants: PublicTenantService) {}

  @Get()
  async list(@Req() req: Request) {
    return this.cases.listPublic(await this.tenants.resolve(req));
  }

  @Get(':slug')
  async one(@Param('slug') slug: string, @Req() req: Request) {
    const tenant = await this.tenants.resolve(req);
    const clean = validateSlug(slug);
    if (!clean) throw new NotFoundException('Case study not found');
    return this.cases.getPublic(tenant, clean);
  }
}
