import { Controller, Get, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../../auth/admin.guard';
import { allIntegrationStatus } from './integration-status.rules';

/** Which integrations are configured. Reports setting names only; values are never returned. */
@Controller('admin/integrations')
@UseGuards(AdminGuard)
export class IntegrationStatusController {
  @Get('status')
  status() {
    return allIntegrationStatus(process.env as Record<string, string | undefined>);
  }
}
