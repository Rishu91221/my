/**
 * Outbound webhook rules (blueprint section 21). Pure: no I/O and no framework imports, so the
 * checks in scripts/unit-phase17.cjs can run without a database or node_modules.
 *
 * Delivery policy mirrors the workflow retry policy (exponential back-off from one minute, capped at an
 * hour, five attempts) so operators see one set of retry rules across the platform.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** Events that can be sent to a webhook. Add an event here only when its call site emits it. */
export const WEBHOOK_EVENTS = ['project.created'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export const MAX_DELIVERY_ATTEMPTS = 5;
/** Signatures older than this are refused, which limits replay of a captured request. */
export const SIGNATURE_TOLERANCE_SECONDS = 300;

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

const PRIVATE_IPV4 = [
  /^0\./, // "this" network
  /^10\./, // private
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, // carrier-grade NAT
  /^127\./, // loopback
  /^169\.254\./, // link-local, including cloud metadata
  /^172\.(1[6-9]|2\d|3[01])\./, // private
  /^192\.168\./, // private
];

/**
 * Checks where a webhook may send. Only public https hosts on the standard port are allowed. IP literals
 * and internal names are refused so a webhook cannot be used to reach the API's own network.
 * Hostnames are checked as written; resolving them and re-checking the address at send time is listed as a gap.
 */
export function validateEndpointUrl(raw: string): Result<string> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return fail('Enter a full https:// address');
  }
  if (url.protocol !== 'https:') return fail('Webhook addresses must use https');
  if (url.username || url.password) return fail('Remove the username and password from the address');
  if (url.port !== '') return fail('Only the standard https port (443) is allowed');

  const host = url.hostname.toLowerCase();
  if (host.startsWith('[') || host.includes(':')) return fail('IPv6 addresses are not allowed');
  if (/^[0-9.]+$/.test(host)) return fail('Use a domain name, not an IP address');
  if (!host.includes('.')) return fail('Use a public domain name');
  if (['localhost', 'local', 'internal', 'lan', 'home', 'corp'].some((s) => host === s || host.endsWith(`.${s}`))) {
    return fail('Internal host names are not allowed');
  }
  if (PRIVATE_IPV4.some((re) => re.test(host))) return fail('Private and link-local addresses are not allowed');
  return { ok: true, value: url.toString() };
}

/** A new signing secret. Shown to the admin once; stored encrypted. */
export function newSecret(): string {
  return `whsec_${randomBytes(24).toString('base64url')}`;
}

/** Header value: t=<unix seconds>,v1=<hex HMAC-SHA256 over "<t>.<body>">. */
export function signBody(secret: string, timestampSeconds: number, body: string): string {
  const mac = createHmac('sha256', secret).update(`${timestampSeconds}.${body}`).digest('hex');
  return `t=${timestampSeconds},v1=${mac}`;
}

/** What a receiver does to check a delivery. Used by the tests, and documented for receivers. */
export function verifySignature(secret: string, header: string, body: string, nowSeconds: number, toleranceSeconds = SIGNATURE_TOLERANCE_SECONDS): boolean {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=', 2) as [string, string]));
  const t = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isInteger(t) || !v1) return false;
  if (Math.abs(nowSeconds - t) > toleranceSeconds) return false;
  const expected = signBody(secret, t, body).split(',v1=')[1];
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(v1, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

export function endpointSubscribes(events: readonly string[], event: string): boolean {
  return events.includes(event);
}

/** 2xx counts as delivered. Redirects are not followed, so a 3xx is a failure. */
export function isSuccessStatus(code: number): boolean {
  return code >= 200 && code <= 299;
}

/** Back-off before attempt N+1, same shape as the workflow retry policy. */
export function retryDelayMs(attempt: number): number {
  return Math.min(60_000 * 2 ** Math.max(0, attempt - 1), 3_600_000);
}

export type DeliveryOutcome = { status: 'delivered' } | { status: 'retrying'; delayMs: number } | { status: 'failed' };

/** What to record after attempt number `attempts` (already counted) finished. */
export function deliveryOutcome(attempts: number, ok: boolean): DeliveryOutcome {
  if (ok) return { status: 'delivered' };
  if (attempts >= MAX_DELIVERY_ATTEMPTS) return { status: 'failed' };
  return { status: 'retrying', delayMs: retryDelayMs(attempts) };
}
