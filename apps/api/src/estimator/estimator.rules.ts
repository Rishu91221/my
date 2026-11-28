/**
 * Budget estimator rules (blueprint section 5). Pure: no I/O and no framework imports.
 * Prices are indicative, in INR, and the estimate is not a quote. The web page reads these tables from the API,
 * so the numbers exist in one place only.
 */

export const PROJECT_TYPES = [
  { id: 'website', label: 'Marketing website', base: 15000 },
  { id: 'ecommerce', label: 'E-commerce store', base: 40000 },
  { id: 'software', label: 'Custom software or SaaS', base: 100000 },
  { id: 'ai', label: 'AI and automation', base: 50000 },
] as const;

export const FEATURES = [
  { id: 'cms', label: 'Content management (blog and editable pages)', cost: 5000 },
  { id: 'auth', label: 'User accounts and login', cost: 15000 },
  { id: 'payments', label: 'Payment gateway', cost: 10000 },
  { id: 'dashboard', label: 'Admin dashboard', cost: 20000 },
  { id: 'ai_chat', label: 'AI chat assistant', cost: 15000 },
  { id: 'api', label: 'Third-party API integrations', cost: 10000 },
] as const;

/** Budget bands in INR. A null max means no upper limit. */
export const BUDGETS = [
  { id: '15k', label: '₹15,000 to ₹30,000', min: 15000, max: 30000 },
  { id: '30k', label: '₹30,000 to ₹50,000', min: 30000, max: 50000 },
  { id: '50k', label: '₹50,000 to ₹1,00,000', min: 50000, max: 100000 },
  { id: '1L', label: '₹1,00,000 to ₹3,00,000', min: 100000, max: 300000 },
  { id: '3L', label: '₹3,00,000 and above', min: 300000, max: null },
] as const;

export const MAX_ESTIMATE_FEATURES = 6;

export type ProjectTypeId = (typeof PROJECT_TYPES)[number]['id'];
export type FeatureId = (typeof FEATURES)[number]['id'];
export type BudgetId = (typeof BUDGETS)[number]['id'];
export type BudgetFit = 'within' | 'below' | 'above';

export type Estimate = {
  type: { id: ProjectTypeId; label: string; base: number };
  features: { id: FeatureId; label: string; cost: number }[];
  total: number;
  budget: { id: BudgetId; label: string } | null;
  /** within: the estimate sits inside the chosen band. below: under it. above: over it. Null when no budget was chosen. */
  budgetFit: BudgetFit | null;
};

/** Drops repeated feature ids and keeps the order picked. Unknown ids are reported, not silently removed. */
export function uniqueFeatureIds(raw: readonly string[]): { ids: FeatureId[]; unknown: string[] } {
  const known = new Set<string>(FEATURES.map((f) => f.id));
  const ids: FeatureId[] = [];
  const unknown: string[] = [];
  for (const id of raw) {
    if (!known.has(id)) unknown.push(id);
    else if (!ids.includes(id as FeatureId)) ids.push(id as FeatureId);
  }
  return { ids, unknown };
}

/** Budget estimate for a project type, chosen features and an optional budget band. Same as `estimate`, under the blueprint name. */
export function estimateBudget(input: { type: ProjectTypeId; features: readonly FeatureId[]; budget?: BudgetId | null }): Estimate {
  return estimate(input);
}

export function estimate(input: { type: ProjectTypeId; features: readonly FeatureId[]; budget?: BudgetId | null }): Estimate {
  const type = PROJECT_TYPES.find((t) => t.id === input.type);
  if (!type) throw new Error(`unknown project type ${input.type}`);
  const features = input.features.map((id) => {
    const f = FEATURES.find((x) => x.id === id);
    if (!f) throw new Error(`unknown feature ${id}`);
    return { id: f.id, label: f.label, cost: f.cost };
  });
  const total = type.base + features.reduce((sum, f) => sum + f.cost, 0);
  const band = input.budget ? BUDGETS.find((b) => b.id === input.budget) ?? null : null;
  let budgetFit: BudgetFit | null = null;
  if (band) {
    if (band.max !== null && total > band.max) budgetFit = 'above';
    else if (total < band.min) budgetFit = 'below';
    else budgetFit = 'within';
  }
  return {
    type: { ...type },
    features,
    total,
    budget: band ? { id: band.id, label: band.label } : null,
    budgetFit,
  };
}

/** Plain text for the lead's message, so the sales team sees the same breakdown the visitor saw. */
export function estimateText(e: Estimate): string {
  const lines = [
    'Budget estimate',
    `Project: ${e.type.label} (base ₹${e.type.base.toLocaleString('en-IN')})`,
    ...e.features.map((f) => `Feature: ${f.label} (₹${f.cost.toLocaleString('en-IN')})`),
    `Estimated total: ₹${e.total.toLocaleString('en-IN')}`,
  ];
  if (e.budget) lines.push(`Chosen budget: ${e.budget.label} (estimate is ${e.budgetFit})`);
  lines.push('Indicative only, not a quote.');
  return lines.join('\n');
}
