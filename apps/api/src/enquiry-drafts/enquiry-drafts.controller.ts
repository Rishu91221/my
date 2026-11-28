import { Body, Controller, Get, HttpCode, Ip, Param, Post, Req, UseGuards, ForbiddenException, HttpException, HttpStatus, Inject } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { ConfigToken } from '../config.token';
import type { Env } from '../config';
import { PublicTenantService } from '../common/public-tenant.service';
import { RateLimitService } from '../common/rate-limit.service';
import { requestTenant } from '../common/request-tenant';
import { parse } from '../common/validate';
import { verifyTurnstile } from '../leads/turnstile';
import { EnquiryDraftsService } from './enquiry-drafts.service';
import { validateDraft } from './enquiry-drafts.rules';

const saveSchema = z.object({ turnstileToken: z.string().min(1).max(2048) }).passthrough();
const DRAFTS_PER_HOUR = 10;

@Controller('public/enquiry-drafts')
export class EnquiryDraftsPublicController {
  constructor(
    private readonly drafts: EnquiryDraftsService,
    private readonly limiter: RateLimitService,
    private readonly tenants: PublicTenantService,
    @Inject(ConfigToken) private readonly env: Env,
  ) {}

  @Post()
  @HttpCode(201)
  async save(@Body() body: unknown, @Req() req: Request, @Ip() ip: string) {
    const envelope = parse(saveSchema, body);
    const allowed = await this.limiter.hit(`draft:${ip}`, DRAFTS_PER_HOUR, 60 * 60 * 1000);
    if (!allowed) throw new HttpException('Too many saves from this address. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    const human = await verifyTurnstile(envelope.turnstileToken, this.env.TURNSTILE_SECRET_KEY, ip);
    if (!human) throw new ForbiddenException('Verification failed. Refresh the page and try again.');
    const checked = validateDraft(body);
    if (!checked.ok) throw new HttpException(checked.problems.join('. '), HttpStatus.BAD_REQUEST);
    const tenant = await this.tenants.resolve(req);
    return this.drafts.save(tenant, checked.value);
  }

  @Post(':token/withdraw')
  @HttpCode(200)
  async withdraw(@Param('token') token: string, @Req() req: Request) {
    const tenant = await this.tenants.resolve(req);
    if (!/^[a-f0-9]{48}$/.test(token)) return { withdrawn: true };
    return this.drafts.withdraw(tenant, token);
  }
}

@Controller('admin/enquiry-drafts')
@UseGuards(AdminGuard)
export class EnquiryDraftsAdminController {
  constructor(private readonly drafts: EnquiryDraftsService) {}

  /** Counts only. Visitor details stay encrypted and are never listed here. */
  @Get('counts')
  counts(@Req() req: Request) {
    return this.drafts.countsByStatus(requestTenant(req));
  }
}
