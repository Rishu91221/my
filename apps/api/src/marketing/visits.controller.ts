import { BadRequestException, Body, Controller, HttpCode, HttpException, HttpStatus, Inject, Ip, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { RateLimitService } from '../common/rate-limit.service';
import { PublicTenantService } from '../common/public-tenant.service';
import { MarketingService } from './marketing.service';
import { validatePagePath } from './visits.rules';

/** A visitor's browser may send one visit per page view, so the limit is generous but still stops floods. */
const VISIT_MAX_PER_WINDOW = 120;
const VISIT_WINDOW_MS = 10 * 60 * 1000;

/**
 * Public visit ingest for landing pages (blueprint section 15). Unauthenticated, tenant from the host, rate limited per IP.
 * Accepts a path and an optional utm object. Anything else in the body is ignored.
 */
@Controller('public/visits')
export class VisitsPublicController {
  constructor(
    private readonly marketing: MarketingService,
    private readonly tenants: PublicTenantService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
  ) {}

  @Post()
  @HttpCode(202)
  async record(@Body() body: unknown, @Ip() ip: string, @Req() req: Request) {
    const tenantId = await this.tenants.resolve(req);
    if (!(await this.rateLimit.hit(`visit:${tenantId}:${ip}`, VISIT_MAX_PER_WINDOW, VISIT_WINDOW_MS))) {
      throw new HttpException('Too many visits from this network. Try again shortly.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Send a visit with a path');
    const source = body as { path?: unknown; utmSource?: unknown; utmCampaign?: unknown };
    const checked = validatePagePath(source.path);
    if (!checked.ok) throw new BadRequestException(checked.error);
    await this.marketing.recordVisit(tenantId, checked.path, source.utmSource, source.utmCampaign);
    return { ok: true };
  }
}
