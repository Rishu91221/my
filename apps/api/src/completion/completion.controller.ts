import { BadRequestException, Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { idParam } from '../common/validate';
import { requestTenant } from '../common/request-tenant';
import { CompletionService } from './completion.service';

@Controller('admin/projects')
@UseGuards(AdminGuard)
export class CompletionController {
  constructor(private readonly completion: CompletionService) {}

  /** JSON by default. ?format=csv returns { filename, csv } for download, matching the analytics export. */
  @Get(':id/completion-report')
  async report(@Param('id') id: string, @Req() req: Request & { tenantId?: string }, @Query('format') format?: string) {
    const projectId = idParam(id);
    const tenantId = requestTenant(req);
    if (format === undefined || format === 'json') return this.completion.report(tenantId, projectId);
    if (format === 'csv') return this.completion.csv(tenantId, projectId);
    throw new BadRequestException('format must be json or csv');
  }
}
