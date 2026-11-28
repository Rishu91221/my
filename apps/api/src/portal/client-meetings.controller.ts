import { Controller, Get, Inject, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { and, asc, eq, gte } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { meetings } from '../db/schema';
import type { ClientIdentity } from './client-auth.service';
import { ClientGuard } from './client.guard';

/** Upcoming meetings for the signed-in client's company contact. Read-only. */
@Controller('portal/meetings')
@UseGuards(ClientGuard)
export class ClientMeetingsController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get()
  list(@Req() req: Request & { client?: ClientIdentity }) {
    const { contactId, tenantId } = req.client as ClientIdentity;
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    return this.db
      .select({
        id: meetings.id,
        title: meetings.title,
        startsAt: meetings.startsAt,
        endsAt: meetings.endsAt,
        location: meetings.location,
      })
      .from(meetings)
      .where(and(eq(meetings.contactId, contactId), eq(meetings.tenantId, tenantId), gte(meetings.endsAt, since)))
      .orderBy(asc(meetings.startsAt))
      .limit(100);
  }
}
