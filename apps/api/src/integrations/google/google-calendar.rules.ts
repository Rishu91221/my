/** Google Calendar rules (blueprint section 18 and 21). Pure. */
import { checkWindow, EMAIL, fail, Interval, ok, Result } from '../common.rules';

export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar';
export const MAX_FREEBUSY_DAYS = 31;
export const MAX_ATTENDEES = 20;
export const MAX_EVENT_HOURS = 8;
export const BUSINESS_TZ = 'Asia/Kolkata';

/** Asks which parts of one calendar are busy in the window. */
export function buildFreeBusyBody(calendarId: string, start: Date, end: Date): Result<Record<string, unknown>> {
  if (!/^[^\s]{3,254}$/.test(calendarId)) return fail('Calendar id is not valid');
  const window = checkWindow(start, end, MAX_FREEBUSY_DAYS);
  if (!window.ok) return window;
  return ok({ timeMin: start.toISOString(), timeMax: end.toISOString(), timeZone: BUSINESS_TZ, items: [{ id: calendarId }] });
}

/** Reads the busy periods for one calendar. A calendar Google reports as inaccessible is an error, not empty. */
export function parseFreeBusy(json: unknown, calendarId: string): Result<Interval[]> {
  const calendars = (json as { calendars?: Record<string, { busy?: unknown[]; errors?: unknown[] }> } | null)?.calendars;
  const cal = calendars?.[calendarId];
  if (!cal) return fail('Calendar was not in the response');
  if (cal.errors && cal.errors.length > 0) return fail('The calendar is not shared with the service account');
  const out: Interval[] = [];
  for (const b of cal.busy ?? []) {
    const { start, end } = b as { start?: unknown; end?: unknown };
    const s = new Date(String(start));
    const e = new Date(String(end));
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e <= s) return fail('A busy period was not valid');
    out.push({ start: s, end: e });
  }
  return ok(out);
}

/** True when nothing in `busy` overlaps the window. Touching at an edge is not an overlap. */
export function isWindowFree(busy: Interval[], start: Date, end: Date): boolean {
  return !busy.some((b) => b.start.getTime() < end.getTime() && start.getTime() < b.end.getTime());
}

export type EventInput = { id?: string; title: string; start: Date; end: Date; description?: string; location?: string; attendees?: string[] };

export function buildEventBody(input: EventInput): Result<Record<string, unknown>> {
  const title = input.title.trim();
  if (title.length < 2 || title.length > 200) return fail('Title must be 2 to 200 characters');
  const window = checkWindow(input.start, input.end, MAX_EVENT_HOURS / 24);
  if (!window.ok) return fail('An event must end after it starts and last at most 8 hours');
  const attendees = input.attendees ?? [];
  if (attendees.length > MAX_ATTENDEES) return fail(`At most ${MAX_ATTENDEES} attendees`);
  if (attendees.some((a) => !EMAIL.test(a))) return fail('Every attendee must be an email address');
  return ok({
    summary: title,
    description: input.description?.slice(0, 8000),
    location: input.location?.slice(0, 300),
    start: { dateTime: input.start.toISOString(), timeZone: BUSINESS_TZ },
    end: { dateTime: input.end.toISOString(), timeZone: BUSINESS_TZ },
    attendees: attendees.map((email) => ({ email })),
  });
}

/** Google accepts 5 to 1024 characters from the base32hex alphabet: lower-case a to v and 0 to 9. */
export const EVENT_ID_PATTERN = /^[a-v0-9]{5,1024}$/;
export function isValidGoogleEventId(id: string): boolean {
  return EVENT_ID_PATTERN.test(id);
}

export type EventListItem = {
  id?: unknown;
  status?: unknown;
  start?: { dateTime?: unknown; date?: unknown };
  end?: { dateTime?: unknown; date?: unknown };
};

/** Business calendar offset. Asia/Kolkata has no daylight saving, so a fixed +05:30 is exact. */
const BUSINESS_OFFSET = '+05:30';

/**
 * Event ids that overlap the window, ignoring the meeting's own event and cancelled events. All-day events
 * block the whole business day they fall on, so a timed meeting cannot be booked over them.
 */
export function conflictingEventIds(items: EventListItem[], start: Date, end: Date, ownId: string): string[] {
  const out: string[] = [];
  for (const item of items) {
    if (typeof item.id !== 'string' || item.id === ownId || item.status === 'cancelled') continue;
    let from = NaN;
    let to = NaN;
    if (typeof item.start?.dateTime === 'string' && typeof item.end?.dateTime === 'string') {
      from = Date.parse(item.start.dateTime);
      to = Date.parse(item.end.dateTime);
    } else if (typeof item.start?.date === 'string') {
      from = Date.parse(`${item.start.date}T00:00:00${BUSINESS_OFFSET}`);
      to = from + 24 * 60 * 60 * 1000;
    }
    if (!Number.isFinite(from) || !Number.isFinite(to)) continue;
    if (from < end.getTime() && to > start.getTime()) out.push(item.id);
  }
  return out;
}

export type FailureKind = 'missing' | 'exists' | 'transient' | 'refused';

/** What an HTTP status from Google means for the sync. 404 and 410 mean the event is absent; 409 means it already exists. */
export function classifyFailure(status: number): FailureKind {
  if (status === 404 || status === 410) return 'missing';
  if (status === 409) return 'exists';
  if (status === 429 || status >= 500) return 'transient';
  return 'refused';
}

