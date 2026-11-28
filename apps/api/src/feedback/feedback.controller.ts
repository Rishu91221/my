import { Body, Controller, Get, HttpException, HttpStatus, Inject, Ip, Post, Query, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard';
import { RateLimitService } from '../common/rate-limit.service';
import { parse } from '../common/validate';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { verifyTurnstile } from '../leads/turnstile';
import { FeedbackService } from './feedback.service';
import { clampDays, feedbackSchema } from './feedback.rules';

@Controller('public/feedback')
export class FeedbackPublicController {
  constructor(private readonly feedback: FeedbackService, private readonly rate: RateLimitService, @Inject(ConfigToken) private readonly env: Env) {}

  @Post()
  async submit(@Ip() ip: string, @Body() body: unknown) {
    if (!(await this.rate.hit(`feedback:${ip}`, 20, 15 * 60_000))) {
      throw new HttpException('Too many reports. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    const input = parse(feedbackSchema, body);
    if (!(await verifyTurnstile(input.turnstileToken, this.env.TURNSTILE_SECRET_KEY, ip))) {
      throw new HttpException('Verification failed. Please try again.', HttpStatus.FORBIDDEN);
    }
    return this.feedback.submit(input, ip);
  }
}

@Controller('admin/support')
@UseGuards(AdminGuard)
export class SupportAnalyticsController {
  constructor(private readonly feedback: FeedbackService) {}

  @Get('analytics')
  analytics(@Query('days') days?: string) {
    return this.feedback.analytics(clampDays(days));
  }
}
