/** Microsoft Graph rules (blueprint section 21, Microsoft 365 calendars). Pure. */
import { checkWindow, EMAIL, fail, GUID, Interval, ok, Result } from '../common.rules';

export const GRAPH_SCOPE = 'https://graph.microsoft.com/.default';
export const GRAPH_BASE = 'https://graph.microsoft.com/v1.0';
export const MAX_VIEW_DAYS = 31;

const TENANT = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[a-z0-9-]+\.onmicrosoft\.com|[a-z0-9-]+(\.[a-z0-9-]+)+)$/i;

export function tokenUrl(tenantId: string): Result<string> {
  if (!TENANT.test(tenantId)) return fail('Tenant id must be a GUID or a domain name');
  return ok(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`);
}

/** Client-credentials form for an app-only token. */
export function buildTokenForm(clientId: string, clientSecret: string): URLSearchParams {
  return new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret, scope: GRAPH_SCOPE });
}

export function parseGraphToken(json: unknown, nowSec: number): { accessToken: string; expiresAtSec: number } {
  const { access_token, expires_in } = (json ?? {}) as { access_token?: unknown; expires_in?: unknown };
  if (typeof access_token !== 'string' || access_token.length < 10) throw new Error('Token response has no access token');
  if (typeof expires_in !== 'number' || expires_in <= 0) throw new Error('Token response has no lifetime');
  return { accessToken: access_token, expiresAtSec: nowSec + expires_in };
}

/** The calendarView URL for one user. The user must be a GUID or an email address. */
export function calendarViewUrl(userId: string, start: Date, end: Date): Result<string> {
  if (!GUID.test(userId) && !EMAIL.test(userId)) return fail('User must be an id or an email address');
  const window = checkWindow(start, end, MAX_VIEW_DAYS);
  if (!window.ok) return window;
  // Graph's documented form: $select and $top are literal, the date values are encoded.
  const query = `startDateTime=${encodeURIComponent(start.toISOString())}&endDateTime=${encodeURIComponent(end.toISOString())}&$select=start,end,showAs,isCancelled&$top=200`;
  return ok(`${GRAPH_BASE}/users/${encodeURIComponent(userId)}/calendarView?${query}`);
}

/** Graph returns local times with 7 digit fractions and a timeZone. Only UTC is accepted, since the service asks for it. */
export function parseGraphDateTime(v: unknown): Date | null {
  const { dateTime, timeZone } = (v ?? {}) as { dateTime?: unknown; timeZone?: unknown };
  if (timeZone !== 'UTC' || typeof dateTime !== 'string') return null;
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(\.\d+)?$/.exec(dateTime);
  if (!m) return null;
  const d = new Date(`${m[1]}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Busy periods from a calendarView. Cancelled items and free time are skipped. */
export function parseCalendarView(json: unknown): Result<Interval[]> {
  const value = (json as { value?: unknown } | null)?.value;
  if (!Array.isArray(value)) return fail('Calendar view was not a list');
  const out: Interval[] = [];
  for (const item of value as Array<Record<string, unknown>>) {
    if (item.isCancelled === true || item.showAs === 'free') continue;
    const start = parseGraphDateTime(item.start);
    const end = parseGraphDateTime(item.end);
    if (!start || !end || end <= start) return fail('A calendar item had no valid UTC time');
    out.push({ start, end });
  }
  return ok(out);
}
