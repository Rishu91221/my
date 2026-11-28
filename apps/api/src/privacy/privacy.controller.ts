import { BadRequestException, Body, Controller, Get, HttpCode, HttpException, HttpStatus, Inject, Ip, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { RateLimitService } from '../common/rate-limit.service';
import { parse, idParam } from '../common/validate';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { verifyTurnstile } from '../leads/turnstile';
import { PrivacyService } from './privacy.service';
import { closeSchema, eraseSchema, publicRequestSchema } from './privacy.rules';

/** Public request form. Always returns the same answer, so it cannot be used to find out who is a customer. */
@Controller('public/privacy/requests')
export class PrivacyPublicController {
  constructor(private readonly privacy: PrivacyService, private readonly rate: RateLimitService, @Inject(ConfigToken) private readonly env: Env) {}

  @Post()
  @HttpCode(202)
  async submit(@Ip() ip: string, @Body() body: unknown) {
    if (!(await this.rate.hit(`privacy:${ip}`, 10, 15 * 60_000))) {
      throw new HttpException('Too many requests. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const input = parse(publicRequestSchema, body);
    if (!(await verifyTurnstile(input.turnstileToken, this.env.TURNSTILE_SECRET_KEY, ip))) {
      throw new HttpException('Verification failed. Please try again.', HttpStatus.FORBIDDEN);
    }
    await this.privacy.submitPublicRequest(input.kind, input.email, ip);
    return { ok: true };
  }
}

/** Staff side. Exports are audited. Erasure needs a fresh 2FA code and the word ERASE. */
@Controller('admin/privacy')
@UseGuards(AdminGuard)
export class PrivacyAdminController {
  constructor(private readonly privacy: PrivacyService, private readonly auth: AuthService) {}

  @Get('requests')
  requests() {
    return this.privacy.listRequests();
  }

  @Get('plan')
  plan() {
    return this.privacy.plan();
  }

  @Get('contacts')
  async find(@Query('email') email?: string) {
    if (!email || email.length > 200) throw new BadRequestException('Enter an email address');
    return (await this.privacy.findContact(email.trim().toLowerCase())) ?? null;
  }

  @Get('contacts/:id/export')
  async export(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string, @Res({ passthrough: true }) res: Response) {
    const { filename, body } = await this.privacy.exportContact(idParam(id), req.adminUser as string, ip);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    return body;
  }

  @Post('contacts/:id/erase')
  @HttpCode(200)
  async erase(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const actor = req.adminUser as string;
    const input = eraseSchema.safeParse(body);
    const totpCode = (body as { totpCode?: unknown } | null)?.totpCode;
    await this.auth.requireStepUp(actor, totpCode);
    if (!input.success) throw new BadRequestException('Type ERASE to confirm');
    return this.privacy.eraseContact(idParam(id), actor, ip);
  }

  @Post('requests/:id/close')
  @HttpCode(200)
  async close(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const input = parse(closeSchema, body);
    return this.privacy.closeRequest(idParam(id), input.status, input.note, req.adminUser as string, ip);
  }
}
