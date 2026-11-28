import { BadGatewayException, BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Interval } from '../common.rules';
import { GoogleAuthService } from './google-auth.service';
import {
  buildEventBody,
  buildFreeBusyBody,
  CALENDAR_SCOPE,
  classifyFailure,
  conflictingEventIds,
  EventInput,
  EventListItem,
  isValidGoogleEventId,
  isWindowFree,
  parseFreeBusy,
} from './google-calendar.rules';

const TIMEOUT_MS = 10_000;
const EVENTS = 'https://www.googleapis.com/calendar/v3/calendars';
const MAX_LIST_PAGES = 10;

/** A non-2xx answer from Google, keeping the status so callers can act on it. Still a 502 to the client. */
export class GoogleHttpException extends BadGatewayException {
  constructor(readonly googleStatus: number) {
    super(`Google Calendar returned HTTP ${googleStatus}`);
  }
}

/**
 * Reads busy time and writes events in Google Calendar. With GOOGLE_CALENDAR_IMPERSONATE set, the service
 * account acts as that Workspace user (domain-wide delegation). Otherwise it uses calendars shared with it.
 */
@Injectable()
export class GoogleCalendarService {
  constructor(private readonly auth: GoogleAuthService) {}

  private subject(): string | undefined {
    return process.env.GOOGLE_CALENDAR_IMPERSONATE || undefined;
  }

  private requireConfigured(): void {
    if (!process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL) throw new ServiceUnavailableException('Google Calendar is not configured');
  }

  private async call(method: 'GET' | 'POST' | 'PUT', url: string, body?: Record<string, unknown>): Promise<unknown> {
    const token = await this.auth.accessToken(CALENDAR_SCOPE, this.subject());
    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new BadGatewayException('Could not reach Google Calendar');
    }
    if (!res.ok) throw new GoogleHttpException(res.status);
    return res.json();
  }

  private eventsUrl(calendarId: string): string {
    return `${EVENTS}/${encodeURIComponent(calendarId)}/events`;
  }

  async busy(calendarId: string, start: Date, end: Date): Promise<Interval[]> {
    this.requireConfigured();
    const body = buildFreeBusyBody(calendarId, start, end);
    if (!body.ok) throw new BadRequestException(body.error);
    const parsed = parseFreeBusy(await this.call('POST', 'https://www.googleapis.com/calendar/v3/freeBusy', body.value), calendarId);
    if (!parsed.ok) throw new BadGatewayException(parsed.error);
    return parsed.value;
  }

  /** Every event in the window, following Google's paging. Needs read access to the event details. */
  async listEvents(calendarId: string, start: Date, end: Date): Promise<EventListItem[]> {
    this.requireConfigured();
    const items: EventListItem[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < MAX_LIST_PAGES; page += 1) {
      const params = new URLSearchParams({
        timeMin: start.toISOString(),
        timeMax: end.toISOString(),
        singleEvents: 'true',
        showDeleted: 'false',
        maxResults: '250',
      });
      if (pageToken) params.set('pageToken', pageToken);
      const json = (await this.call('GET', `${this.eventsUrl(calendarId)}?${params.toString()}`)) as {
        items?: unknown;
        nextPageToken?: unknown;
      };
      if (Array.isArray(json.items)) items.push(...(json.items as EventListItem[]));
      if (typeof json.nextPageToken !== 'string') return items;
      pageToken = json.nextPageToken;
    }
    throw new BadGatewayException('The calendar has too many events in that window to check');
  }

  /** The event with this id, or null when Google reports it missing (404 or 410). */
  async findEvent(calendarId: string, eventId: string): Promise<{ id: string; htmlLink: string } | null> {
    try {
      return await this.writeResult(
        await this.call('GET', `${this.eventsUrl(calendarId)}/${encodeURIComponent(eventId)}`),
        eventId,
      );
    } catch (err) {
      if (err instanceof GoogleHttpException && classifyFailure(err.googleStatus) === 'missing') return null;
      throw err;
    }
  }

  private async ensureFree(calendarId: string, start: Date, end: Date, ownId = ''): Promise<void> {
    const items = await this.listEvents(calendarId, start, end);
    if (conflictingEventIds(items, start, end, ownId).length > 0) {
      throw new BadRequestException('The calendar is busy in that window');
    }
  }

  private writeResult(json: unknown, fallbackId: string): { id: string; htmlLink: string } {
    const body = json as { id?: unknown; htmlLink?: unknown };
    const id = typeof body.id === 'string' ? body.id : fallbackId;
    if (typeof body.id !== 'string' && fallbackId === '') throw new BadGatewayException('Google Calendar did not return an event id');
    return { id, htmlLink: typeof body.htmlLink === 'string' ? body.htmlLink : '' };
  }

  /**
   * Makes the calendar hold this event, and can be repeated safely:
   *   - If the event exists, it is updated after checking that its new window does not clash with other events.
   *   - If it does not exist, it is created with the caller's id after the same check.
   *   - If the create answers 409 (created by an earlier attempt whose response was lost), it is updated instead.
   * A busy window throws BadRequest and changes nothing.
   */
  async upsertEvent(calendarId: string, input: EventInput & { id: string }, sendInvites: boolean): Promise<{ id: string; htmlLink: string }> {
    this.requireConfigured();
    if (!isValidGoogleEventId(input.id)) throw new BadRequestException('Invalid calendar event id');
    const body = buildEventBody(input);
    if (!body.ok) throw new BadRequestException(body.error);
    const query = `sendUpdates=${sendInvites ? 'all' : 'none'}`;
    const eventUrl = `${this.eventsUrl(calendarId)}/${encodeURIComponent(input.id)}?${query}`;

    const existing = await this.findEvent(calendarId, input.id);
    if (existing) {
      await this.ensureFree(calendarId, input.start, input.end, input.id);
      return this.writeResult(await this.call('PUT', eventUrl, body.value), input.id);
    }

    await this.ensureFree(calendarId, input.start, input.end);
    try {
      return this.writeResult(await this.call('POST', `${this.eventsUrl(calendarId)}?${query}`, { ...body.value, id: input.id }), input.id);
    } catch (err) {
      if (err instanceof GoogleHttpException && classifyFailure(err.googleStatus) === 'exists') {
        return this.writeResult(await this.call('PUT', eventUrl, body.value), input.id);
      }
      throw err;
    }
  }

  /** Creates an event without a caller-chosen id. Callers that need repeatable writes use upsertEvent. */
  async createEvent(calendarId: string, input: EventInput, sendInvites: boolean): Promise<{ id: string; htmlLink: string }> {
    if (input.id) return this.upsertEvent(calendarId, input as EventInput & { id: string }, sendInvites);
    this.requireConfigured();
    const body = buildEventBody(input);
    if (!body.ok) throw new BadRequestException(body.error);
    await this.ensureFree(calendarId, input.start, input.end);
    const url = `${this.eventsUrl(calendarId)}?sendUpdates=${sendInvites ? 'all' : 'none'}`;
    return this.writeResult(await this.call('POST', url, body.value), '');
  }
}
