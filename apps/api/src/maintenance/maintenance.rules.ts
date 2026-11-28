/** Maintenance contracts (blueprint section 12). Pure rules. */

export const TIERS = ['basic', 'standard', 'premium'] as const;
export type Result = { ok: true } | { ok: false; error: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_FEE_MINOR = 1_000_000_000; // paise: 10,000,000.00

export interface ContractInput {
  name: string;
  tier: string;
  startDate: string;
  endDate: string;
  monthlyFeeMinor: number;
  hoursPerMonth: number;
}

export function validateContract(c: ContractInput): Result {
  const name = c.name.trim();
  if (name.length < 2 || name.length > 160) return { ok: false, error: 'Name must be 2 to 160 characters' };
  if (!(TIERS as readonly string[]).includes(c.tier)) return { ok: false, error: 'Unknown tier' };
  if (!DATE.test(c.startDate) || !DATE.test(c.endDate)) return { ok: false, error: 'Dates must be YYYY-MM-DD' };
  if (c.endDate <= c.startDate) return { ok: false, error: 'End date must be after the start date' };
  if (!Number.isInteger(c.monthlyFeeMinor) || c.monthlyFeeMinor < 0 || c.monthlyFeeMinor > MAX_FEE_MINOR) {
    return { ok: false, error: 'Monthly fee must be a whole amount from 0 to 10,000,000.00' };
  }
  if (!Number.isInteger(c.hoursPerMonth) || c.hoursPerMonth < 0 || c.hoursPerMonth > 744) {
    return { ok: false, error: 'Hours per month must be from 0 to 744' };
  }
  return { ok: true };
}

/** Whole days from one YYYY-MM-DD date to another. Negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** True when the contract ends today or later, and within `withinDays` days from today. */
export function isExpiringSoon(endDate: string, today: string, withinDays: number): boolean {
  const d = daysBetween(today, endDate);
  return d >= 0 && d <= withinDays;
}
