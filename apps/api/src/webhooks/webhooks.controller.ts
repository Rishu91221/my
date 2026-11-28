import { Body, Controller, Get, HttpCode, Ip, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { idParam, parse } from '../common/validate';
import { WEBHOOK_EVENTS } from './webhook.rules';
import { WebhooksService } from './webhooks.service';

const totp = z.string().min(6).max(20);
const createSchema = z.object({
  url: z.string().trim().min(10).max(2000),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1).max(WEBHOOK_EVENTS.length),
  description: z.string().trim().max(160).optional(),
  totpCode: totp,
});
const statusSchema = z.object({ enabled: z.boolean(), totpCode: totp });

@Controller('admin/webhooks')
@UseGuards(AdminGuard)
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService, private readonly auth: AuthService) {}

  private actor(req: Request & { adminUser?: string }) {
    return req.adminUser as string;
  }

  @Get()
  list() {
    return this.webhooks.list();
  }

  @Get('deliveries')
  deliveries(@Query('limit') limit?: string) {
    return this.webhooks.recentDeliveries(Number(limit ?? 50));
  }

  @Post()
  async create(@Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(createSchema, body);
    await this.auth.requireStepUp(this.actor(req), input.totpCode);
    return this.webhooks.create(this.actor(req), ip, input);
  }

  @Post(':id/status')
  @HttpCode(200)
  async setStatus(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(statusSchema, body);
    await this.auth.requireStepUp(this.actor(req), input.totpCode);
    return this.webhooks.setEnabled(this.actor(req), ip, idParam(id), input.enabled);
  }
}
