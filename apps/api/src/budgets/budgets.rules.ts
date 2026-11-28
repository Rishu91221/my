/**
 * Project budgets (blueprint section 9). Pure rules: validation and summary.
 * Money is integer paise throughout. Spend comes from expenses tagged to the project.
 */
import { EXPENSE_CATEGORIES } from '../finance/finance.math';

export const MAX_BUDGET_AMOUNT_MINOR = 100_000_000_000; // 1 billion rupees, a sanity ceiling

export interface BudgetLine {
  category: string;
  amountMinor: number;
}

export interface BudgetRow {
  category: string;
  budgetMinor: number;
  spentMinor: number;
  remainingMinor: number;
  /** Null when there is no budget for the category. */
  percentUsed: number | null;
  overspent: boolean;
}

export interface BudgetSummary {
  rows: BudgetRow[];
  totalBudgetMinor: number;
  totalSpentMinor: number;
  totalRemainingMinor: number;
  overspent: boolean;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

/** Accepts a list of lines. Categories must be known and unique, and amounts must be whole, non-negative paise. */
export function validateBudgetLines(input: unknown): Result<BudgetLine[]> {
  if (!Array.isArray(input)) return { ok: false, error: 'Budget lines must be a list' };
  if (input.length > EXPENSE_CATEGORIES.length) return { ok: false, error: 'Too many budget lines' };
  const seen = new Set<string>();
  const lines: BudgetLine[] = [];
  for (const raw of input as unknown[]) {
    if (!raw || typeof raw !== 'object') return { ok: false, error: 'Each budget line must be an object' };
    const { category, amountMinor } = raw as Record<string, unknown>;
    if (typeof category !== 'string' || !(EXPENSE_CATEGORIES as readonly string[]).includes(category)) {
      return { ok: false, error: 'Unknown budget category' };
    }
    if (seen.has(category)) return { ok: false, error: `Category ${category} appears more than once` };
    seen.add(category);
    if (typeof amountMinor !== 'number' || !Number.isSafeInteger(amountMinor) || amountMinor < 0 || amountMinor > MAX_BUDGET_AMOUNT_MINOR) {
      return { ok: false, error: 'Budget amounts must be whole paise between 0 and the ceiling' };
    }
    lines.push({ category, amountMinor });
  }
  return { ok: true, value: lines };
}

/**
 * Compare each category's budget with what has been spent on it. Categories with a budget or spend appear.
 * Spend in a category with no budget counts as overspent, because nothing was allowed for it.
 */
export function summarizeBudget(lines: BudgetLine[], spentByCategory: Record<string, number>): BudgetSummary {
  const budgetBy = new Map(lines.map((l) => [l.category, l.amountMinor]));
  const rows: BudgetRow[] = [];
  for (const category of EXPENSE_CATEGORIES) {
    const budgetMinor = budgetBy.get(category) ?? 0;
    const spentMinor = spentByCategory[category] ?? 0;
    if (budgetMinor === 0 && spentMinor === 0) continue;
    rows.push({
      category,
      budgetMinor,
      spentMinor,
      remainingMinor: budgetMinor - spentMinor,
      percentUsed: budgetMinor > 0 ? Math.round((spentMinor / budgetMinor) * 1000) / 10 : null,
      overspent: spentMinor > budgetMinor,
    });
  }
  const totalBudgetMinor = rows.reduce((sum, r) => sum + r.budgetMinor, 0);
  const totalSpentMinor = rows.reduce((sum, r) => sum + r.spentMinor, 0);
  return {
    rows,
    totalBudgetMinor,
    totalSpentMinor,
    totalRemainingMinor: totalBudgetMinor - totalSpentMinor,
    overspent: totalSpentMinor > totalBudgetMinor || rows.some((r) => r.overspent),
  };
}
