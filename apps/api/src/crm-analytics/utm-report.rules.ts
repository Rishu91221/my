/**
 * Lead source and campaign report (blueprint sections 5 and 6: campaign tracking and CRM reporting).
 * Pure: groups leads by UTM source and campaign. Leads with no UTM values fall into one "(none)" group,
 * so the totals always add up to the number of leads.
 */

export const UNATTRIBUTED = '(none)';

export interface UtmLeadRow {
  source: string | null;
  campaign: string | null;
  status: string;
  score: number;
}

export interface UtmLine {
  source: string;
  campaign: string;
  leads: number;
  converted: number;
  /** Percent of leads converted, one decimal place. */
  conversionRate: number;
  /** Average lead score, one decimal place. */
  avgScore: number;
}

const clean = (value: string | null): string => {
  const v = value?.trim();
  return v ? v : UNATTRIBUTED;
};

/** Most leads first, then by source and campaign so the order is stable. */
export function utmBreakdown(rows: UtmLeadRow[]): UtmLine[] {
  const groups = new Map<string, { source: string; campaign: string; leads: number; converted: number; scoreSum: number }>();
  for (const row of rows) {
    const source = clean(row.source);
    const campaign = clean(row.campaign);
    const key = `${source}\u0000${campaign}`;
    const group = groups.get(key) ?? { source, campaign, leads: 0, converted: 0, scoreSum: 0 };
    group.leads += 1;
    if (row.status === 'converted') group.converted += 1;
    group.scoreSum += Number.isFinite(row.score) ? row.score : 0;
    groups.set(key, group);
  }
  return [...groups.values()]
    .map((g) => ({
      source: g.source,
      campaign: g.campaign,
      leads: g.leads,
      converted: g.converted,
      conversionRate: Math.round((g.converted / g.leads) * 1000) / 10,
      avgScore: Math.round((g.scoreSum / g.leads) * 10) / 10,
    }))
    .sort((a, b) => b.leads - a.leads || a.source.localeCompare(b.source) || a.campaign.localeCompare(b.campaign));
}
