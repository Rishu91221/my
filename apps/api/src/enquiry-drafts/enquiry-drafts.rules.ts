/**
 * Abandoned enquiry recovery (blueprint section 5). A visitor who started an enquiry can save it, with consent, and receive
 * one reminder. Pure rules: no I/O, no framework imports.
 *
 * The visitor's consent is recorded with the draft. Saved drafts are reminded once, after a day, unless they were withdrawn
 * or the enquiry was submitted. Anything older than the lifetime is erased. The reminder always carries a link that withdraws
 * the draft and erases its content.
 */
export const REMINDER_AFTER_MS = 24 * 60 * 60 * 1000;
export const DRAFT_LIFETIME_MS = 14 * 24 * 60 * 60 * 1000;
export const MAX_DRAFT_MESSAGE = 2000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

export type Result<T> = { ok: true; value: T } | { ok: false; problems: string[] };
export type DraftInput = { name: string; email: string; message: string | null };
export type DraftState = { status: string; reminderDueAt: Date; reminderSentAt: Date | null; expiresAt: Date };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export function validateDraft(input: unknown): Result<DraftInput> {
  if (!isObj(input)) return { ok: false, problems: ['The enquiry must be an object'] };
  const problems: string[] = [];
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (name.length < 2 || name.length > 100) problems.push('Name must be between 2 and 100 characters');
  const email = typeof input.email === 'string' ? input.email.trim() : '';
  if (email.length === 0 || email.length > 254 || !EMAIL.test(email)) problems.push('Enter a valid email address');
  let message: string | null = null;
  if (input.message !== undefined && input.message !== null && input.message !== '') {
    if (typeof input.message !== 'string') problems.push('Message must be text');
    else {
      const m = input.message.trim();
      if (m.length > MAX_DRAFT_MESSAGE) problems.push(`Message must be at most ${MAX_DRAFT_MESSAGE} characters`);
      else if (CONTROL.test(m)) problems.push('Message contains a control character');
      else message = m || null;
    }
  }
  if (input.consent !== true) problems.push('Please agree to us saving your enquiry and sending one reminder');
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, value: { name, email, message } };
}

/** What the scheduled worker should do with one draft at this moment. */
export function nextDraftAction(d: DraftState, now: Date): 'remind' | 'expire' | 'none' {
  if (d.status === 'withdrawn' || d.status === 'expired' || d.status === 'submitted') return 'none';
  if (now.getTime() >= d.expiresAt.getTime()) return 'expire';
  if (d.status === 'pending' && d.reminderSentAt === null && now.getTime() >= d.reminderDueAt.getTime()) return 'remind';
  return 'none';
}

export function reminderEmail(name: string, webOrigin: string, withdrawUrl: string): { subject: string; body: string } {
  const first = name.split(' ')[0] || 'there';
  return {
    subject: 'Your enquiry with Nova Horizon',
    body: [
      `Hi ${first},`,
      '',
      'You started an enquiry with Nova Horizon and asked us to remind you once.',
      `You can pick it up again at ${webOrigin}/contact whenever you are ready.`,
      '',
      `If you no longer want this, withdraw here and we will erase what you saved: ${withdrawUrl}`,
      '',
      'Nova Horizon',
    ].join('\n'),
  };
}
