import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { AnalyticsService } from './analytics.service';
import type { Request } from 'express';
import { requestTenant } from '../common/request-tenant';

@Controller('admin/analytics')
@UseGuards(AdminGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  /** Everything the executive dashboard needs in one request. */
  @Get('overview')
  overview(@Req() req: Request & { tenantId?: string }) {
    return this.analytics.overview(new Date(), requestTenant(req));
  }

  /** CSV export. Returns the filename and text so the browser can save it. */
  @Get('report')
  report(@Query('name') name = '', @Req() req?: Request & { tenantId?: string }) {
    return this.analytics.report(name as 'revenue' | 'invoices' | 'pipeline' | 'tickets', new Date(), requestTenant(req ?? {}));
  }
}
