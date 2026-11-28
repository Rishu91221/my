/** Shared rules for the integrations: results, timing-safe comparison, HMAC signing, and validation. Pure. */
import { createHmac, timingSafeEqual } from 'node:crypto';

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = (error: string): Result<never> => ({ ok: false, error });

export type Interval = { start: Date; end: Date };

export const DAY_MS = 86_400_000;
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Compares two strings without leaking where they differ. Different lengths are a plain mismatch. */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

export function hmacHex(secret: string, data: string | Buffer): string {
  return createHmac('sha256', secret).update(data).digest('hex');
}

/** A window from start to end, at most `maxDays` long, with end after start. */
export function checkWindow(start: Date, end: Date, maxDays: number): Result<true> {
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return fail('Dates must be valid');
  if (end.getTime() <= start.getTime()) return fail('The end must be after the start');
  if (end.getTime() - start.getTime() > maxDays * DAY_MS) return fail(`The window can be at most ${maxDays} days`);
  return ok(true);
}
