/**
 * Meeting scheduling rules (blueprint section 18). Pure: no I/O and no framework imports.
 */
export const MAX_MEETING_MINUTES = 8 * 60;
export const MIN_MEETING_MINUTES = 5;
export const MAX_ATTENDEES = 20;

/** Returns the reason a meeting window is not allowed, or null when it is. */
export function validateMeetingWindow(start: Date, end: Date, now: Date): string | null {
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 'Start and end must be valid times';
  if (end.getTime() <= start.getTime()) return 'The meeting must end after it starts';
  const minutes = (end.getTime() - start.getTime()) / 60000;
  if (minutes < MIN_MEETING_MINUTES) return `A meeting must last at least ${MIN_MEETING_MINUTES} minutes`;
  if (minutes > MAX_MEETING_MINUTES) return `A meeting cannot last longer than ${MAX_MEETING_MINUTES / 60} hours`;
  if (start.getTime() < now.getTime() - 5 * 60000) return 'A meeting cannot be scheduled in the past';
  return null;
}

/** Attendees are stored as one comma-separated text value, lower-cased and without duplicates. */
export function joinAttendees(emails: string[] | undefined): string | null {
  if (!emails || emails.length === 0) return null;
  const unique = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  return unique.length === 0 ? null : unique.join(',');
}

const BASE32HEX = '0123456789abcdefghijklmnopqrstuv';

/**
 * A Google Calendar event id chosen before the event exists, so a failed or repeated create can be matched
 * to the same meeting. Google accepts base32hex characters (0-9, a-v). 16 random bytes give 26 characters.
 */
export function calendarEventId(randomBytesValue: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of randomBytesValue) {
    value = ((value << 8) | byte) & 0xffffff;
    bits += 8;
    while (bits >= 5) {
      out += BASE32HEX[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32HEX[(value << (5 - bits)) & 31];
  return out;
}

/** The calendar sync states a meeting can be in. */
export const CALENDAR_STATES = ['none', 'pending', 'synced', 'failed'] as const;
export type CalendarState = (typeof CALENDAR_STATES)[number];

/** Automatic retries stop after this many attempts. After that an admin edits the meeting or retries by hand. */
export const MAX_AUTO_ATTEMPTS = 5;
/** A pending meeting younger than this may still be in its first request, so the sweeper leaves it alone. */
export const PENDING_GRACE_MS = 2 * 60_000;
/** The longest wait between automatic attempts for a failed meeting. */
export const RETRY_CAP_MS = 60 * 60_000;

export function retryDelayMs(attempts: number): number {
  return Math.min(RETRY_CAP_MS, 2 ** Math.max(0, attempts) * 60_000);
}

/**
 * Whether the background sweeper should try this meeting now. A pending meeting that was never attempted is
 * retried once it is past the grace period, measured from its creation. A failed meeting waits longer after
 * each attempt, up to the cap, and never more than MAX_AUTO_ATTEMPTS times.
 */
export function shouldAutoRetry(m: {
  state: 'none' | 'pending' | 'synced' | 'failed';
  attempts: number;
  attemptedAt: Date | null;
  createdAt: Date;
  now: Date;
}): boolean {
  if (m.state !== 'pending' && m.state !== 'failed') return false;
  if (m.attempts >= MAX_AUTO_ATTEMPTS) return false;
  if (m.attemptedAt === null) {
    return m.state === 'pending' && m.now.getTime() - m.createdAt.getTime() >= PENDING_GRACE_MS;
  }
  const age = m.now.getTime() - m.attemptedAt.getTime();
  return m.state === 'pending' ? age >= PENDING_GRACE_MS : age >= retryDelayMs(m.attempts);
}

