import { BadRequestException, Body, Controller, Get, Ip, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { validScale } from './governance.rules';
import { GovernanceService } from './governance.service';

const riskSchema = z.object({
  title: z.string().trim().min(2).max(200),
  likelihood: z.number(),
  impact: z.number(),
  owner: z.string().trim().max(80).optional(),
  mitigation: z.string().trim().max(2000).optional(),
});
const riskStatusSchema = z.object({ status: z.string() });
const changeSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(4000).optional(),
  budgetImpactMinor: z.number().int().min(-1e13).max(1e13),
  scopeImpact: z.string().trim().max(2000).optional(),
});
const decisionSchema = z.object({ approve: z.boolean(), totpCode: z.string() });
const stepUpSchema = z.object({ totpCode: z.string() });

function idOf(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
  return n;
}

@Controller('admin')
@UseGuards(AdminGuard)
export class GovernanceController {
  constructor(private readonly gov: GovernanceService, private readonly auth: AuthService) {}

  @Get('projects/:id/risks')
  listRisks(@Param('id') id: string) {
    return this.gov.listRisks(idOf(id));
  }

  @Post('projects/:id/risks')
  addRisk(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = riskSchema.safeParse(body);
    if (!parsed.success || !validScale(parsed.data.likelihood) || !validScale(parsed.data.impact)) {
      throw new BadRequestException('Title, likelihood and impact (1 to 5) are required');
    }
    return this.gov.addRisk(idOf(id), parsed.data, req.adminUser as string, ip);
  }

  @Post('risks/:id/status')
  setRiskStatus(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = riskStatusSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Status is required');
    return this.gov.setRiskStatus(idOf(id), parsed.data.status, req.adminUser as string, ip);
  }

  @Get('projects/:id/changes')
  listChanges(@Param('id') id: string) {
    return this.gov.listChanges(idOf(id));
  }

  @Post('projects/:id/changes')
  requestChange(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = changeSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Title and budget impact (whole paise) are required');
    return this.gov.requestChange(idOf(id), parsed.data, req.adminUser as string, ip);
  }

  @Post('changes/:id/decision')
  async decide(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = decisionSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('approve and 2FA code are required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.gov.decideChange(idOf(id), parsed.data.approve, actor, ip);
  }

  @Post('changes/:id/apply')
  async apply(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = stepUpSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('2FA code is required');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    return this.gov.applyChange(idOf(id), actor, ip);
  }

  @Get('projects/:id/report')
  report(@Param('id') id: string) {
    return this.gov.report(idOf(id));
  }
}
