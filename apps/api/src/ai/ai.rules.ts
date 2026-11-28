/** Nova Intelligence (blueprint section 16). Pure rules: risk tiers, approval, cost and redaction. Provider-agnostic. */

export type Risk = 'low' | 'sensitive';

/** Low-risk actions run straight away. Anything not listed is treated as sensitive, so new actions fail safe. */
const RISK = new Map<string, Risk>([
  ['draft_proposal', 'low'],
  ['summarise_meeting', 'low'],
  ['categorise_ticket', 'low'],
  ['consultant', 'low'],
  ['knowledge_answer', 'low'],
  ['generate_report', 'low'],
  ['send_email', 'sensitive'],
  ['change_price', 'sensitive'],
  ['issue_refund', 'sensitive'],
  ['delete_record', 'sensitive'],
  ['publish_content', 'sensitive'],
]);

export function riskOf(kind: string): Risk {
  return RISK.get(kind) ?? 'sensitive';
}

export type AiStatus = 'pending_approval' | 'approved' | 'rejected' | 'completed' | 'failed';

export function initialStatus(kind: string): AiStatus {
  return riskOf(kind) === 'low' ? 'approved' : 'pending_approval';
}

/** Four-eyes rule: the person who asked cannot approve their own sensitive request. */
export function canApprove(requestedBy: string, approver: string, status: AiStatus): { ok: boolean; error?: string } {
  if (status !== 'pending_approval') return { ok: false, error: 'Only pending requests can be decided' };
  if (approver === requestedBy) return { ok: false, error: 'The person who asked cannot approve their own request' };
  return { ok: true };
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

/** Prices are in micro-dollars per million tokens. Result is in micro-dollars, rounded. */
export function costMicros(usage: Usage, price: { inputPerMTok: number; outputPerMTok: number }): number {
  return Math.round((usage.inputTokens * price.inputPerMTok + usage.outputTokens * price.outputPerMTok) / 1_000_000);
}

export function withinBudget(spentMicros: number, capMicros: number, nextMicros: number): boolean {
  return spentMicros + nextMicros <= capMicros;
}

/** Strips emails, card-like numbers and phone numbers before any text leaves for a model provider. */
export function redactPII(text: string): string {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/\b(?:\d[ -]?){13,19}\b/g, '[card]')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, '[phone]');
}
