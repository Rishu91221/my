/**
 * External error tracking (blueprint section 23: error tracking). Sends server errors to a Sentry-compatible service
 * (Sentry itself, GlitchTip, or a self-hosted Sentry) through its public envelope endpoint. No SDK is needed, and the
 * SDK's extra behaviour (breadcrumbs, performance) is not used. Set SENTRY_DSN to turn it on; without it nothing is sent.
 *
 * Reporting never throws and never delays the response: the caller does not wait for it. Messages are scrubbed of email
 * addresses, long tokens and secret-looking parameters before they leave the server.
 */
import { randomUUID } from 'crypto';
import { pathOnly } from './monitoring.rules';

export type DsnParts = { protocol: 'https' | 'http'; host: string; projectId: string; publicKey: string };

/** Reads a DSN of the form https://PUBLIC_KEY@host/PROJECT_ID. Anything else is refused, so a typo turns reporting off. */
export function parseDsn(dsn: string | undefined): DsnParts | null {
  if (!dsn) return null;
  let url: URL;
  try {
    url = new URL(dsn.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const projectId = url.pathname.replace(/^\/+|\/+$/g, '');
  if (!/^\d+$/.test(projectId) || !url.username || !url.host) return null;
  return {
    protocol: url.protocol === 'https:' ? 'https' : 'http',
    host: url.host,
    projectId,
    publicKey: decodeURIComponent(url.username),
  };
}

/** Removes what must not leave the server: email addresses, long tokens, and secret-looking name=value pairs. */
export function scrub(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/(password|secret|token|authorization|cookie)=([^&\s]+)/gi, '$1=[redacted]')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[redacted]')
    .slice(0, 500);
}

export type ErrorEvent = {
  eventId: string;
  timestamp: string;
  message: string;
  exceptionType: string;
  tags: Record<string, string>;
};

/** A Sentry envelope: a header line, then one item (its own header line and the JSON payload). */
export function buildEnvelope(dsn: DsnParts, event: ErrorEvent, sentAt: string): string {
  const header = JSON.stringify({
    event_id: event.eventId,
    sent_at: sentAt,
    dsn: `${dsn.protocol}://${dsn.publicKey}@${dsn.host}/${dsn.projectId}`,
  });
  const payload = JSON.stringify({
    event_id: event.eventId,
    timestamp: event.timestamp,
    platform: 'node',
    level: 'error',
    logger: 'nova-api',
    tags: event.tags,
    exception: { values: [{ type: event.exceptionType, value: event.message }] },
  });
  const itemHeader = JSON.stringify({ type: 'event', length: Buffer.byteLength(payload) });
  return `${header}\n${itemHeader}\n${payload}\n`;
}

export type ReportContext = { requestId: string; method: string; path: string; status: number };
type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean }>;

/** Sends one error. Resolves to true when the service accepted it, false otherwise. Never rejects. */
export async function reportError(
  err: unknown,
  context: ReportContext,
  env: NodeJS.ProcessEnv = process.env,
  send: FetchLike = (url, init) => fetch(url, init),
): Promise<boolean> {
  const dsn = parseDsn(env.SENTRY_DSN);
  if (!dsn) return false;
  const e = err instanceof Error ? err : new Error(String(err));
  const eventId = randomUUID().replace(/-/g, '');
  const now = new Date().toISOString();
  const body = buildEnvelope(
    dsn,
    {
      eventId,
      timestamp: now,
      message: scrub(e.message),
      exceptionType: e.name.slice(0, 100),
      tags: {
        requestId: context.requestId.slice(0, 100),
        method: context.method.slice(0, 10),
        path: pathOnly(context.path).slice(0, 200),
        status: String(context.status),
        environment: (env.NODE_ENV ?? 'unknown').slice(0, 40),
      },
    },
    now,
  );
  try {
    const res = await send(`${dsn.protocol}://${dsn.host}/api/${dsn.projectId}/envelope/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${dsn.publicKey}, sentry_client=nova-api/1.0`,
      },
      body,
      signal: AbortSignal.timeout(3_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
