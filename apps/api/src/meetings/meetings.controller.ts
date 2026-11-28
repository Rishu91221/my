import { BadRequestException, Body, Controller, Get, Ip, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../auth/admin.guard';
import { AuthService } from '../auth/auth.service';
import { idParam, parse } from '../common/validate';
import { requestTenant } from '../common/request-tenant';
import { MAX_ATTENDEES, validateMeetingWindow } from './meetings.rules';
import { MeetingsService } from './meetings.service';

const stepUp = z.string().trim().min(6).max(10);
const calendarId = z.string().trim().min(3).max(254);

const createSchema = z.object({
  title: z.string().trim().min(2).max(200),
  startIso: z.string().datetime({ offset: true }),
  endIso: z.string().datetime({ offset: true }),
  location: z.string().trim().max(300).optional(),
  description: z.string().max(8000).optional(),
  attendees: z.array(z.string().trim().email()).max(MAX_ATTENDEES).optional(),
  contactId: z.number().int().positive().optional(),
  calendarId: calendarId.optional(),
  sendInvites: z.boolean().default(false),
  totpCode: stepUp,
});

const updateSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    startIso: z.string().datetime({ offset: true }).optional(),
    endIso: z.string().datetime({ offset: true }).optional(),
    location: z.string().trim().max(300).nullable().optional(),
    description: z.string().max(8000).nullable().optional(),
    attendees: z.array(z.string().trim().email()).max(MAX_ATTENDEES).nullable().optional(),
    totpCode: stepUp,
  })
  .refine((v) => (v.startIso === undefined) === (v.endIso === undefined), {
    message: 'Send both startIso and endIso when changing the time',
  });

const attachSchema = z.object({
  calendarId: calendarId.optional(),
  sendInvites: z.boolean().default(false),
  totpCode: stepUp,
});

@Controller('admin/meetings')
@UseGuards(AdminGuard)
export class MeetingsController {
  constructor(private readonly meetings: MeetingsService, private readonly auth: AuthService) {}

  @Get()
  list(@Req() req: Request & { adminUser?: string }) {
    return this.meetings.list(requestTenant(req));
  }

  /** Creating a meeting can send invitations to people outside the company, so it needs a fresh second factor. */
  @Post()
  async create(@Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const actor = req.adminUser as string;
    const input = parse(createSchema, body);
    await this.auth.requireStepUp(actor, input.totpCode);
    const start = new Date(input.startIso);
    const end = new Date(input.endIso);
    const problem = validateMeetingWindow(start, end, new Date());
    if (problem) throw new BadRequestException(problem);
    return this.meetings.create(
      requestTenant(req),
      { title: input.title, start, end, location: input.location, description: input.description, attendees: input.attendees, contactId: input.contactId },
      input.calendarId,
      input.sendInvites,
      actor,
      ip,
    );
  }

  /** Changes a meeting. This is how a meeting that failed on a busy window gets a new time. */
  @Patch(':id')
  async update(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const actor = req.adminUser as string;
    const meetingId = idParam(id);
    const input = parse(updateSchema, body);
    await this.auth.requireStepUp(actor, input.totpCode);
    return this.meetings.update(
      requestTenant(req),
      meetingId,
      {
        title: input.title,
        start: input.startIso ? new Date(input.startIso) : undefined,
        end: input.endIso ? new Date(input.endIso) : undefined,
        location: input.location,
        description: input.description,
        attendees: input.attendees,
      },
      actor,
      ip,
    );
  }

  /** Adds the meeting to a calendar, or retries after a failure. Safe to repeat. */
  @Post(':id/calendar')
  async attach(@Param('id') id: string, @Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const actor = req.adminUser as string;
    const meetingId = idParam(id);
    const input = parse(attachSchema, body);
    await this.auth.requireStepUp(actor, input.totpCode);
    return this.meetings.attachCalendar(requestTenant(req), meetingId, input.calendarId, input.sendInvites, actor, ip);
  }
}
