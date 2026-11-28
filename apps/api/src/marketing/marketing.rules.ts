/** Marketing automation (blueprint section 15). Pure rules: consent, segments, attribution and tracking links. */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Condition, matchesAll } from '../common/conditions';

export const CHANNELS = ['email', 'sms', 'whatsapp'] as const;

export interface ChannelSpend { channel: string; revenueMinor: number; spendMinor: number }
export interface ChannelReturn { channel: string; revenueMinor: number; spendMinor: number; netMinor: number; roiPct: number | null }

/**
 * Return on spend per channel (blueprint section 15). ROI is (revenue - spend) / spend as a percentage,
 * one decimal place. A channel with no spend has no ROI (null), and a negative or non-integer amount is treated as zero.
 */
export function channelReturns(rows: ChannelSpend[]): ChannelReturn[] {
  const clean = (n: number) => (Number.isSafeInteger(n) && n > 0 ? n : 0);
  return rows.map((r) => {
    const revenueMinor = clean(r.revenueMinor);
    const spendMinor = clean(r.spendMinor);
    const netMinor = revenueMinor - spendMinor;
    const roiPct = spendMinor > 0 ? Math.round((netMinor / spendMinor) * 1000) / 10 : null;
    return { channel: r.channel, revenueMinor, spendMinor, netMinor, roiPct };
  });
}
export type Channel = (typeof CHANNELS)[number];

export const PURPOSES = ['marketing', 'transactional'] as const;
export type Purpose = (typeof PURPOSES)[number];

export interface ConsentRecord {
  channel: Channel;
  purpose: Purpose;
  status: 'granted' | 'withdrawn';
  recordedAt: Date;
}

/**
 * Marketing may only be sent when the most recent marketing consent for that channel is "granted".
 * No record means no consent. Withdrawal always wins over an older grant.
 */
export function canMarket(consents: ConsentRecord[], channel: Channel): { ok: boolean; reason?: string } {
  const latest = consents
    .filter((c) => c.channel === channel && c.purpose === 'marketing')
    .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime())[0];
  if (!latest) return { ok: false, reason: 'No marketing consent recorded' };
  if (latest.status !== 'granted') return { ok: false, reason: 'Consent withdrawn' };
  return { ok: true };
}

/** Segment membership uses the same rules as workflows, so one vocabulary covers both. */
export function inSegment(profile: Record<string, unknown>, rules: Condition[]): boolean {
  return matchesAll(rules, profile);
}

export interface Touch {
  source: string;
  at: Date;
}

/** First-touch attribution: the earliest recorded touch gets the credit. */
export function firstTouch(touches: Touch[]): Touch | null {
  if (touches.length === 0) return null;
  return touches.reduce((earliest, t) => (t.at.getTime() < earliest.at.getTime() ? t : earliest));
}

const UTM_VALUE = /^[a-z0-9_-]{1,64}$/i;

export interface Utm {
  source: string;
  medium: string;
  campaign: string;
  content?: string;
}

/**
 * Builds a tracking link. Only https links are allowed, and any utm_* parameters already on the
 * link are replaced so a campaign cannot be double-tagged.
 */
export function trackingUrl(base: string, utm: Utm): string {
  const parts: Array<[string, string | undefined]> = [
    ['source', utm.source], ['medium', utm.medium], ['campaign', utm.campaign], ['content', utm.content],
  ];
  for (const [name, value] of parts) {
    if (value !== undefined && !UTM_VALUE.test(value)) throw new Error(`utm_${name} has invalid characters`);
  }
  const url = new URL(base);
  if (url.protocol !== 'https:') throw new Error('Tracking links must use https');
  for (const key of [...url.searchParams.keys()]) {
    if (key.startsWith('utm_')) url.searchParams.delete(key);
  }
  for (const [name, value] of parts) {
    if (value !== undefined) url.searchParams.set(`utm_${name}`, value);
  }
  return url.toString();
}

/** HMAC over contact and channel, keyed with the server secret. A link cannot be forged or reused for another contact. */
export function unsubscribeToken(secret: string, contactId: number, channel: Channel): string {
  return createHmac('sha256', secret).update(`unsubscribe:${contactId}:${channel}`).digest('hex');
}

export function verifyUnsubscribeToken(secret: string, contactId: number, channel: Channel, token: string): boolean {
  const expected = Buffer.from(unsubscribeToken(secret, contactId, channel), 'hex');
  const given = Buffer.from(token, 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** One-click unsubscribe link for marketing emails. apiBase must be https. */
export function unsubscribeLink(apiBase: string, secret: string, contactId: number, channel: Channel): string {
  const url = new URL('/v1/public/marketing/unsubscribe', apiBase);
  if (url.protocol !== 'https:') throw new Error('Unsubscribe links must use https');
  url.searchParams.set('c', String(contactId));
  url.searchParams.set('ch', channel);
  url.searchParams.set('t', unsubscribeToken(secret, contactId, channel));
  return url.toString();
}

/**
 * Adds the unsubscribe footer to a marketing email body. Fails closed: without a valid https
 * API base, the email must not be sent, because it would have no way to opt out.
 */
export function marketingBodyWithFooter(
  body: string,
  apiBase: string | undefined,
  secret: string,
  contactId: number,
): { ok: true; body: string } | { ok: false; reason: string } {
  if (!apiBase) return { ok: false, reason: 'API_PUBLIC_URL is not set, so no unsubscribe link can be added' };
  try {
    const link = unsubscribeLink(apiBase, secret, contactId, 'email');
    return { ok: true, body: `${body}\n\n---\nYou are receiving this because you agreed to marketing messages.\nUnsubscribe: ${link}` };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : 'unsubscribe link could not be built' };
  }
}


/** Sums rows per channel, so a range of months can be scored as one ROI figure per channel. */
export function sumByChannel(rows: Array<{ channel: string; spendMinor: number; revenueMinor: number }>): ChannelSpend[] {
  const map = new Map<string, ChannelSpend>();
  for (const r of rows) {
    const cur = map.get(r.channel) ?? { channel: r.channel, revenueMinor: 0, spendMinor: 0 };
    cur.revenueMinor += r.revenueMinor;
    cur.spendMinor += r.spendMinor;
    map.set(r.channel, cur);
  }
  return [...map.values()];
}

/** Checks one month of spend for a channel. Spend is entered by hand, in whole minor units, zero or more. */
export function validateChannelSpend(input: unknown): { ok: true; value: { channel: Channel; period: string; spendMinor: number } } | { ok: false; error: string } {
  const b = (input ?? {}) as Record<string, unknown>;
  if (typeof b.channel !== 'string' || !(CHANNELS as readonly string[]).includes(b.channel)) return { ok: false, error: `Channel must be one of ${CHANNELS.join(', ')}` };
  if (typeof b.period !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(b.period)) return { ok: false, error: 'Period must be a month as YYYY-MM' };
  if (typeof b.spendMinor !== 'number' || !Number.isSafeInteger(b.spendMinor) || b.spendMinor < 0) return { ok: false, error: 'Spend must be a whole amount of 0 or more, in minor units' };
  return { ok: true, value: { channel: b.channel as Channel, period: b.period, spendMinor: b.spendMinor } };
}

/** The last instant of a month given as YYYY-MM, in UTC. */
export function monthRangeEnd(month: string): Date {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
}

/** Channel each contact first came in on: the earliest lead linked to that contact, by its UTM source. Null when the source is missing. */
export function firstChannelByContact(leads: Array<{ contactId: number | null; utmSource: string | null; createdAt: Date }>): Map<number, string | null> {
  const out = new Map<number, string | null>();
  const sorted = [...leads].filter((l) => l.contactId !== null).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const l of sorted) {
    const id = l.contactId as number;
    if (out.has(id)) continue;
    const src = l.utmSource?.trim().toLowerCase() ?? '';
    out.set(id, src === '' ? null : src);
  }
  return out;
}

/** Revenue per channel. A null channel is kept as 'unattributed', so it is visible rather than dropped. */
export function revenueByChannel(rows: Array<{ channel: string | null; totalMinor: number }>): ChannelSpend[] {
  const map = new Map<string, ChannelSpend>();
  for (const r of rows) {
    const key = r.channel ?? 'unattributed';
    const cur = map.get(key) ?? { channel: key, revenueMinor: 0, spendMinor: 0 };
    cur.revenueMinor += Number.isSafeInteger(r.totalMinor) && r.totalMinor > 0 ? r.totalMinor : 0;
    map.set(key, cur);
  }
  return [...map.values()];
}
