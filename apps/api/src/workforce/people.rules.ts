/** Team offboarding checklist and attendance (blueprint section 10). Pure rules. */

export const OFFBOARDING_ITEMS = [
  'access_revoked',
  'equipment_returned',
  'handover_done',
  'final_timesheet_submitted',
  'final_pay_calculated',
  'exit_interview_done',
] as const;

export type Result = { ok: true } | { ok: false; error: string };

export function missingOffboardingItems(done: readonly string[]): string[] {
  return OFFBOARDING_ITEMS.filter((item) => !done.includes(item));
}

export function canOffboard(done: readonly string[]): Result {
  const missing = missingOffboardingItems(done);
  return missing.length === 0 ? { ok: true } : { ok: false, error: `Checklist incomplete: ${missing.join(', ')}` };
}

export interface Punch {
  kind: 'in' | 'out';
  at: Date;
}

export const MAX_SESSION_MINUTES = 16 * 60;
const CLOCK_SLACK_MS = 60_000;

/** Clock in and out must alternate. Punches cannot be in the future or earlier than the last one. */
export function canPunch(last: Punch | null, kind: string, at: Date, now: Date): Result {
  if (kind !== 'in' && kind !== 'out') return { ok: false, error: 'Kind must be in or out' };
  if (at.getTime() > now.getTime() + CLOCK_SLACK_MS) return { ok: false, error: 'A punch cannot be in the future' };
  if (last && at.getTime() < last.at.getTime()) return { ok: false, error: 'This punch is earlier than the last one' };
  const expected = !last || last.kind === 'out' ? 'in' : 'out';
  if (kind !== expected) return { ok: false, error: expected === 'in' ? 'Clock in first' : 'Clock out first' };
  return { ok: true };
}

/**
 * Pairs each in with the next out. An open session at the end is ignored until it is closed.
 * A session longer than MAX_SESSION_MINUTES is capped, so a forgotten clock-out cannot inflate hours.
 */
export function sessions(punches: Punch[]): { start: Date; minutes: number }[] {
  const sorted = [...punches].sort((a, b) => a.at.getTime() - b.at.getTime());
  const out: { start: Date; minutes: number }[] = [];
  let open: Date | null = null;
  for (const p of sorted) {
    if (p.kind === 'in') {
      open = p.at;
    } else if (open) {
      const raw = Math.floor((p.at.getTime() - open.getTime()) / 60_000);
      out.push({ start: open, minutes: Math.max(0, Math.min(MAX_SESSION_MINUTES, raw)) });
      open = null;
    }
  }
  return out;
}

/** Minutes per day. A session is counted on the UTC day it started. */
export function dailyMinutes(punches: Punch[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const s of sessions(punches)) {
    const day = s.start.toISOString().slice(0, 10);
    totals[day] = (totals[day] ?? 0) + s.minutes;
  }
  return totals;
}

/* ---------------- Work schedule, local time and late arrival (blueprint section 10) ---------------- */

export interface WorkSchedule {
  timeZone: string;
  /** Minutes after local midnight the shift starts, 0 to 1439. */
  startMinute: number;
  /** Minutes after the start that still count as on time, 0 to 120. */
  graceMinutes: number;
}

export const DEFAULT_SCHEDULE: WorkSchedule = { timeZone: 'UTC', startMinute: 540, graceMinutes: 10 };

export function isValidTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function validateSchedule(input: unknown): { ok: true; value: WorkSchedule } | { ok: false; error: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'Schedule must be an object' };
  const b = input as Record<string, unknown>;
  const timeZone = typeof b.timeZone === 'string' ? b.timeZone.trim() : '';
  if (!timeZone || !isValidTimeZone(timeZone)) return { ok: false, error: 'Time zone must be a valid IANA name such as Asia/Kolkata' };
  const { startMinute, graceMinutes } = b;
  if (!Number.isInteger(startMinute) || (startMinute as number) < 0 || (startMinute as number) > 1439) {
    return { ok: false, error: 'Start time must be a valid time of day' };
  }
  if (!Number.isInteger(graceMinutes) || (graceMinutes as number) < 0 || (graceMinutes as number) > 120) {
    return { ok: false, error: 'Grace period must be between 0 and 120 minutes' };
  }
  return { ok: true, value: { timeZone, startMinute: startMinute as number, graceMinutes: graceMinutes as number } };
}

/** The local day (YYYY-MM-DD) and minute of day for an instant, in the given time zone. */
export function localParts(at: Date, timeZone: string): { day: string; minute: number } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minute: Number(parts.hour) * 60 + Number(parts.minute) };
}

export interface AttendanceDay {
  day: string;
  firstIn: number | null;
  workedMinutes: number;
  late: boolean;
  missingCheckout: boolean;
  onLeave: boolean;
}

/** Every date an approved leave covers, clipped to the report range. Dates are YYYY-MM-DD. */
export function leaveDays(leaves: Array<{ startDate: string; endDate: string }>, from: string, to: string): Set<string> {
  const out = new Set<string>();
  for (const l of leaves) {
    const start = l.startDate > from ? l.startDate : from;
    const end = l.endDate < to ? l.endDate : to;
    if (start > end) continue;
    const cursor = new Date(`${start}T00:00:00Z`);
    const last = new Date(`${end}T00:00:00Z`);
    while (cursor.getTime() <= last.getTime()) {
      out.add(cursor.toISOString().slice(0, 10));
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }
  return out;
}

/**
 * One row per local day. A day is late when the first check-in is after start plus grace.
 * A check-in with no check-out is a missing check-out, and its time is not counted. A session that runs over
 * midnight counts on the day it started.
 */
export function attendanceDays(punches: Punch[], schedule: WorkSchedule, onLeave: ReadonlySet<string> = new Set()): AttendanceDay[] {
  type Acc = { day: string; firstIn: number | null; workedMinutes: number; missingCheckout: boolean };
  const days = new Map<string, Acc>();
  const dayOf = (day: string): Acc => {
    let d = days.get(day);
    if (!d) {
      d = { day, firstIn: null, workedMinutes: 0, missingCheckout: false };
      days.set(day, d);
    }
    return d;
  };
  const sorted = [...punches].sort((a, b) => a.at.getTime() - b.at.getTime());
  let open: { at: Date; day: string } | null = null;
  for (const p of sorted) {
    const local = localParts(p.at, schedule.timeZone);
    if (p.kind === 'in') {
      if (open) dayOf(open.day).missingCheckout = true;
      const d = dayOf(local.day);
      if (d.firstIn === null) d.firstIn = local.minute;
      open = { at: p.at, day: local.day };
    } else if (open) {
      dayOf(open.day).workedMinutes += Math.max(0, Math.round((p.at.getTime() - open.at.getTime()) / 60000));
      open = null;
    }
  }
  if (open) dayOf(open.day).missingCheckout = true;
  // An approved leave day always appears, even with no punches, and is never late.
  for (const day of onLeave) dayOf(day);
  return [...days.values()]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((d) => {
      const leave = onLeave.has(d.day);
      return { ...d, onLeave: leave, late: !leave && d.firstIn !== null && d.firstIn > schedule.startMinute + schedule.graceMinutes };
    });
}

/** Checks a report date range. Returns the problem, or null when the range is fine. */
export function validateReportRange(from: unknown, to: unknown): string | null {
  const shape = /^\d{4}-\d{2}-\d{2}$/;
  if (typeof from !== 'string' || !shape.test(from) || typeof to !== 'string' || !shape.test(to)) {
    return 'Use dates in the form YYYY-MM-DD';
  }
  if (from > to) return 'The start date must be before the end date';
  const span = (Date.parse(to) - Date.parse(from)) / 86400000;
  if (Number.isNaN(span)) return 'Use real dates';
  if (span > 30) return 'The report covers at most 31 days';
  return null;
}


export interface EmployeeScheduleOverride { startMinute: number | null; graceMinutes: number | null }

/** Checks a per-employee override. Null on either field means use the tenant schedule. */
export function validateEmployeeSchedule(input: unknown): { ok: true; value: EmployeeScheduleOverride } | { ok: false; error: string } {
  const b = (input ?? {}) as Record<string, unknown>;
  const start = b.startMinute ?? null;
  const grace = b.graceMinutes ?? null;
  if (start !== null && (typeof start !== 'number' || !Number.isInteger(start) || start < 0 || start > 1439)) {
    return { ok: false, error: 'Start must be a minute of the day from 0 to 1439, or null for the tenant schedule' };
  }
  if (grace !== null && (typeof grace !== 'number' || !Number.isInteger(grace) || grace < 0 || grace > 120)) {
    return { ok: false, error: 'Grace must be from 0 to 120 minutes, or null for the tenant schedule' };
  }
  return { ok: true, value: { startMinute: start as number | null, graceMinutes: grace as number | null } };
}

/** The schedule one employee works to: their override where set, otherwise the tenant schedule. */
export function effectiveSchedule(tenant: WorkSchedule, override: EmployeeScheduleOverride | undefined | null): WorkSchedule {
  return {
    ...tenant,
    startMinute: override?.startMinute ?? tenant.startMinute,
    graceMinutes: override?.graceMinutes ?? tenant.graceMinutes,
  };
}
