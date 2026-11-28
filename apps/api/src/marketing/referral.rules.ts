/**
 * Referral codes and attribution summary (blueprint section 15: referral tracking, attribution reporting). Pure.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

const CODE_LENGTH = 8;

/**
 * A short code derived from the referrer's id and a secret. It can be checked without storing it.
 * Hex, so it only ever contains A to F and 0 to 9, which the public form accepts.
 */
export function referralCode(secret: string, referrerId: string): string {
  return createHmac('sha256', secret).update(`referral:${referrerId}`).digest('hex').slice(0, CODE_LENGTH).toUpperCase();
}

export const REFERRAL_CODE = /^[A-Z0-9]{8}$/;

/** Returns the code in upper case if it has the right shape, otherwise null. Anything else is ignored. */
export function cleanReferralCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim().toUpperCase();
  return REFERRAL_CODE.test(value) ? value : null;
}

export interface ReferrerRow {
  contactId: number;
  name: string;
  code: string;
  referredLeads: number;
}

/** One row per contact with their code and how many leads arrived with it. Most referrals first. */
export function referralReport(contacts: Array<{ id: number; name: string }>, secret: string, leadCodes: Array<string | null>): ReferrerRow[] {
  const counts = new Map<string, number>();
  for (const code of leadCodes) if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
  return contacts
    .map((c) => {
      const code = referralCode(secret, String(c.id));
      return { contactId: c.id, name: c.name, code, referredLeads: counts.get(code) ?? 0 };
    })
    .sort((a, b) => b.referredLeads - a.referredLeads || a.name.localeCompare(b.name));
}

export function verifyReferralCode(secret: string, referrerId: string, code: string): boolean {
  const expected = Buffer.from(referralCode(secret, referrerId));
  const given = Buffer.from(code.trim().toUpperCase());
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export interface Touch {
  source: string;
  at: Date;
}

/** Credits every source that touched a lead, with the share of conversions each one gets. Equal split. */
export function creditEvenly(touches: Touch[]): Record<string, number> {
  const unique = [...new Set(touches.map((t) => t.source))];
  const out: Record<string, number> = {};
  for (const source of unique) out[source] = unique.length === 0 ? 0 : Math.round((1000 / unique.length)) / 10;
  return out;
}
