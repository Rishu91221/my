/**
 * Transparent lead scoring. Each rule adds points, so a salesperson can see why a lead ranks high.
 * Scores are a sorting aid, not a decision: a person still qualifies the lead.
 */
export type ScoreInput = {
  budget?: string | null;
  message?: string | null;
  phone?: string | null;
  source?: string | null;
  email?: string | null;
};

const FREE_MAIL = new Set(['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'proton.me', 'rediffmail.com']);

export function scoreLead(input: ScoreInput): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  let score = 0;
  const add = (points: number, reason: string) => {
    score += points;
    reasons.push(`${reason} (+${points})`);
  };
  if (input.budget && input.budget.trim()) add(20, 'Budget given');
  if ((input.message ?? '').trim().length >= 100) add(10, 'Detailed message');
  if ((input.phone ?? '').trim()) add(10, 'Phone given');
  if (input.source && /estimator|pricing|audit/i.test(input.source)) add(15, 'Came from a buying page');
  const domain = (input.email ?? '').split('@')[1]?.toLowerCase();
  if (domain && !FREE_MAIL.has(domain)) add(15, 'Company email domain');
  return { score: Math.min(score, 100), reasons };
}

/** Probability used for the pipeline forecast. */
export const STAGE_PROBABILITY: Record<string, number> = {
  new: 0.1,
  qualified: 0.3,
  proposal: 0.5,
  negotiation: 0.7,
  won: 1,
  lost: 0,
};
