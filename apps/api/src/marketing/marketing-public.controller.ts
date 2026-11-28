import { BadRequestException, Body, Controller, Get, Header, Ip, Post, Query } from '@nestjs/common';
import { CHANNELS, Channel } from './marketing.rules';
import { MarketingService } from './marketing.service';

/** Public, unauthenticated, protected by the signed token. Linked from every marketing email. */
@Controller('public/marketing')
export class MarketingPublicController {
  constructor(private readonly marketing: MarketingService) {}

  @Post('subscribe')
  subscribe(@Body() body: unknown, @Ip() ip: string) {
    return this.marketing.subscribe(body, ip);
  }

  @Get('unsubscribe')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'no-store')
  @Header('X-Robots-Tag', 'noindex')
  async unsubscribe(@Query('c') c: string, @Query('ch') ch: string, @Query('t') t: string, @Ip() ip: string) {
    const contactId = Number(c);
    const valid =
      Number.isInteger(contactId) && contactId > 0 && (CHANNELS as readonly string[]).includes(ch) && /^[0-9a-f]{64}$/.test(t ?? '');
    if (!valid) throw new BadRequestException('This unsubscribe link is not valid');
    await this.marketing.unsubscribe(contactId, ch as Channel, t, ip);
    return '<!doctype html><meta charset="utf-8"><title>Unsubscribed</title><p>You have been unsubscribed from marketing messages on this channel.</p>';
  }
}
