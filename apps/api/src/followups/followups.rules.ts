/** Sales follow-ups and reminders (blueprint section 5). Pure rules. */

export const REMINDER_LEAD_MS = 60 * 60 * 1000;
export const MAX_SNOOZE_DAYS = 90;
const DAY_MS = 86_400_000;

export type Result = { ok: true } | { ok: false; error: string };

export interface FollowUp {
  id: number;
  owner: string;
  dueAt: Date;
  status: string;
  reminderSentAt: Date | null;
}

export function validNewDue(dueAt: Date, now: Date): Result {
  if (Number.isNaN(dueAt.getTime())) return { ok: false, error: 'Invalid due date' };
  if (dueAt.getTime() <= now.getTime()) return { ok: false, error: 'A follow-up must be due in the future' };
  return { ok: true };
}

export function followUpState(f: FollowUp, now: Date): 'done' | 'overdue' | 'due_soon' | 'upcoming' {
  if (f.status === 'done') return 'done';
  if (f.dueAt.getTime() < now.getTime()) return 'overdue';
  if (f.dueAt.getTime() <= now.getTime() + REMINDER_LEAD_MS) return 'due_soon';
  return 'upcoming';
}

/** Open follow-ups that fall due within the lead time and have not been reminded yet. */
export function remindersToSend(items: FollowUp[], now: Date, leadMs: number = REMINDER_LEAD_MS): FollowUp[] {
  return items.filter(
    (f) => f.status === 'open' && f.reminderSentAt === null && f.dueAt.getTime() <= now.getTime() + leadMs,
  );
}

export function canSnooze(f: FollowUp, newDue: Date, now: Date): Result {
  if (f.status !== 'open') return { ok: false, error: 'Only an open follow-up can be snoozed' };
  if (newDue.getTime() <= now.getTime()) return { ok: false, error: 'The new due date must be in the future' };
  if (newDue.getTime() - now.getTime() > MAX_SNOOZE_DAYS * DAY_MS) return { ok: false, error: `Snooze at most ${MAX_SNOOZE_DAYS} days` };
  return { ok: true };
}

export function canComplete(f: FollowUp): Result {
  return f.status === 'open' ? { ok: true } : { ok: false, error: 'This follow-up is already done' };
}
