import { Body, Controller, ForbiddenException, HttpCode, HttpException, HttpStatus, Inject, Ip, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { RateLimitService } from '../common/rate-limit.service';
import { parse } from '../common/validate';
import { verifyTurnstile } from '../leads/turnstile';
import { ConfigToken } from '../config.token';
import type { Env } from '../config';
import { AiService } from './ai.service';
import { validateConsultantTurns } from './ai.assist.rules';
import { PublicTenantService } from '../common/public-tenant.service';

/** Visitors may send at most 20 consultant messages an hour from one address. */
export const CONSULTANT_MAX_PER_HOUR = 20;

const consultSchema = z.object({
  turnstileToken: z.string().min(1).max(2048),
  message: z.string().max(1000),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(1000) }))
    .max(6)
    .optional(),
});

@Controller('public/ai')
export class AiPublicController {
  constructor(private readonly ai: AiService, private readonly limiter: RateLimitService, @Inject(ConfigToken) private readonly env: Env, private readonly tenant: PublicTenantService) {}

  /** The AI project consultant for visitors (blueprint section 5). Bot-checked, rate-limited, and sanitised. */
  @Post('consultant')
  @HttpCode(200)
  async consult(@Body() body: unknown, @Ip() ip: string, @Req() req: Request) {
    const input = parse(consultSchema, body);
    const allowed = await this.limiter.hit(`ai-consult:${ip}`, CONSULTANT_MAX_PER_HOUR, 60 * 60 * 1000);
    if (!allowed) throw new HttpException('Too many messages from this address. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    const human = await verifyTurnstile(input.turnstileToken, this.env.TURNSTILE_SECRET_KEY, ip);
    if (!human) throw new ForbiddenException('Verification failed. Refresh the page and try again.');
    const turns = validateConsultantTurns(input.history ?? [], input.message);
    if (!turns.ok) throw new HttpException(turns.error, HttpStatus.BAD_REQUEST);
    const row = await this.ai.publicConsult(await this.tenant.resolve(req), turns.value, ip);
    if (row.status !== 'completed' || !row.output) {
      // The provider's own error text is kept for admins and never shown to the visitor.
      return { available: false, reply: null, message: 'The assistant is unavailable right now. You can book a consultation instead.' };
    }
    return { available: true, reply: row.output };
  }
}
