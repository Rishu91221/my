/**
 * Landing-page campaign results (blueprint section 15). Pure rules.
 *
 * A row is one landing page and one campaign (matched by utm_campaign). Visits come from page_visits, enquiries and
 * conversions from leads (leads.source is the page, leads.utm_campaign the campaign). An attached campaign
 * (campaigns.landing_path) appears even before its first visit.
 */

export type LeadRow = { source: string | null; utmCampaign: string | null; status: string };
export type VisitRow = { path: string; utmCampaign: string | null; visits: number };
export type CampaignRow = { utmCampaign: string; name: string; landingPath: string | null };

export type LandingPageRow = {
  landingPage: string;
  campaign: string;
  campaignName: string | null;
  attached: boolean;
  visits: number;
  enquiries: number;
  converted: number;
  visitToEnquiryPct: number | null;
  enquiryConversionPct: number | null;
};

const pct = (part: number, whole: number): number | null =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : null;

/** The path of the page an enquiry came from. Full URLs keep only the path, and the query string is dropped. */
export function landingPathOf(source: string | null): string | null {
  if (!source) return null;
  const raw = source.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw, 'https://placeholder.invalid');
    const path = url.pathname.toLowerCase().replace(/\/+$/, '');
    return path.length > 0 ? path : '/';
  } catch {
    return null;
  }
}

export function landingPageResults(leads: LeadRow[], visits: VisitRow[], campaigns: CampaignRow[]): LandingPageRow[] {
  type Group = { landingPage: string; campaign: string; visits: number; enquiries: number; converted: number; attached: boolean };
  const groups = new Map<string, Group>();
  const group = (landingPage: string, campaign: string): Group => {
    const key = `${landingPage}\u0000${campaign}`;
    let g = groups.get(key);
    if (!g) {
      g = { landingPage, campaign, visits: 0, enquiries: 0, converted: 0, attached: false };
      groups.set(key, g);
    }
    return g;
  };

  for (const v of visits) {
    const campaign = v.utmCampaign?.trim().toLowerCase() ?? '';
    if (!campaign) continue;
    group(v.path, campaign).visits += v.visits;
  }

  for (const lead of leads) {
    const landingPage = landingPathOf(lead.source);
    const campaign = lead.utmCampaign?.trim().toLowerCase() ?? '';
    if (!landingPage || !campaign) continue;
    const g = group(landingPage, campaign);
    g.enquiries += 1;
    if (lead.status === 'converted') g.converted += 1;
  }

  for (const c of campaigns) {
    if (!c.landingPath) continue;
    const landingPage = landingPathOf(c.landingPath);
    if (!landingPage) continue;
    group(landingPage, c.utmCampaign.trim().toLowerCase()).attached = true;
  }

  const names = new Map(campaigns.map((c) => [c.utmCampaign.trim().toLowerCase(), c.name]));

  return [...groups.values()]
    .map((g) => ({
      landingPage: g.landingPage,
      campaign: g.campaign,
      campaignName: names.get(g.campaign) ?? null,
      attached: g.attached,
      visits: g.visits,
      enquiries: g.enquiries,
      converted: g.converted,
      visitToEnquiryPct: pct(g.enquiries, g.visits),
      enquiryConversionPct: pct(g.converted, g.enquiries),
    }))
    .sort((a, b) => b.visits - a.visits || b.enquiries - a.enquiries || a.landingPage.localeCompare(b.landingPage));
}
