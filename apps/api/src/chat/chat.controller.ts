import { Body, Controller, ForbiddenException, Get, HttpCode, HttpException, HttpStatus, Inject, Ip, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { ConfigToken } from '../config.token';
import type { Env } from '../config';
import { PublicTenantService } from '../common/public-tenant.service';
import { RateLimitService } from '../common/rate-limit.service';
import { requestTenant } from '../common/request-tenant';
import { idParam, parse } from '../common/validate';
import { verifyTurnstile } from '../leads/turnstile';
import { ChatService } from './chat.service';
import { CHAT_MESSAGES_PER_HOUR, parseAfter, withinHours } from './chat.rules';

type AdminReq = Request & { adminUser?: string };
const startSchema = z.object({ turnstileToken: z.string().min(1).max(2048) });

@Controller('public/chat')
export class ChatPublicController {
  constructor(
    private readonly chat: ChatService,
    private readonly limiter: RateLimitService,
    private readonly tenants: PublicTenantService,
    @Inject(ConfigToken) private readonly env: Env,
  ) {}

  /** Starts a conversation. Bot-checked, and reports whether the team is online now. */
  @Post('sessions')
  @HttpCode(201)
  async start(@Body() body: unknown, @Req() req: Request, @Ip() ip: string) {
    const input = parse(startSchema, body);
    const human = await verifyTurnstile(input.turnstileToken, this.env.TURNSTILE_SECRET_KEY, ip);
    if (!human) throw new ForbiddenException('Verification failed. Refresh the page and try again.');
    const tenant = await this.tenants.resolve(req);
    const session = await this.chat.createSession(tenant);
    return { ...session, teamAvailable: withinHours(new Date()) };
  }

  @Post('sessions/:token/messages')
  @HttpCode(201)
  async send(@Param('token') token: string, @Body() body: unknown, @Req() req: Request, @Ip() ip: string) {
    if (!/^[a-f0-9]{48}$/.test(token)) throw new HttpException('This chat was not found', HttpStatus.NOT_FOUND);
    const allowed = await this.limiter.hit(`chat:${ip}`, CHAT_MESSAGES_PER_HOUR, 60 * 60 * 1000);
    if (!allowed) throw new HttpException('Too many messages from this address. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    const tenant = await this.tenants.resolve(req);
    const raw = (body as { message?: unknown } | null)?.message;
    return this.chat.visitorSend(tenant, token, raw);
  }

  @Get('sessions/:token/messages')
  async poll(@Param('token') token: string, @Query('after') after: string | undefined, @Req() req: Request) {
    if (!/^[a-f0-9]{48}$/.test(token)) throw new HttpException('This chat was not found', HttpStatus.NOT_FOUND);
    const tenant = await this.tenants.resolve(req);
    return this.chat.visitorList(tenant, token, parseAfter(after));
  }
}

const replySchema = z.object({ message: z.string().max(2000) });

@Controller('admin/chat')
@UseGuards(AdminGuard)
export class ChatAdminController {
  constructor(private readonly chat: ChatService) {}

  @Get('sessions')
  list(@Req() req: AdminReq, @Query('status') status?: string) {
    const s = status === 'open' || status === 'closed' ? status : null;
    return this.chat.adminList(requestTenant(req), s);
  }

  @Get('sessions/:id/messages')
  messages(@Param('id') id: string, @Req() req: AdminReq) {
    return this.chat.adminMessages(requestTenant(req), idParam(id));
  }

  @Post('sessions/:id/messages')
  reply(@Param('id') id: string, @Body() body: unknown, @Req() req: AdminReq, @Ip() ip: string) {
    const input = parse(replySchema, body);
    return this.chat.agentReply(requestTenant(req), req.adminUser as string, ip, idParam(id), input.message);
  }

  @Post('sessions/:id/close')
  @HttpCode(200)
  close(@Param('id') id: string, @Req() req: AdminReq, @Ip() ip: string) {
    return this.chat.close(requestTenant(req), req.adminUser as string, ip, idParam(id));
  }

  /** Whether the team is inside its working hours, for the admin screen's header. */
  @Get('hours')
  hours() {
    return { withinHours: withinHours(new Date()) };
  }
}
