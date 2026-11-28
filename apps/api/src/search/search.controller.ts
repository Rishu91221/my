import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { SearchService } from './search.service';
import { requestTenant } from '../common/request-tenant';

@Controller('admin/search')
@UseGuards(AdminGuard)
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  search_(@Query('q') q?: string, @Req() req?: Request & { tenantId?: string }) {
    return this.search.search(requestTenant(req ?? {}), q);
  }
}
