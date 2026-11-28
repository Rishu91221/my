import { BadRequestException, Body, Controller, Get, HttpCode, Ip, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { MaintenanceService } from './maintenance.service';

const createSchema = z.object({
  contactId: z.number().int().positive(),
  projectId: z.number().int().positive().optional(),
  name: z.string().max(200),
  tier: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  monthlyFeeMinor: z.number(),
  hoursPerMonth: z.number(),
});
const cancelSchema = z.object({ totpCode: z.string() });

function idOf(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
  return n;
}

@Controller('admin/maintenance-contracts')
@UseGuards(AdminGuard)
export class MaintenanceController {
  constructor(private readonly svc: MaintenanceService, private readonly auth: AuthService) {}

  @Get()
  list() {
    return this.svc.list();
  }

  /** Contracts ending within the next `days` days (default 30, 1 to 365). */
  @Get('expiring')
  expiring(@Query('days') days?: string) {
    const n = Math.min(Math.max(Number(days ?? 30) || 30, 1), 365);
    return this.svc.expiring(n);
  }

  @Post()
  create(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Contact, name, tier, dates and fee are required');
    return this.svc.create(parsed.data, req.adminUser as string, ip);
  }

  /** Cancelling stops billing, so it needs a 2FA code. */
  @Post(':id/cancel')
  @HttpCode(200)
  async cancel(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = cancelSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('2FA code is required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.svc.cancel(idOf(id), actor, ip);
  }
}
