import { Body, Controller, Get, Ip, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { idParam } from '../common/validate';
import { ProposalTemplatesService } from './proposal-templates.service';

@Controller('admin/sales/proposal-templates')
@UseGuards(AdminGuard)
export class ProposalTemplatesController {
  constructor(private readonly templates: ProposalTemplatesService) {}

  @Get()
  list() {
    return this.templates.list();
  }

  @Post()
  create(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.templates.create(req.adminUser as string, ip, body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.templates.update(idParam(id), req.adminUser as string, ip, body);
  }

  @Post(':id/deactivate')
  deactivate(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.templates.deactivate(idParam(id), req.adminUser as string, ip);
  }
}
