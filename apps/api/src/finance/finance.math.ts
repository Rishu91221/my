/** Profitability and expense helpers. Money is integer paise throughout. Pure, so it can be tested directly. */

export const EXPENSE_CATEGORIES = ['software', 'hosting', 'contractors', 'travel', 'office', 'marketing', 'bank_fees', 'other'] as const;

export type MonthFigure = { month: string; revenueMinor: number; expenseMinor: number };

/** Revenue minus expenses per month, with a margin percentage that is null when there is no revenue. */
export function profitability(rows: MonthFigure[]) {
  return rows.map((r) => {
    const net = r.revenueMinor - r.expenseMinor;
    return {
      ...r,
      netMinor: net,
      marginPct: r.revenueMinor > 0 ? Math.round((net / r.revenueMinor) * 1000) / 10 : null,
    };
  });
}

export function totals(rows: { revenueMinor: number; expenseMinor: number }[]) {
  const revenueMinor = rows.reduce((s, r) => s + r.revenueMinor, 0);
  const expenseMinor = rows.reduce((s, r) => s + r.expenseMinor, 0);
  return { revenueMinor, expenseMinor, netMinor: revenueMinor - expenseMinor };
}

/** Validates an expense amount. Only positive whole paise are accepted, up to ₹1 crore per entry. */
export function validAmount(paise: number): boolean {
  return Number.isInteger(paise) && paise > 0 && paise <= 1_000_000_000;
}
