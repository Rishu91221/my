/**
 * Personal data requests (blueprint section 26). Pure rules, no I/O.
 *
 * What erasure does, and what it keeps, is written here so the screen and the export can show the same
 * plan the server applies. Invoices and payments are tax records, so they are kept. Consent records are
 * kept as proof of what was agreed. Everything that identifies the person is replaced.
 */
import { z } from 'zod';

export const REQUEST_KINDS = ['export', 'erase'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
export const REQUEST_STATUSES = ['open', 'completed', 'rejected'] as const;

export const publicRequestSchema = z.object({
  kind: z.enum(REQUEST_KINDS),
  email: z.string().trim().toLowerCase().email().max(200),
  turnstileToken: z.string().min(1).max(2048),
});

export const eraseSchema = z.object({ confirm: z.literal('ERASE') });

export const closeSchema = z.object({
  status: z.enum(['completed', 'rejected']),
  note: z.string().trim().max(1000).optional(),
});

export const ERASED_NAME = 'Erased contact';
export const ERASED_TEXT = '[erased]';

/** Replacement lookup hash for an erased contact. Unique, and never a valid email hash. */
export const erasedEmailHash = (contactId: number) => `erased:${contactId}`;
/** Replacement address, stored encrypted like every other contact email. */
export const erasedEmail = (contactId: number) => `erased-${contactId}@erased.invalid`;

export type ErasurePlanItem = { area: string; action: 'replaced' | 'cleared' | 'kept'; reason: string };

export const ERASURE_PLAN: ErasurePlanItem[] = [
  { area: 'Contact name, email and phone', action: 'replaced', reason: 'Identifies the person.' },
  { area: 'Matching enquiries (leads)', action: 'cleared', reason: 'Name, email, phone and message are removed. Budget and source stay for reporting.' },
  { area: 'Activity notes and follow-up notes', action: 'replaced', reason: 'May contain personal details.' },
  { area: 'Support ticket notes and survey comments', action: 'replaced', reason: 'May contain personal details. Ticket numbers stay for the SLA record.' },
  { area: 'Consent history', action: 'kept', reason: 'Kept as proof of what was agreed and withdrawn.' },
  { area: 'Invoices and payments', action: 'kept', reason: 'Tax records. Billing details on them are not changed by this action.' },
  { area: 'Opportunities and company', action: 'kept', reason: 'Business records. The contact link stays and points to the erased contact.' },
];

export function exportFilename(contactId: number, now: Date): string {
  return `nova-personal-data-contact-${contactId}-${now.toISOString().slice(0, 10)}.json`;
}

export function isAlreadyErased(contactName: string, contactEmailHash: string): boolean {
  return contactName === ERASED_NAME || contactEmailHash.startsWith('erased:');
}
