/** Monitoring rules: request ids, log lines and error alerts. Pure, and never includes request bodies or headers. */

export const ALERT_COOLDOWN_MS = 5 * 60 * 1000;
export const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,100}$/;

/** A client may send its own request id. A value that is not safe to echo back is replaced. */
export function acceptRequestId(incoming: string | undefined, generate: () => string): string {
  return incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : generate();
}

/** The path without its query string, so tokens or emails in a query never reach a log or alert. */
export function pathOnly(url: string): string {
  const q = url.indexOf('?');
  return q === -1 ? url : url.slice(0, q);
}

/** One JSON line per event, for the platform's log collector. */
export function logLine(record: Record<string, unknown>, now: Date): string {
  return JSON.stringify({ time: now.toISOString(), service: 'nova-api', ...record });
}

/** Alerts are sent at most once per cooldown, so an error loop cannot flood the chat. */
export function shouldAlert(lastAlertAt: number, now: number, cooldownMs: number = ALERT_COOLDOWN_MS): boolean {
  return now - lastAlertAt >= cooldownMs;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function formatErrorAlert(input: { status: number; method: string; path: string; requestId: string; name: string; message: string }): string {
  const message = input.message.slice(0, 300);
  return [
    '<b>Nova API server error</b>',
    `Status: ${input.status}`,
    `Route: ${escapeHtml(input.method)} ${escapeHtml(input.path)}`,
    `Request: ${escapeHtml(input.requestId)}`,
    `Error: ${escapeHtml(input.name)}`,
    `Message: ${escapeHtml(message)}`,
  ].join('\n');
}
