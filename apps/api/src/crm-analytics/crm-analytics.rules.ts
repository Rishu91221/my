/**
 * CRM analytics (blueprint section 6: sales forecasting, lost opportunity analysis, customer segmentation, proposal
 * tracking, CRM reporting). Pure rules: no I/O, no framework imports, so every figure here is checked by tests.
 *
 * Money is held in minor units (paise, cents) as the CRM stores it. Figures are never added across currencies: every
 * total is returned per currency.
 */

export const STAGE_WEIGHT: Record<string, number> = {
  new: 0.1,
  qualified: 0.25,
  proposal: 0.5,
  negotiation: 0.75,
  won: 1,
  lost: 0,
};
export const OPEN_STAGE_NAMES = ['new', 'qualified', 'proposal', 'negotiation'] as const;

export type OpportunityRow = {
  stage: string;
  valueMinor: number;
  currency: string;
  owner: string | null;
  lostReason: string | null;
  industry: string | null;
};

export type ForecastLine = { currency: string; pipeline: number; weighted: number; won: number; openCount: number };
export type LostLine = { reason: string; count: number; valueMinor: number; share: number };
export type SegmentLine = { industry: string; openCount: number; openValueMinor: number; wonCount: number; wonValueMinor: number };

const UNASSIGNED = 'Unassigned';
const NOT_RECORDED = 'Not recorded';

function byCurrency<T>(rows: OpportunityRow[], make: (currency: string) => T): Map<string, T> {
  const out = new Map<string, T>();
  for (const r of rows) {
    if (!out.has(r.currency)) out.set(r.currency, make(r.currency));
  }
  return out;
}

/** Open pipeline, probability-weighted pipeline, and won value, per currency. */
export function forecast(rows: OpportunityRow[]): ForecastLine[] {
  const totals = new Map<string, ForecastLine>();
  for (const r of rows) {
    const t = totals.get(r.currency) ?? { currency: r.currency, pipeline: 0, weighted: 0, won: 0, openCount: 0 };
    const weight = STAGE_WEIGHT[r.stage] ?? 0;
    if (r.stage === 'won') {
      t.won += r.valueMinor;
    } else if (r.stage !== 'lost') {
      t.pipeline += r.valueMinor;
      t.weighted += Math.round(r.valueMinor * weight);
      t.openCount += 1;
    }
    totals.set(r.currency, t);
  }
  return [...totals.values()].sort((a, b) => a.currency.localeCompare(b.currency));
}

/** Lost deals grouped by the reason recorded when they were lost. Largest value first. */
export function lostAnalysis(rows: OpportunityRow[]): LostLine[] {
  const lost = rows.filter((r) => r.stage === 'lost');
  const groups = new Map<string, { count: number; valueMinor: number }>();
  for (const r of lost) {
    const reason = r.lostReason && r.lostReason.trim() ? r.lostReason.trim() : NOT_RECORDED;
    const g = groups.get(reason) ?? { count: 0, valueMinor: 0 };
    g.count += 1;
    g.valueMinor += r.valueMinor;
    groups.set(reason, g);
  }
  const total = lost.length;
  return [...groups.entries()]
    .map(([reason, g]) => ({ reason, count: g.count, valueMinor: g.valueMinor, share: total === 0 ? 0 : g.count / total }))
    .sort((a, b) => b.valueMinor - a.valueMinor || a.reason.localeCompare(b.reason));
}

/** Customers grouped by industry: open pipeline and won value, so sales can see where the business is coming from. */
export function segments(rows: OpportunityRow[]): SegmentLine[] {
  const groups = new Map<string, SegmentLine>();
  for (const r of rows) {
    if (r.stage === 'lost') continue;
    const industry = r.industry && r.industry.trim() ? r.industry.trim() : UNASSIGNED;
    const g = groups.get(industry) ?? { industry, openCount: 0, openValueMinor: 0, wonCount: 0, wonValueMinor: 0 };
    if (r.stage === 'won') {
      g.wonCount += 1;
      g.wonValueMinor += r.valueMinor;
    } else {
      g.openCount += 1;
      g.openValueMinor += r.valueMinor;
    }
    groups.set(industry, g);
  }
  return [...groups.values()].sort((a, b) => b.openValueMinor - a.openValueMinor || a.industry.localeCompare(b.industry));
}

export type QuoteRow = { opportunityId: number | null; status: string };

/** How many quotes are in each state for the open opportunities, so proposals that stall are easy to see. */
export function proposalStatus(quotes: QuoteRow[], openOpportunityIds: Set<number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const q of quotes) {
    if (q.opportunityId === null || !openOpportunityIds.has(q.opportunityId)) continue;
    out[q.status] = (out[q.status] ?? 0) + 1;
  }
  return out;
}

/** Parse a stored money value. Values are whole minor units; anything else is treated as zero rather than guessed at. */
export function toMinor(raw: unknown): number {
  const n = typeof raw === 'bigint' ? Number(raw) : typeof raw === 'number' ? raw : Number(raw);
  return Number.isSafeInteger(n) ? n : 0;
}

export { byCurrency };
