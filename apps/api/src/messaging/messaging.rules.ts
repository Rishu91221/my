/**
 * Internal messaging, team channels, meetings, activity feed and notification preferences (blueprint section 18).
 * Pure: no I/O and no database, so every rule here can be checked without Postgres.
 *
 * Client messaging lives in the portal and is not repeated here. Project conversations reuse the project_messages table.
 */
import { z } from 'zod';

export const MAX_BODY_LENGTH = 4000;
export const MIN_MEETING_MINUTES = 15;
export const MAX_MEETING_MINUTES = 240;
export const MAX_ATTENDEES = 20;
export const MAX_VIDEO_URL_LENGTH = 500;
export const FEED_LIMIT = 50;

/** Kinds a notification can belong to. Preferences are kept per kind. Keep in step with the migration CHECK. */
export const NOTIFICATION_KINDS = [
  'direct_message',
  'channel_message',
  'project_message',
  'meeting_invite',
  'meeting_cancelled',
  'mention',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const NOTIFICATION_CHANNELS = ['in_app', 'email'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const MEETING_STATUSES = ['scheduled', 'cancelled'] as const;
export type MeetingStatus = (typeof MEETING_STATUSES)[number];

/** Usernames are the admin login names: letters, digits, dot, dash and underscore. */
export const USERNAME_PATTERN = /^[A-Za-z0-9._-]{2,64}$/;
export const CHANNEL_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** C0 and C1 control characters, except tab, line feed and carriage return. */
const CONTROL_CHARS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/* ---------------- zod shapes (validated through parse() in the controller) ---------------- */

export const usernameSchema = z
  .string()
  .trim()
  .regex(USERNAME_PATTERN, 'Usernames are 2 to 64 letters, digits, dots, dashes or underscores');

/** Plain text only. Stored as text and rendered as text, so markup is shown as typed, never executed. */
export const plainTextSchema = z
  .string()
  .trim()
  .min(1, 'Message is empty')
  .max(MAX_BODY_LENGTH, `Use ${MAX_BODY_LENGTH} characters or fewer`)
  .refine((s) => !CONTROL_CHARS.test(s), 'Plain text only, without control characters');

export const directSendSchema = z.object({ to: usernameSchema, body: plainTextSchema });

export const channelCreateSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2, 'Slug is too short')
    .max(40, 'Slug is too long')
    .regex(CHANNEL_SLUG_PATTERN, 'Use lowercase letters and digits, joined by single dashes'),
  name: z.string().trim().min(2, 'Name is too short').max(80),
  description: z.string().trim().max(300).optional(),
});

export const bodyOnlySchema = z.object({ body: plainTextSchema });

export const meetingCreateSchema = z.object({
  title: z.string().trim().min(2).max(160),
  startsAt: z
    .string()
    .trim()
    .refine((s) => !Number.isNaN(Date.parse(s)), 'Start time must be a valid date and time'),
  durationMinutes: z.number().int().min(MIN_MEETING_MINUTES).max(MAX_MEETING_MINUTES),
  attendees: z.array(usernameSchema).max(MAX_ATTENDEES).optional(),
  projectId: z.number().int().positive().nullable().optional(),
  videoUrl: z.string().trim().max(MAX_VIDEO_URL_LENGTH).optional(),
});

export const preferencesSchema = z
  .object({
    preferences: z
      .array(z.object({ kind: z.enum(NOTIFICATION_KINDS), inApp: z.boolean(), email: z.boolean() }))
      .min(1)
      .max(NOTIFICATION_KINDS.length),
  })
  .refine((v) => new Set(v.preferences.map((p) => p.kind)).size === v.preferences.length, 'Each kind may appear only once');

/* ---------------- Threads ---------------- */

/** Same key whichever side asks, so both people find one thread. Usernames cannot contain a pipe. */
export function threadKeyFor(a: string, b: string): string {
  return [a, b].sort().join('|');
}

/* ---------------- Notification preferences ---------------- */

export type PreferenceMap = Partial<Record<NotificationKind, Partial<Record<NotificationChannel, boolean>>>>;
export type PreferenceRow = { kind: string; inApp: boolean; email: boolean };

/**
 * Whether a notification of this kind should go out on this channel. Anything not set is on, so a new
 * admin gets every notification until they turn one off.
 */
export function shouldNotify(prefs: PreferenceMap | null | undefined, kind: NotificationKind, channel: NotificationChannel): boolean {
  const value = prefs?.[kind]?.[channel];
  return typeof value === 'boolean' ? value : true;
}

/** Stored rows to a map. Rows with a kind this code does not know are ignored. */
export function preferenceMap(rows: PreferenceRow[]): PreferenceMap {
  const map: PreferenceMap = {};
  for (const row of rows) {
    const kind = (NOTIFICATION_KINDS as readonly string[]).find((k) => k === row.kind) as NotificationKind | undefined;
    if (!kind) continue;
    map[kind] = { in_app: row.inApp, email: row.email };
  }
  return map;
}

/** One entry per known kind, with defaults filled in, in the fixed kind order. */
export function fullPreferences(rows: PreferenceRow[]): Array<{ kind: NotificationKind; inApp: boolean; email: boolean }> {
  const map = preferenceMap(rows);
  return NOTIFICATION_KINDS.map((kind) => ({
    kind,
    inApp: shouldNotify(map, kind, 'in_app'),
    email: shouldNotify(map, kind, 'email'),
  }));
}

/* ---------------- Meetings ---------------- */

export type Span = { start: number; end: number };
export type BusyBlock = Span & { username: string };

export function spanOf(startMs: number, durationMinutes: number): Span {
  return { start: startMs, end: startMs + durationMinutes * 60_000 };
}

/** Half-open intervals: a meeting that ends at 10:00 does not clash with one that starts at 10:00. */
export function overlaps(a: Span, b: Span): boolean {
  return a.start < b.end && b.start < a.end;
}

/** Usernames in `people` who have a busy block overlapping the candidate. Sorted, no duplicates. */
export function findConflicts(candidate: Span, busy: BusyBlock[], people: string[]): string[] {
  const wanted = new Set(people);
  const hit = new Set<string>();
  for (const block of busy) {
    if (wanted.has(block.username) && overlaps(candidate, block)) hit.add(block.username);
  }
  return [...hit].sort();
}

/** Only https links are stored. Refuses javascript:, http:, credentials and hosts without a dot (such as localhost). */
export function checkVideoUrl(raw: string | undefined | null): Result<string | null> {
  if (raw === undefined || raw === null || raw === '') return { ok: true, value: null };
  if (raw.length > MAX_VIDEO_URL_LENGTH) return fail(`Video link is longer than ${MAX_VIDEO_URL_LENGTH} characters`);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return fail('Video link must be a full https address');
  }
  if (url.protocol !== 'https:') return fail('Video link must start with https://');
  if (url.username || url.password) return fail('Video link must not contain a username or password');
  if (!url.hostname.includes('.')) return fail('Video link needs a real host name');
  return { ok: true, value: raw };
}

export type MeetingPlan = {
  title: string;
  startMs: number;
  endMs: number;
  durationMinutes: number;
  organizer: string;
  participants: string[];
  projectId: number | null;
  videoUrl: string | null;
};

/**
 * Domain checks on a parsed meeting request: the start must be in the future, the attendee list is de-duplicated
 * with the organizer always included, and the video link must pass checkVideoUrl. Overlap with other meetings is
 * a database question and is checked in the service with findConflicts.
 */
export function planMeeting(
  input: z.infer<typeof meetingCreateSchema>,
  organizer: string,
  nowMs: number,
): Result<MeetingPlan> {
  const startMs = Date.parse(input.startsAt);
  if (!(startMs > nowMs)) return fail('Start time must be in the future');
  const others = [...new Set((input.attendees ?? []).filter((u) => u !== organizer))];
  if (others.length > MAX_ATTENDEES) return fail(`A meeting can have at most ${MAX_ATTENDEES} attendees`);
  const video = checkVideoUrl(input.videoUrl);
  if (!video.ok) return video;
  return {
    ok: true,
    value: {
      title: input.title,
      startMs,
      endMs: startMs + input.durationMinutes * 60_000,
      durationMinutes: input.durationMinutes,
      organizer,
      participants: [organizer, ...others],
      projectId: input.projectId ?? null,
      videoUrl: video.value,
    },
  };
}

/** Only the organizer may cancel. Attendees can see the meeting but cannot change it. */
export function canCancelMeeting(organizer: string, actor: string): boolean {
  return organizer === actor;
}

/* ---------------- Feeds and history ---------------- */

export type FeedKind = 'message' | 'channel' | 'project_message' | 'meeting' | 'notification';
export type FeedItem = { kind: FeedKind; id: string; at: string; title: string; detail: string | null };

/** Newest first, cut to the limit. Ties keep a stable order by id. */
export function newestFirst(items: FeedItem[], limit: number = FEED_LIMIT): FeedItem[] {
  const cap = Math.max(0, Math.min(limit, FEED_LIMIT));
  return [...items]
    .sort((x, y) => Date.parse(y.at) - Date.parse(x.at) || (x.id < y.id ? 1 : x.id > y.id ? -1 : 0))
    .slice(0, cap);
}

/** One line of text, cut at `max` characters with an ellipsis. Whitespace is collapsed so it reads as one line. */
export function excerpt(text: string, max = 140): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= max ? flat : `${flat.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}
