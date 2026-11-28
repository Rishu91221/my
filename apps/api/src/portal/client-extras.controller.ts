import { Body, Controller, Get, HttpCode, Inject, Ip, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { idParam, parse } from '../common/validate';
import { readCookie, verifySessionToken } from '../auth/session';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { CLIENT_COOKIE, ClientGuard } from './client.guard';
import { ClientExtrasService } from './client-extras.service';

const ticketSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  body: z.string().trim().min(1).max(5000),
  category: z.enum(['general', 'billing', 'bug', 'feature', 'access', 'project']).default('general'),
});
const replySchema = z.object({ body: z.string().trim().min(1).max(5000) });
const passwordSchema = z.object({ currentPassword: z.string().min(1).max(256), newPassword: z.string().min(1).max(256) });

type ClientReq = Request & { client: { id: number; contactId: number; email: string; tenantId: string } };

@Controller('portal')
@UseGuards(ClientGuard)
export class ClientExtrasController {
  constructor(
    private readonly extras: ClientExtrasService,
    @Inject(ConfigToken) private readonly env: Env,
  ) {}

  @Get('tickets')
  tickets(@Req() req: ClientReq) {
    return this.extras.listTickets(req.client);
  }

  @Post('tickets')
  @HttpCode(200)
  open(@Body() body: unknown, @Ip() ip: string, @Req() req: ClientReq) {
    return this.extras.openTicket(req.client, ip, parse(ticketSchema, body));
  }

  @Get('tickets/:id')
  ticket(@Param('id') id: string, @Req() req: ClientReq) {
    return this.extras.getTicket(req.client, idParam(id));
  }

  @Post('tickets/:id/replies')
  @HttpCode(200)
  reply(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: ClientReq) {
    return this.extras.replyToTicket(req.client, ip, idParam(id), parse(replySchema, body).body);
  }

  @Get('projects/:id/tasks')
  tasks(@Param('id') id: string, @Req() req: ClientReq) {
    return this.extras.projectTasks(req.client, idParam(id));
  }

  @Post('account/password')
  @HttpCode(200)
  password(@Body() body: unknown, @Ip() ip: string, @Req() req: ClientReq) {
    const input = parse(passwordSchema, body);
    const claims = verifySessionToken(readCookie(req.headers.cookie, CLIENT_COOKIE) ?? '', this.env.JWT_SECRET);
    return this.extras.changePassword(req.client, claims?.sid ?? '', ip, input.currentPassword, input.newPassword);
  }
}
