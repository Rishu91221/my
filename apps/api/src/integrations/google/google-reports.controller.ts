import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../../auth/admin.guard';
import { GoogleReportsService } from './google-reports.service';

@Controller('admin/integrations/google')
@UseGuards(AdminGuard)
export class GoogleReportsController {
  constructor(private readonly reports: GoogleReportsService) {}

  @Get('traffic')
  traffic(@Query('days') days = '28') {
    return this.reports.trafficByDay(Number(days));
  }

  @Get('search')
  search(@Query('days') days = '28', @Query('by') by = 'query') {
    return this.reports.searchPerformance(Number(days), by === 'page' ? 'page' : 'query');
  }
}
