import { requestTenant } from '../common/request-tenant';
import { Body, Controller, Get, Ip, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { AdminGuard } from '../auth/admin.guard';
import { idParam, parse } from '../common/validate';
import { MessagingService } from './messaging.service';
import {
  bodyOnlySchema,
  channelCreateSchema,
  directSendSchema,
  meetingCreateSchema,
  preferencesSchema,
  usernameSchema,
} from './messaging.rules';

/**
 * Blueprint section 18. Every route is behind AdminGuard and runs in the caller's tenant. Meetings and channel
 * changes need no 2FA, because they are not sensitive in the way redirects or content are. Every write is audited.
 */
@Controller('admin')
@UseGuards(AdminGuard)
export class MessagingController {
  constructor(private readonly messaging: MessagingService) {}

  private actor(req: Request & { adminUser?: string }): string {
    return req.adminUser as string;
  }

  /* ---------------- Direct messages ---------------- */

  @Get('messages/people')
  people(@Req() req: Request & { adminUser?: string }) {
    return this.messaging.directory(requestTenant(req), this.actor(req));
  }

  @Post('messages')
  send(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const data = parse(directSendSchema, body);
    return this.messaging.sendDirect(requestTenant(req), this.actor(req), ip, data.to, data.body);
  }

  @Get('messages/inbox')
  inbox(@Req() req: Request & { adminUser?: string }) {
    return this.messaging.inbox(requestTenant(req), this.actor(req));
  }

  @Get('messages/thread/:username')
  thread(@Param('username') username: string, @Req() req: Request & { adminUser?: string }) {
    return this.messaging.thread(requestTenant(req), this.actor(req), parse(usernameSchema, username));
  }

  @Post('messages/:id/read')
  read(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.messaging.markRead(requestTenant(req), this.actor(req), ip, idParam(id));
  }

  /* ---------------- Team channels ---------------- */

  @Get('channels')
  channels(@Req() req: Request & { adminUser?: string }) {
    return this.messaging.listChannels(requestTenant(req), this.actor(req));
  }

  @Post('channels')
  createChannel(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.messaging.createChannel(requestTenant(req), this.actor(req), ip, parse(channelCreateSchema, body));
  }

  @Post('channels/:id/join')
  join(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.messaging.joinChannel(requestTenant(req), this.actor(req), ip, idParam(id));
  }

  @Post('channels/:id/leave')
  leave(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.messaging.leaveChannel(requestTenant(req), this.actor(req), ip, idParam(id));
  }

  @Get('channels/:id/messages')
  channelMessages(@Param('id') id: string, @Req() req: Request & { adminUser?: string }) {
    return this.messaging.channelMessages(requestTenant(req), this.actor(req), idParam(id));
  }

  @Post('channels/:id/messages')
  postChannelMessage(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const data = parse(bodyOnlySchema, body);
    return this.messaging.postChannelMessage(requestTenant(req), this.actor(req), ip, idParam(id), data.body);
  }

  /* ---------------- Project conversations and history ---------------- */

  @Get('projects/:id/conversations')
  conversation(@Param('id') id: string, @Req() req: Request & { adminUser?: string }) {
    return this.messaging.projectConversation(requestTenant(req), idParam(id));
  }

  @Post('projects/:id/conversations')
  postConversation(@Param('id') id: string, @Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const data = parse(bodyOnlySchema, body);
    return this.messaging.postProjectMessage(requestTenant(req), this.actor(req), ip, idParam(id), data.body);
  }

  @Get('projects/:id/history')
  history(@Param('id') id: string, @Req() req: Request & { adminUser?: string }) {
    return this.messaging.projectHistory(requestTenant(req), idParam(id));
  }

  /* ---------------- Meetings ---------------- */

  @Get('internal-meetings')
  meetings(@Req() req: Request & { adminUser?: string }) {
    return this.messaging.listMeetings(requestTenant(req), this.actor(req));
  }

  @Post('internal-meetings')
  createMeeting(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.messaging.createMeeting(requestTenant(req), this.actor(req), ip, parse(meetingCreateSchema, body));
  }

  @Post('internal-meetings/:id/cancel')
  cancelMeeting(@Param('id') id: string, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    return this.messaging.cancelMeeting(requestTenant(req), this.actor(req), ip, idParam(id));
  }

  /* ---------------- Activity feed and preferences ---------------- */

  @Get('activity-feed')
  feed(@Req() req: Request & { adminUser?: string }) {
    return this.messaging.activityFeed(requestTenant(req), this.actor(req));
  }

  @Get('notification-preferences')
  preferences(@Req() req: Request & { adminUser?: string }) {
    return this.messaging.getPreferences(this.actor(req));
  }

  @Put('notification-preferences')
  setPreferences(@Body() body: unknown, @Req() req: Request & { adminUser?: string }, @Ip() ip: string) {
    const data = parse(preferencesSchema, body);
    return this.messaging.setPreferences(this.actor(req), ip, data.preferences.map((p) => ({ kind: p.kind, inApp: p.inApp, email: p.email })));
  }
}
