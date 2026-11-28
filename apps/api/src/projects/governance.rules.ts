/** Project governance (blueprint section 9): risk register, change requests and completion report. Pure rules. */

export const RISK_STATUSES = ['open', 'mitigated', 'closed'] as const;
export const CHANGE_STATUSES = ['requested', 'approved', 'rejected', 'applied'] as const;
export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type Result = { ok: true } | { ok: false; error: string };

export function validScale(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5;
}

/** Likelihood x impact, each 1 to 5. */
export function riskScore(likelihood: number, impact: number): number {
  return likelihood * impact;
}

export function riskLevel(score: number): RiskLevel {
  if (score >= 20) return 'critical';
  if (score >= 12) return 'high';
  if (score >= 6) return 'medium';
  return 'low';
}

/** Four-eyes rule: the person who asked for a change cannot approve or reject it. */
export function canDecideChange(status: string, requestedBy: string, decidedBy: string): Result {
  if (status !== 'requested') return { ok: false, error: 'Only a requested change can be decided' };
  if (requestedBy === decidedBy) return { ok: false, error: 'The person who requested a change cannot decide it' };
  return { ok: true };
}

export function canApplyChange(status: string): Result {
  return status === 'approved' ? { ok: true } : { ok: false, error: 'Only an approved change can be applied' };
}

export interface RiskInput {
  status: string;
  level: RiskLevel;
}
export interface ChangeInput {
  status: string;
  budgetImpactMinor: number;
}

/** Completion and exposure numbers for a project report. Budget impact counts approved and applied changes. */
export function completion(input: { tasksTotal: number; tasksDone: number; risks: RiskInput[]; changes: ChangeInput[] }) {
  const percentComplete = input.tasksTotal === 0 ? 0 : Math.round((input.tasksDone / input.tasksTotal) * 100);
  const openRisksByLevel: Record<RiskLevel, number> = { low: 0, medium: 0, high: 0, critical: 0 };
  for (const r of input.risks) {
    if (r.status === 'open') openRisksByLevel[r.level] += 1;
  }
  const approvedBudgetImpactMinor = input.changes
    .filter((c) => c.status === 'approved' || c.status === 'applied')
    .reduce((sum, c) => sum + c.budgetImpactMinor, 0);
  return {
    percentComplete,
    openRisksByLevel,
    approvedBudgetImpactMinor,
    appliedChanges: input.changes.filter((c) => c.status === 'applied').length,
  };
}
