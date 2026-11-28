import { Body, Controller, Get, Ip, Put, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { requestTenant } from '../common/request-tenant';
import { ChannelPerformanceService } from './channel-performance.service';

@Controller('admin/marketing')
@UseGuards(AdminGuard)
export class ChannelPerformanceController {
  constructor(private readonly perf: ChannelPerformanceService) {}

  @Put('channel-performance')
  upsert(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.perf.upsert(requestTenant(req), body, req.adminUser as string, ip);
  }

  @Get('roi')
  roi(@Query('from') from: string, @Query('to') to: string, @Req() req: Request & { adminUser?: string }) {
    return this.perf.roi(requestTenant(req), from ?? '', to ?? '');
  }
}
