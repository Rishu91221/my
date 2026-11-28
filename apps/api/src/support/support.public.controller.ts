import { Body, Controller, Get, HttpCode, HttpException, HttpStatus, Ip, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { RateLimitService } from '../common/rate-limit.service';
import { parse } from '../common/validate';
import { SupportService } from './support.service';

const surveySchema = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

/** Public, read-only knowledge base and the customer survey. Survey tokens are secret and single-use. */
@Controller()
export class SupportPublicController {
  constructor(private readonly support: SupportService, private readonly rate: RateLimitService) {}

  @Get('kb/articles')
  articles() {
    return this.support.listArticles(true);
  }

  @Get('kb/articles/:slug')
  article(@Param('slug') slug: string) {
    return this.support.getArticle(slug, true);
  }

  @Post('support/survey/:token')
  @HttpCode(200)
  async survey(@Param('token') token: string, @Ip() ip: string, @Body() body: unknown) {
    if (!(await this.rate.hit(`survey:${ip}`, 20, 15 * 60_000))) {
      throw new HttpException('Too many attempts. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return { ok: false };
    const input = parse(surveySchema, body);
    return this.support.recordSurvey(token, input.score, input.comment);
  }
}
