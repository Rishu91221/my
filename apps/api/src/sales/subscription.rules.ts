/** Recurring subscriptions (blueprint section 7). Pure rules. */

export const SUB_INTERVALS = ['month', 'year'] as const;
export type SubInterval = (typeof SUB_INTERVALS)[number];

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Adds one month or one year to a YYYY-MM-DD date. A day past the end of the target month is clamped to its last day. */
export function addInterval(endIso: string, interval: SubInterval): string {
  const [y, m, d] = endIso.split('-').map(Number);
  const months = interval === 'year' ? 12 : 1;
  const idx = m - 1 + months;
  const ty = y + Math.floor(idx / 12);
  const tm = ((idx % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  const td = Math.min(d, lastDay);
  return `${ty}-${String(tm + 1).padStart(2, '0')}-${String(td).padStart(2, '0')}`;
}

export interface SubscriptionInput { contactId: number; planName: string; amountMinor: number; interval: SubInterval; currentPeriodEnd: string }

export function validateSubscription(input: unknown): { ok: true; value: SubscriptionInput } | { ok: false; error: string } {
  const b = (input ?? {}) as Record<string, unknown>;
  if (typeof b.contactId !== 'number' || !Number.isInteger(b.contactId) || b.contactId < 1) return { ok: false, error: 'Choose a contact' };
  const plan = typeof b.planName === 'string' ? b.planName.trim() : '';
  if (!plan || plan.length > 120) return { ok: false, error: 'Plan name is required, up to 120 characters' };
  if (typeof b.amountMinor !== 'number' || !Number.isSafeInteger(b.amountMinor) || b.amountMinor < 0) return { ok: false, error: 'Amount must be a whole amount of 0 or more, in minor units' };
  if (typeof b.interval !== 'string' || !(SUB_INTERVALS as readonly string[]).includes(b.interval)) return { ok: false, error: 'Interval must be month or year' };
  if (typeof b.currentPeriodEnd !== 'string' || !ISO_DAY.test(b.currentPeriodEnd)) return { ok: false, error: 'Period end must be a date as YYYY-MM-DD' };
  const check = new Date(`${b.currentPeriodEnd}T00:00:00Z`);
  if (Number.isNaN(check.getTime()) || check.toISOString().slice(0, 10) !== b.currentPeriodEnd) return { ok: false, error: 'Period end is not a real date' };
  return { ok: true, value: { contactId: b.contactId, planName: plan, amountMinor: b.amountMinor, interval: b.interval as SubInterval, currentPeriodEnd: b.currentPeriodEnd } };
}

export const REMINDER_LEAD_DAYS = 14;

function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/** Whether a renewal reminder is due today: active, the period ends within the lead window (today included), and no reminder was sent for this period end. */
export function reminderDue(
  sub: { status: string; currentPeriodEnd: string; reminderSentFor: string | null },
  today: string,
  leadDays: number = REMINDER_LEAD_DAYS,
): boolean {
  if (sub.status !== 'active') return false;
  if (sub.reminderSentFor === sub.currentPeriodEnd) return false;
  const daysLeft = dayNumber(sub.currentPeriodEnd) - dayNumber(today);
  return daysLeft >= 0 && daysLeft <= leadDays;
}
