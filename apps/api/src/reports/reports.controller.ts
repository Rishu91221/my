import { BadRequestException, Body, Controller, Get, Ip, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { ReportsService } from './reports.service';

@Controller('admin/reports')
@UseGuards(AdminGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get()
  list() {
    return this.reports.list();
  }

  @Post()
  create(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.reports.create(body, req.adminUser as string, ip);
  }

  @Get(':id/run')
  run(@Param('id') id: string) {
    const n = Number(id);
    if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
    return this.reports.run(n);
  }
}
