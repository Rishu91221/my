import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { requestTenant } from '../common/request-tenant';
import { CrmAnalyticsService } from './crm-analytics.service';

@Controller('admin/crm/analytics')
@UseGuards(AdminGuard)
export class CrmAnalyticsController {
  constructor(private readonly analytics: CrmAnalyticsService) {}

  @Get('report')
  report(@Req() req: Request) {
    return this.analytics.report(requestTenant(req));
  }

  @Get('utm')
  utm(@Req() req: Request) {
    return this.analytics.utm(requestTenant(req));
  }

  @Get('referrals')
  referrals(@Req() req: Request) {
    return this.analytics.referrals(requestTenant(req));
  }

  @Get('proposals')
  proposals(@Req() req: Request) {
    return this.analytics.proposals(requestTenant(req));
  }
}
