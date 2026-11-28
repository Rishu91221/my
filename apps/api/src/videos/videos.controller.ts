import { Body, Controller, Get, Ip, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { requestTenant } from '../common/request-tenant';
import { idParam, parse } from '../common/validate';
import { VideosService } from './videos.service';

type AdminReq = Request & { adminUser?: string };
const stepUpSchema = z.object({ totpCode: z.string().min(6).max(10) });

@Controller('admin/videos')
@UseGuards(AdminGuard)
export class VideosController {
  constructor(private readonly videos: VideosService, private readonly auth: AuthService) {}

  @Get()
  list(@Req() req: AdminReq) {
    return this.videos.list(requestTenant(req));
  }

  @Get(':id')
  get(@Param('id') id: string, @Req() req: AdminReq) {
    return this.videos.get(requestTenant(req), idParam(id));
  }

  @Post()
  create(@Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.videos.create(requestTenant(req), req.adminUser as string, ip, body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    return this.videos.update(requestTenant(req), req.adminUser as string, ip, idParam(id), body);
  }

  @Post(':id/delete')
  async remove(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const input = parse(stepUpSchema, body);
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, input.totpCode);
    return this.videos.remove(requestTenant(req), actor, ip, idParam(id));
  }
}
