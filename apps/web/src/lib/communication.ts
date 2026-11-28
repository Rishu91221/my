/**
 * Pure helpers for the communication screen (blueprint section 18). No React, no fetch, so they can be checked
 * with node --experimental-strip-types. The limits mirror apps/api/src/messaging/messaging.rules.ts.
 */

export const COMMUNICATION_TABS = ['messages', 'channels', 'meetings', 'activity', 'preferences'] as const;
export type CommunicationTab = (typeof COMMUNICATION_TABS)[number];

export const TAB_LABELS: Record<CommunicationTab, string> = {
  messages: 'Messages',
  channels: 'Channels',
  meetings: 'Meetings',
  activity: 'Activity',
  preferences: 'Preferences',
};

export function isCommunicationTab(value: string | null | undefined): value is CommunicationTab {
  return (COMMUNICATION_TABS as readonly string[]).includes(value ?? '');
}

/** Moves to the next or previous tab, wrapping at the ends. Used by arrow-key navigation on the tab list. */
export function nextTab(current: CommunicationTab, key: string): CommunicationTab {
  const i = COMMUNICATION_TABS.indexOf(current);
  if (key === 'ArrowRight') return COMMUNICATION_TABS[(i + 1) % COMMUNICATION_TABS.length];
  if (key === 'ArrowLeft') return COMMUNICATION_TABS[(i - 1 + COMMUNICATION_TABS.length) % COMMUNICATION_TABS.length];
  if (key === 'Home') return COMMUNICATION_TABS[0];
  if (key === 'End') return COMMUNICATION_TABS[COMMUNICATION_TABS.length - 1];
  return current;
}

export const MESSAGE_LIMIT = 4000;
export const POLL_MS = 30_000;
export const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120, 180, 240] as const;

/** Characters left for a message, counted in code points so emoji count once. Negative means over the limit. */
export function charsLeft(body: string): number {
  return MESSAGE_LIMIT - [...body].length;
}

/** Why a message cannot be sent yet, or null when it can. The API checks again. */
export function messageProblem(body: string, to: string, me: string): string | null {
  if (!to) return 'Choose who to message';
  if (to === me) return 'You cannot message yourself';
  if (body.trim().length === 0) return 'Write a message first';
  if (charsLeft(body) < 0) return `Use ${MESSAGE_LIMIT} characters or fewer`;
  return null;
}

/** Attendee text box to a clean list. Accepts commas, spaces or new lines, keeps the first of each name. */
export function parseUsernames(raw: string): string[] {
  const seen = new Set<string>();
  for (const part of raw.split(/[\s,;]+/)) {
    const name = part.trim();
    if (name) seen.add(name);
  }
  return [...seen];
}

/** Converts a datetime-local value (local time, no zone) to an ISO string. Null when it cannot be read. */
export function localToIso(local: string): string | null {
  if (!local) return null;
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** A video link is optional. When present it must be an https address with a host name. */
export function isHttpsLink(raw: string): boolean {
  if (!raw.trim()) return true;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.');
  } catch {
    return false;
  }
}

export type MeetingForm = {
  title: string;
  startsAtLocal: string;
  durationMinutes: number;
  attendees: string;
  videoUrl: string;
};

/** Client-side check for the meeting form. The API repeats it and also checks for overlaps. Null when it is fine. */
export function meetingProblem(form: MeetingForm, nowMs: number): string | null {
  if (form.title.trim().length < 2) return 'Give the meeting a title of at least 2 characters';
  const iso = localToIso(form.startsAtLocal);
  if (!iso) return 'Choose a valid start date and time';
  if (Date.parse(iso) <= nowMs) return 'The start time must be in the future';
  if (!(DURATION_OPTIONS as readonly number[]).includes(form.durationMinutes)) return 'Choose a duration';
  if (parseUsernames(form.attendees).length > 20) return 'A meeting can have at most 20 attendees';
  if (!isHttpsLink(form.videoUrl)) return 'The video link must start with https:// and include a real host name';
  return null;
}

/** Slug rule for channels: lowercase letters and digits joined by single dashes. */
export function channelSlugProblem(slug: string): string | null {
  if (slug.length < 2 || slug.length > 40) return 'The slug must be 2 to 40 characters';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return 'Use lowercase letters and digits, joined by single dashes';
  return null;
}

export function feedKindLabel(kind: string): string {
  const labels: Record<string, string> = {
    message: 'Message',
    channel: 'Channel',
    project_message: 'Project',
    meeting: 'Meeting',
    notification: 'Notification',
  };
  return labels[kind] ?? 'Update';
}

export const PREFERENCE_LABELS: Record<string, string> = {
  direct_message: 'Direct messages',
  channel_message: 'Channel posts',
  project_message: 'Project conversation posts',
  meeting_invite: 'Meeting invitations',
  meeting_cancelled: 'Meeting cancellations',
  mention: 'Mentions',
};

/** Newest first by an ISO timestamp. Items with a bad date sort last. */
export function sortNewest<T extends { at: string }>(items: T[]): T[] {
  const time = (v: string) => {
    const t = Date.parse(v);
    return Number.isNaN(t) ? -Infinity : t;
  };
  return [...items].sort((a, b) => time(b.at) - time(a.at));
}

export function unreadLabel(count: number): string {
  if (count <= 0) return 'No unread messages';
  return count === 1 ? '1 unread message' : `${count} unread messages`;
}

/** Date and time for display, or the raw value when it cannot be read. */
export function formatWhen(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Whether a meeting can be cancelled by this admin: only the organizer, and only while it is still scheduled. */
export function canCancel(meeting: { organizerUsername: string; status: string }, me: string): boolean {
  return meeting.status === 'scheduled' && meeting.organizerUsername === me;
}
