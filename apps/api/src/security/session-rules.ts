/** Session device rules. Pure, so they can be tested without a database. */

/** Rewrite last_seen_at at most once per interval. Without this, every request would write to the database. */
export const TOUCH_INTERVAL_MS = 5 * 60_000;

export function shouldTouch(lastSeenAt: Date, now: Date): boolean {
  return now.getTime() - lastSeenAt.getTime() >= TOUCH_INTERVAL_MS;
}

/** Short, readable device label from a user-agent string. Never shows the full string. */
export function deviceLabel(userAgent: string | null | undefined): string {
  if (!userAgent) return 'Unknown device';
  const ua = userAgent.toLowerCase();
  const browser = ua.includes('edg/') ? 'Edge' : ua.includes('chrome/') ? 'Chrome' : ua.includes('firefox/') ? 'Firefox' : ua.includes('safari/') ? 'Safari' : 'Browser';
  const os = ua.includes('android') ? 'Android' : ua.includes('iphone') || ua.includes('ipad') ? 'iOS' : ua.includes('windows') ? 'Windows' : ua.includes('mac os') ? 'macOS' : ua.includes('linux') ? 'Linux' : 'Unknown OS';
  return `${browser} on ${os}`;
}

/** Keeps the audit search query short and free of wildcard characters before it reaches a LIKE clause. */
export function cleanSearch(q: string | undefined): string {
  return (q ?? '').trim().slice(0, 100).replace(/[%_\\]/g, '');
}
