import { BadRequestException, Body, Controller, Get, Ip, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { OPS } from '../common/conditions';
import { DEFAULT_TENANT_ID } from '../common/tenant.rules';
import { CHANNELS, PURPOSES, trackingUrl } from './marketing.rules';
import { MarketingService } from './marketing.service';
import { validatePagePath } from './visits.rules';

const utmPart = z.string().trim().regex(/^[a-z0-9_-]{1,64}$/i, 'Use letters, digits, - or _');

const campaignSchema = z.object({
  name: z.string().trim().min(2).max(120),
  channel: z.enum(CHANNELS),
  audience: z.array(z.object({ field: z.string().min(1).max(100), op: z.enum(OPS), value: z.unknown() })).max(10),
  utm: z.object({ source: utmPart, medium: utmPart, campaign: utmPart }),
  totpCode: z.string(),
});

const consentSchema = z.object({
  contactId: z.number().int().positive(),
  channel: z.enum(CHANNELS),
  purpose: z.enum(PURPOSES),
  status: z.enum(['granted', 'withdrawn']),
  source: z.enum(['form', 'admin', 'import']),
  totpCode: z.string(),
});

const linkSchema = z.object({
  base: z.string().url().max(2000),
  utm: z.object({ source: utmPart, medium: utmPart, campaign: utmPart, content: utmPart.optional() }),
});

function idOf(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new BadRequestException('Invalid id');
  return n;
}

@Controller('admin/marketing')
@UseGuards(AdminGuard)
export class MarketingController {
  constructor(private readonly marketing: MarketingService, private readonly auth: AuthService) {}

  @Post('campaigns')
  async createCampaign(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = campaignSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Campaign is invalid');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    const d = parsed.data;
    return this.marketing.createCampaign(
      {
        name: d.name,
        channel: d.channel,
        audience: d.audience.map((c) => ({ field: c.field, op: c.op, value: c.value })),
        utm: d.utm,
      },
      actor,
      ip,
    );
  }

  @Get('campaigns')
  listCampaigns() {
    return this.marketing.listCampaigns();
  }

  /** Visits, enquiries and conversions per landing page and campaign. */
  @Get('landing-pages')
  landingPages(@Req() req: Request & { tenantId?: string }) {
    return this.marketing.landingPageResults(req.tenantId ?? DEFAULT_TENANT_ID);
  }

  /** Attaches a campaign to a landing path (for example /services/web-development), or detaches it with landingPath: null. */
  @Patch('campaigns/:id/landing-path')
  async attachLandingPath(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string; tenantId?: string }) {
    const parsed = z.object({ landingPath: z.string().nullable() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException('Send landingPath as a path or null');
    let landingPath: string | null = null;
    if (parsed.data.landingPath !== null) {
      const checked = validatePagePath(parsed.data.landingPath);
      if (!checked.ok) throw new BadRequestException(checked.error);
      landingPath = checked.path;
    }
    return this.marketing.attachLandingPath(req.tenantId ?? DEFAULT_TENANT_ID, req.adminUser as string, ip, idOf(id), landingPath);
  }

  @Get('campaigns/:id/recipients')
  recipients(@Param('id') id: string) {
    return this.marketing.recipients(idOf(id));
  }

  @Post('consents')
  async recordConsent(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const parsed = consentSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Consent record is invalid');
    const actor = req.adminUser as string;
    await this.auth.requireStepUp(actor, parsed.data.totpCode);
    const d = parsed.data;
    return this.marketing.recordConsent(d.contactId, d.channel, d.purpose, d.status, d.source, actor, ip);
  }

  @Post('tracking-link')
  trackingLink(@Body() body: unknown) {
    const parsed = linkSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException('Link request is invalid');
    try {
      return { url: trackingUrl(parsed.data.base, parsed.data.utm) };
    } catch (e) {
      throw new BadRequestException(e instanceof Error ? e.message : 'Invalid link');
    }
  }
}
