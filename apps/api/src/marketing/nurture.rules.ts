/** Lead nurturing sequences (blueprint section 15). Pure rules: step validation and timing. */

export const NURTURE_MAX_DELAY_DAYS = 365;
export const NURTURE_BATCH = 20;
/** How long a claimed enrolment is held before another worker may take it. */
export const NURTURE_LEASE_MS = 15 * 60 * 1000;
const DAY_MS = 86_400_000;

export function validateNurtureStep(input: unknown): { ok: true; value: { delayDays: number; subject: string; body: string } } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Step must be an object' };
  const b = input as Record<string, unknown>;
  if (typeof b.delayDays !== 'number' || !Number.isInteger(b.delayDays) || b.delayDays < 0 || b.delayDays > NURTURE_MAX_DELAY_DAYS) {
    return { ok: false, error: `Delay must be whole days from 0 to ${NURTURE_MAX_DELAY_DAYS}` };
  }
  const subject = typeof b.subject === 'string' ? b.subject.trim() : '';
  const body = typeof b.body === 'string' ? b.body.trim() : '';
  if (!subject || subject.length > 200) return { ok: false, error: 'Subject is required, up to 200 characters' };
  if (!body || body.length > 5000) return { ok: false, error: 'Body is required, up to 5000 characters' };
  return { ok: true, value: { delayDays: b.delayDays, subject, body } };
}

export function validateSequenceName(input: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const name = typeof input === 'string' ? input.trim() : '';
  if (!name || name.length > 120) return { ok: false, error: 'Name is required, up to 120 characters' };
  return { ok: true, value: name };
}

/** When the first step is due: its own delay counted from enrolment. */
export function firstDueAt(enrolledAt: Date, stepDelaysDays: number[]): Date | null {
  if (stepDelaysDays.length === 0) return null;
  return new Date(enrolledAt.getTime() + stepDelaysDays[0] * DAY_MS);
}

/** After sending the step at `sentPosition`, the next step is due its delay after this send, or the sequence completes. */
export function nextAfterSend(args: { sentPosition: number; stepDelaysDays: number[]; sentAt: Date }): { status: 'active' | 'completed'; nextStep: number; nextDueAt: Date | null } {
  const next = args.sentPosition + 1;
  if (next >= args.stepDelaysDays.length) return { status: 'completed', nextStep: next, nextDueAt: null };
  return { status: 'active', nextStep: next, nextDueAt: new Date(args.sentAt.getTime() + args.stepDelaysDays[next] * DAY_MS) };
}
