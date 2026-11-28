import { Body, Controller, Get, Ip, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { requestTenant } from '../common/request-tenant';
import { idParam } from '../common/validate';
import { ReusableService } from './reusable.service';

type AdminReq = Request & { adminUser?: string };

@Controller('admin/reusable-blocks')
@UseGuards(AdminGuard)
export class ReusableController {
  constructor(private readonly blocks: ReusableService) {}

  @Get()
  list(@Req() req: AdminReq) {
    return this.blocks.list(requestTenant(req));
  }

  @Get(':id')
  get(@Param('id') id: string, @Req() req: AdminReq) {
    return this.blocks.get(requestTenant(req), idParam(id));
  }

  @Post()
  create(@Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.blocks.create(requestTenant(req), req.adminUser as string, ip, body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.blocks.update(requestTenant(req), req.adminUser as string, ip, idParam(id), body);
  }

  @Post(':id/delete')
  remove(@Param('id') id: string, @Req() req: AdminReq, @Ip() ip: string) {
    return this.blocks.remove(requestTenant(req), req.adminUser as string, ip, idParam(id));
  }
}
