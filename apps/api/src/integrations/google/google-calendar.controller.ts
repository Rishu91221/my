import { Body, Controller, Get, Ip, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AdminGuard } from '../../auth/admin.guard';
import { AuditService } from '../../common/audit.service';
import { parse } from '../../common/validate';
import { GoogleCalendarService } from './google-calendar.service';

const eventSchema = z.object({
  calendarId: z.string().min(3).max(254),
  title: z.string().min(2).max(200),
  startIso: z.string().datetime({ offset: true }),
  endIso: z.string().datetime({ offset: true }),
  description: z.string().max(8000).optional(),
  location: z.string().max(300).optional(),
  attendees: z.array(z.string().email()).max(20).optional(),
  sendInvites: z.boolean().default(false),
});

@Controller('admin/integrations/google/calendar')
@UseGuards(AdminGuard)
export class GoogleCalendarController {
  constructor(private readonly calendar: GoogleCalendarService, private readonly audit: AuditService) {}

  @Get('busy')
  busy(@Query('calendar') calendar = '', @Query('from') from = '', @Query('to') to = '') {
    return this.calendar.busy(calendar, new Date(from), new Date(to));
  }

  @Post('events')
  async create(@Body() body: unknown, @Ip() ip: string, @Req() req: Request & { adminUser?: string }) {
    const input = parse(eventSchema, body);
    const created = await this.calendar.createEvent(
      input.calendarId,
      {
        title: input.title,
        start: new Date(input.startIso),
        end: new Date(input.endIso),
        description: input.description,
        location: input.location,
        attendees: input.attendees,
      },
      input.sendInvites,
    );
    await this.audit.record(req.adminUser as string, `Created Google Calendar event ${created.id}`, ip);
    return created;
  }
}
