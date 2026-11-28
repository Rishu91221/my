import { Body, Controller, Get, HttpCode, Ip, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ClientRoleGuard, RequireClientRole } from './client-role.guard';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { idParam, parse } from '../common/validate';
import { readCookie } from '../auth/session';
import { ClientAuthService, SESSION_TTL_SECONDS } from './client-auth.service';
import { CLIENT_COOKIE, ClientGuard } from './client.guard';
import { PortalService } from './portal.service';

const loginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(256) });
const reasonSchema = z.object({ reason: z.string().max(500).optional() });
const messageSchema = z.object({ body: z.string().min(1).max(4000) });
const decisionSchema = z.object({ decision: z.enum(['approve', 'request_changes']), feedback: z.string().max(2000).optional() });

const isProd = () => process.env.NODE_ENV === 'production';

@Controller('portal')
export class PortalController {
  constructor(private readonly auth: ClientAuthService, private readonly portal: PortalService) {}

  @Post('auth/login')
  @HttpCode(200)
  async login(@Body() body: unknown, @Ip() ip: string, @Res({ passthrough: true }) res: Response) {
    const input = parse(loginSchema, body);
    const token = await this.auth.login(input.email, input.password, ip);
    res.cookie(CLIENT_COOKIE, token, { httpOnly: true, secure: isProd(), sameSite: 'strict', maxAge: SESSION_TTL_SECONDS * 1000, path: '/' });
    return { success: true };
  }

  @Post('auth/logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Ip() ip: string, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(readCookie(req.headers.cookie, CLIENT_COOKIE), ip);
    res.clearCookie(CLIENT_COOKIE, { path: '/', httpOnly: true, secure: isProd(), sameSite: 'strict' });
    return { success: true };
  }

  @Get('auth/me')
  @UseGuards(ClientGuard)
  me(@Req() req: Request & { client?: { email: string; contactId: number } }) {
    return { email: req.client?.email };
  }

  @Get('quotes')
  @UseGuards(ClientGuard)
  quotes(@Req() req: Request & { client: any }) {
    return this.portal.quotes(req.client);
  }

  @Post('quotes/:id/accept')
  @HttpCode(200)
  @UseGuards(ClientGuard, ClientRoleGuard)
  @RequireClientRole('commercial')
  accept(@Param('id') id: string, @Ip() ip: string, @Req() req: Request & { client: any }) {
    return this.portal.acceptQuote(req.client, ip, idParam(id));
  }

  @Post('quotes/:id/reject')
  @HttpCode(200)
  @UseGuards(ClientGuard, ClientRoleGuard)
  @RequireClientRole('commercial')
  reject(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { client: any }) {
    return this.portal.rejectQuote(req.client, ip, idParam(id), parse(reasonSchema, body).reason ?? '');
  }

  @Get('invoices')
  @UseGuards(ClientGuard)
  invoices(@Req() req: Request & { client: any }) {
    return this.portal.invoices(req.client);
  }

  @Get('projects')
  @UseGuards(ClientGuard)
  projects(@Req() req: Request & { client: any }) {
    return this.portal.projects(req.client);
  }

  @Get('projects/:id')
  @UseGuards(ClientGuard)
  project(@Param('id') id: string, @Req() req: Request & { client: any }) {
    return this.portal.project(req.client, idParam(id));
  }

  @Post('projects/:id/messages')
  @HttpCode(200)
  @UseGuards(ClientGuard, ClientRoleGuard)
  @RequireClientRole('message')
  message(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { client: any }) {
    return this.portal.postMessage(req.client, idParam(id), parse(messageSchema, body).body);
  }

  @Post('milestones/:id/approve')
  @HttpCode(200)
  @UseGuards(ClientGuard, ClientRoleGuard)
  @RequireClientRole('approve')
  approve(@Param('id') id: string, @Ip() ip: string, @Req() req: Request & { client: any }) {
    return this.portal.approveMilestone(req.client, ip, idParam(id));
  }

  @Post('deliverables/:id/decision')
  @HttpCode(200)
  @UseGuards(ClientGuard, ClientRoleGuard)
  @RequireClientRole('approve')
  decide(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { client: any }) {
    const input = parse(decisionSchema, body);
    return this.portal.decideDeliverable(req.client, ip, idParam(id), input.decision, input.feedback);
  }
}
