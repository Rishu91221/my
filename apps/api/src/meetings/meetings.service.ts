import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { meetings } from '../db/schema';
import { GoogleCalendarService } from '../integrations/google/google-calendar.service';
import { logLine } from '../infra/monitoring/monitoring.rules';
import { calendarEventId, joinAttendees, shouldAutoRetry, validateMeetingWindow, CalendarState } from './meetings.rules';

export type MeetingInput = {
  title: string;
  start: Date;
  end: Date;
  location?: string;
  description?: string;
  attendees?: string[];
  contactId?: number;
};

export type MeetingPatch = {
  title?: string;
  start?: Date;
  end?: Date;
  location?: string | null;
  description?: string | null;
  attendees?: string[] | null;
};

type MeetingRow = typeof meetings.$inferSelect;
const SWEEP_BATCH = 20;
const ERROR_MAX = 300;

function errorText(err: unknown): string {
  return (err instanceof Error ? err.message : 'Calendar sync failed').slice(0, ERROR_MAX);
}

/**
 * Meetings and their calendar events. The order is the fix for orphaned events:
 *   1. The meeting row is saved first, with its event id already chosen, and the state is "pending".
 *   2. The event is written with that id (created, or updated if it exists).
 *   3. The state becomes "synced".
 * A failure leaves the state "failed" with the reason. A busy window, an edit, a manual retry or the background
 * sweeper can run the sync again, and the fixed id means a repeat never duplicates the event.
 */
@Injectable()
export class MeetingsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly calendar: GoogleCalendarService,
    private readonly audit: AuditService,
  ) {}

  list(tenantId: string) {
    return this.db
      .select()
      .from(meetings)
      .where(eq(meetings.tenantId, tenantId))
      .orderBy(desc(meetings.startsAt))
      .limit(200);
  }

  private async load(tenantId: string, id: number): Promise<MeetingRow> {
    const [row] = await this.db
      .select()
      .from(meetings)
      .where(and(eq(meetings.id, id), eq(meetings.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new NotFoundException('Meeting not found');
    return row;
  }

  async create(tenantId: string, input: MeetingInput, calendarId: string | undefined, sendInvites: boolean, actor: string, ip: string): Promise<MeetingRow> {
    await this.audit.record(actor, 'Scheduled a meeting', ip, this.db, undefined, tenantId);
    const [row] = await this.db
      .insert(meetings)
      .values({
        tenantId,
        title: input.title,
        startsAt: input.start,
        endsAt: input.end,
        location: input.location ?? null,
        description: input.description ?? null,
        attendees: joinAttendees(input.attendees),
        contactId: input.contactId ?? null,
        calendarId: calendarId ?? null,
        calendarSyncState: calendarId ? 'pending' : 'none',
        calendarAttempts: 0,
        googleEventId: calendarId ? calendarEventId(randomBytes(16)) : null,
        sendInvites,
        createdBy: actor,
      })
      .returning();
    if (!calendarId) return row;
    return this.sync(row, actor, ip);
  }

  /** Changes a meeting. Times are checked again, and a meeting already in the calendar is updated there. */
  async update(tenantId: string, id: number, patch: MeetingPatch, actor: string, ip: string): Promise<MeetingRow> {
    const existing = await this.load(tenantId, id);
    const start = patch.start ?? existing.startsAt;
    const end = patch.end ?? existing.endsAt;
    if (patch.start || patch.end) {
      const problem = validateMeetingWindow(start, end, new Date());
      if (problem) throw new BadRequestException(problem);
    }
    await this.audit.record(actor, `Changed meeting ${id}`, ip, this.db, undefined, tenantId);
    const [row] = await this.db
      .update(meetings)
      .set({
        title: patch.title ?? existing.title,
        startsAt: start,
        endsAt: end,
        location: patch.location !== undefined ? patch.location : existing.location,
        description: patch.description !== undefined ? patch.description : existing.description,
        attendees: patch.attendees !== undefined ? joinAttendees(patch.attendees ?? undefined) : existing.attendees,
        calendarSyncState: existing.calendarId ? 'pending' : 'none',
        calendarAttempts: 0,
        calendarError: null,
      })
      .where(and(eq(meetings.id, id), eq(meetings.tenantId, tenantId)))
      .returning();
    if (!row.calendarId) return row;
    return this.sync(row, actor, ip);
  }

  /** Adds a calendar event to a meeting that has none, or retries one that failed. */
  async attachCalendar(tenantId: string, id: number, requestedCalendarId: string | undefined, sendInvites: boolean, actor: string, ip: string): Promise<MeetingRow> {
    const existing = await this.load(tenantId, id);
    if (existing.calendarSyncState === 'synced') throw new BadRequestException('This meeting is already in the calendar');
    const calendarId = existing.calendarId ?? requestedCalendarId;
    if (!calendarId) throw new BadRequestException('Choose a calendar for this meeting');
    await this.audit.record(actor, `Added meeting ${id} to the calendar`, ip, this.db, undefined, tenantId);
    const [pending] = await this.db
      .update(meetings)
      .set({
        calendarId,
        googleEventId: existing.googleEventId ?? calendarEventId(randomBytes(16)),
        calendarSyncState: 'pending',
        sendInvites,
      })
      .where(and(eq(meetings.id, id), eq(meetings.tenantId, tenantId)))
      .returning();
    return this.sync(pending, actor, ip);
  }

  /** Runs the calendar write for one meeting. Each attempt is counted and recorded, and a failure is kept. */
  private async sync(row: MeetingRow, actor: string, ip: string): Promise<MeetingRow> {
    if (!row.calendarId || !row.googleEventId) throw new BadRequestException('Meeting has no calendar event id');
    await this.audit.record(actor, `Calendar sync attempt for meeting ${row.id}`, ip, this.db, undefined, row.tenantId);
    await this.db
      .update(meetings)
      .set({ calendarAttempts: row.calendarAttempts + 1, calendarAttemptedAt: new Date() })
      .where(and(eq(meetings.id, row.id), eq(meetings.tenantId, row.tenantId)));
    try {
      await this.calendar.upsertEvent(
        row.calendarId,
        {
          id: row.googleEventId,
          title: row.title,
          start: row.startsAt,
          end: row.endsAt,
          description: row.description ?? undefined,
          location: row.location ?? undefined,
          attendees: row.attendees ? row.attendees.split(',') : undefined,
        },
        row.sendInvites,
      );
    } catch (err) {
      await this.db
        .update(meetings)
        .set({ calendarSyncState: 'failed', calendarError: errorText(err) })
        .where(and(eq(meetings.id, row.id), eq(meetings.tenantId, row.tenantId)));
      throw err;
    }
    const [done] = await this.db
      .update(meetings)
      .set({ calendarSyncState: 'synced', calendarError: null })
      .where(and(eq(meetings.id, row.id), eq(meetings.tenantId, row.tenantId)))
      .returning();
    return done;
  }

  /**
   * Called by the worker. This is the one deliberately cross-tenant query: a system sweep over every tenant's
   * pending meetings. Each retry then writes with the meeting's own tenant (sync uses row.tenantId), so no
   * tenant's row is changed under another tenant's name. A failure is logged with the meeting id only.
   */
  async syncPending(now: Date = new Date()): Promise<number> {
    const candidates = await this.db
      .select()
      .from(meetings)
      .where(inArray(meetings.calendarSyncState, ['pending', 'failed']))
      .orderBy(asc(meetings.id))
      .limit(SWEEP_BATCH * 3);
    let attempted = 0;
    for (const row of candidates) {
      if (attempted >= SWEEP_BATCH) break;
      const due = shouldAutoRetry({
        state: row.calendarSyncState as CalendarState,
        attempts: row.calendarAttempts,
        attemptedAt: row.calendarAttemptedAt,
        createdAt: row.createdAt,
        now,
      });
      if (!due) continue;
      attempted += 1;
      try {
        await this.sync(row, 'system', 'internal');
      } catch {
        console.error(logLine({ level: 'warn', message: 'calendar sync retry failed', meetingId: row.id }, new Date()));
      }
    }
    return attempted;
  }
}
