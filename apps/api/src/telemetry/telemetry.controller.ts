import { BadRequestException, Body, Controller, Get, HttpCode, HttpException, HttpStatus, Ip, Post, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { RateLimitService } from '../common/rate-limit.service';
import { TelemetryService } from './telemetry.service';
import { clampWindowDays, validateVital } from './telemetry.rules';

/**
 * Public beacon from the browser. Unauthenticated, so it is rate limited per address and stores only
 * a metric, a number, a rating and a path. No cookie, no user id, no IP address is stored.
 */
@Controller('public/vitals')
export class VitalsPublicController {
  constructor(private readonly telemetry: TelemetryService, private readonly rate: RateLimitService) {}

  @Post()
  @HttpCode(204)
  async record(@Ip() ip: string, @Body() body: unknown): Promise<void> {
    if (!(await this.rate.hit(`vitals:${ip}`, 600, 15 * 60_000))) {
      throw new HttpException('Too many reports', HttpStatus.TOO_MANY_REQUESTS);
    }
    const check = validateVital(body);
    if (!check.ok) throw new BadRequestException(check.error);
    await this.telemetry.recordVital(check.value);
  }
}

@Controller('admin/telemetry')
@UseGuards(AdminGuard)
export class TelemetryAdminController {
  constructor(private readonly telemetry: TelemetryService) {}

  @Get('summary')
  summary(@Query('days') days?: string) {
    return this.telemetry.summary(clampWindowDays(days));
  }
}
