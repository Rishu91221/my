import { Body, Controller, Get, Ip, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { PublicTenantService } from '../common/public-tenant.service';
import { EstimatorService } from './estimator.service';

@Controller('estimates')
export class EstimatorController {
  constructor(private readonly estimator: EstimatorService, private readonly tenant: PublicTenantService) {}

  @Get('options')
  options() {
    return this.estimator.options();
  }

  @Post('preview')
  preview(@Body() body: unknown) {
    return this.estimator.preview(body);
  }

  @Post()
  async submit(@Body() body: unknown, @Ip() ip: string, @Req() req: Request) {
    const tenantId = await this.tenant.resolve(req);
    return this.estimator.submit(tenantId, body, ip);
  }
}
