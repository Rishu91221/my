import { Body, Controller, Get, Ip, Param, Post, Req, UseGuards, BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { requestTenant } from '../common/request-tenant';
import { SubscriptionsService } from './subscriptions.service';

@Controller('admin/subscriptions')
@UseGuards(AdminGuard)
export class SubscriptionsController {
  constructor(private readonly subs: SubscriptionsService) {}

  @Get()
  list(@Req() req: Request & { adminUser?: string }) {
    return this.subs.list(requestTenant(req));
  }

  @Post()
  create(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.subs.create(requestTenant(req), body, req.adminUser as string, ip);
  }

  @Post(':id/renew')
  renew(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const n = Number(id);
    if (!Number.isInteger(n) || n < 1) throw new BadRequestException('Subscription id is not valid');
    return this.subs.renew(requestTenant(req), n, req.adminUser as string, ip);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const n = Number(id);
    if (!Number.isInteger(n) || n < 1) throw new BadRequestException('Subscription id is not valid');
    return this.subs.cancel(requestTenant(req), n, req.adminUser as string, ip);
  }
}
