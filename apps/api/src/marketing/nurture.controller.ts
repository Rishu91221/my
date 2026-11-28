import { Body, Controller, Get, Ip, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { requestTenant } from '../common/request-tenant';
import { NurtureService } from './nurture.service';

@Controller('admin/marketing/nurture')
@UseGuards(AdminGuard)
export class NurtureController {
  constructor(private readonly nurture: NurtureService) {}

  @Get('sequences')
  list(@Req() req: Request & { adminUser?: string }) {
    return this.nurture.listSequences(requestTenant(req));
  }

  @Post('sequences')
  create(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.nurture.createSequence(requestTenant(req), body, req.adminUser as string, ip);
  }

  @Post('sequences/:id/steps')
  addStep(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.nurture.addStep(requestTenant(req), Number(id), body, req.adminUser as string, ip);
  }

  @Post('sequences/:id/enrollments')
  enroll(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const contactId = Number((body as Record<string, unknown> | null)?.contactId);
    return this.nurture.enroll(requestTenant(req), Number(id), contactId, req.adminUser as string, ip);
  }
}
