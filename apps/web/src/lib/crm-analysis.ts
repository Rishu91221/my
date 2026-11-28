/**
 * Pure analysis for the CRM lost-deal and segmentation screens (blueprint section 6).
 * Money is integer paise, as stored. Nothing here does I/O, so each rule can be tested directly.
 */

export interface DealRow {
  id: number;
  title: string;
  stage: string;
  valueMinor: number;
  source: string | null;
  owner: string | null;
  contactId: number;
  lostReason: string | null;
  updatedAt: string;
}

/** Under Rs 50,000, from Rs 50,000 to under Rs 5 lakh, and Rs 5 lakh and above. Bounds are in paise. */
export const VALUE_BANDS = [
  { label: 'Under ₹50,000', maxExclusive: 5_000_000 },
  { label: '₹50,000 to under ₹5 lakh', maxExclusive: 50_000_000 },
  { label: '₹5 lakh and above', maxExclusive: Number.POSITIVE_INFINITY },
] as const;

export function valueBand(valueMinor: number): string {
  const band = VALUE_BANDS.find((b) => valueMinor < b.maxExclusive);
  return (band ?? VALUE_BANDS[VALUE_BANDS.length - 1]).label;
}

/** Lost reasons are grouped without case or spacing differences. The first wording seen is shown. */
export function reasonKey(reason: string | null): string {
  const cleaned = (reason ?? '').trim().replace(/\s+/g, ' ');
  return cleaned.length === 0 ? '' : cleaned.toLowerCase();
}

export interface ReasonGroup {
  reason: string;
  count: number;
  valueMinor: number;
  dealIds: number[];
}

export interface LostSummary {
  count: number;
  valueMinor: number;
  reasons: ReasonGroup[];
}

/** Summarises lost deals: totals, and how often each reason was given, most common first. */
export function summarizeLost(deals: DealRow[]): LostSummary {
  const lost = deals.filter((d) => d.stage === 'lost');
  const groups = new Map<string, ReasonGroup>();
  for (const d of lost) {
    const key = reasonKey(d.lostReason) || '__none__';
    const shown = key === '__none__' ? 'No reason recorded' : (d.lostReason ?? '').trim().replace(/\s+/g, ' ');
    const g = groups.get(key) ?? { reason: shown, count: 0, valueMinor: 0, dealIds: [] };
    g.count += 1;
    g.valueMinor += d.valueMinor;
    g.dealIds.push(d.id);
    groups.set(key, g);
  }
  const reasons = [...groups.values()].sort((a, b) => b.count - a.count || b.valueMinor - a.valueMinor || a.reason.localeCompare(b.reason));
  return {
    count: lost.length,
    valueMinor: lost.reduce((sum, d) => sum + d.valueMinor, 0),
    reasons,
  };
}

export type Dimension = 'source' | 'owner' | 'stage' | 'band';

export interface Segment {
  label: string;
  count: number;
  valueMinor: number;
  contactIds: number[];
}

function dimensionValue(d: DealRow, dimension: Dimension): string {
  switch (dimension) {
    case 'source':
      return d.source?.trim() || 'Unknown source';
    case 'owner':
      return d.owner?.trim() || 'Unassigned';
    case 'stage':
      return d.stage;
    case 'band':
      return valueBand(d.valueMinor);
  }
}

/** Groups deals by one dimension. Each segment lists the contacts it contains, once each. */
export function segmentBy(deals: DealRow[], dimension: Dimension): Segment[] {
  const groups = new Map<string, Segment>();
  for (const d of deals) {
    const label = dimensionValue(d, dimension);
    const g = groups.get(label) ?? { label, count: 0, valueMinor: 0, contactIds: [] };
    g.count += 1;
    g.valueMinor += d.valueMinor;
    if (!g.contactIds.includes(d.contactId)) g.contactIds.push(d.contactId);
    groups.set(label, g);
  }
  return [...groups.values()].sort((a, b) => b.valueMinor - a.valueMinor || a.label.localeCompare(b.label));
}
