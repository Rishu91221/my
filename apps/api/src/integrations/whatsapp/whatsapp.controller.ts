import { BadRequestException, Body, Controller, Get, Headers, Ip, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../../auth/admin.guard';
import { RateLimitService } from '../../common/rate-limit.service';
import { AuditService } from '../../common/audit.service';
import { parse } from '../../common/validate';
import { guardWebhook } from '../webhook-guard';
import { WhatsAppService } from './whatsapp.service';

const sendSchema = z.object({
  contactId: z.number().int().positive(),
  template: z.string().min(1).max(512),
  language: z.string().min(2).max(6),
  params: z.array(z.string()).max(10).default([]),
  purpose: z.enum(['marketing', 'transactional']),
});

@Controller()
export class WhatsAppController {
  constructor(private readonly wa: WhatsAppService, private readonly audit: AuditService, private readonly limiter: RateLimitService) {}

  @Post('admin/integrations/whatsapp/send')
  @UseGuards(AdminGuard)
  async send(@Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(sendSchema, body);
    const id = await this.wa.sendTemplate(input.contactId, input.template, input.language, input.params, input.purpose);
    await this.audit.record(req.adminUser as string, `Sent WhatsApp template to contact ${input.contactId}`, ip);
    return { messageId: id };
  }

  /** Meta's one-time verification request. Public, but it only echoes the challenge when the token matches. */
  @Get('public/integrations/whatsapp/webhook')
  async verify(@Query() query: Record<string, unknown>, @Ip() ip: string, @Res() res: Response) {
    await guardWebhook(this.limiter, 'whatsapp', ip);
    const challenge = this.wa.verifyHandshake(query);
    res.status(200).type('text/plain').send(challenge);
  }

  @Post('public/integrations/whatsapp/webhook')
  async inbound(@Req() req: Request & { rawBody?: Buffer }, @Ip() ip: string, @Headers('x-hub-signature-256') sig: string | undefined) {
    await guardWebhook(this.limiter, 'whatsapp', ip);
    if (!req.rawBody) throw new BadRequestException('Raw body was not captured');
    const out = await this.wa.receive(req.rawBody, sig, req.body);
    return { received: true, stored: out.stored, attached: out.attached };
  }
}
