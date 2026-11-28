/**
 * Live chat (blueprint section 5: live chat, human sales handover). Pure rules: no I/O, no framework imports.
 * Replies are polled by the visitor's browser, so a message appears within a few seconds without a persistent connection.
 */
export const MAX_CHAT_MESSAGE = 2000;
export const CHAT_MESSAGES_PER_HOUR = 60;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

export type Result<T> = { ok: true; value: T } | { ok: false; problems: string[] };

export function validateChatMessage(raw: unknown): Result<string> {
  if (typeof raw !== 'string') return { ok: false, problems: ['Message must be text'] };
  const s = raw.trim();
  if (s.length === 0) return { ok: false, problems: ['Type a message before sending'] };
  if (s.length > MAX_CHAT_MESSAGE) return { ok: false, problems: [`Messages can be at most ${MAX_CHAT_MESSAGE} characters`] };
  if (CONTROL.test(s)) return { ok: false, problems: ['Message contains a control character'] };
  return { ok: true, value: s };
}

/** The message number a poll starts after. Anything malformed means "from the beginning". */
export function parseAfter(raw: string | undefined): number {
  if (raw === undefined || !/^\d{1,12}$/.test(raw)) return 0;
  return Number(raw);
}

/** The team answers Monday to Friday, 10:00 to 18:00 Indian Standard Time (UTC+5:30). */
export function withinHours(now: Date): boolean {
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  const day = ist.getUTCDay();
  const hour = ist.getUTCHours();
  return day >= 1 && day <= 5 && hour >= 10 && hour < 18;
}
