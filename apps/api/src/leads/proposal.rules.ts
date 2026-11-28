/**
 * Proposal request rules (blueprint section 5). Pure: no I/O and no framework imports.
 * A proposal request is a lead that names the services wanted and a rough timeline. The details are stored in
 * the lead's message, so no table change is needed.
 */

/** The 29 blueprint services, by the slug the catalogue uses. proposal.rules.test.cjs checks this list against the catalogue. */
export const PROPOSAL_SERVICE_SLUGS = [
  'website', 'web-app', 'e-commerce', 'mobile-application', 'mobile-android', 'mobile-ios', 'mobile-cross-platform',
  'desktop', 'saas', 'enterprise-software', 'crm', 'erp', 'hrms-lms', 'custom-dashboards', 'ai-applications', 'ai-agents',
  'api-integration', 'ui-ux-design', 'product-design', 'branding', 'seo', 'digital-marketing', 'cloud', 'devops',
  'database', 'cybersecurity', 'qa', 'maintenance', 'legacy-modernization',
] as const;

export const PROPOSAL_TIMELINES = {
  asap: 'As soon as possible',
  '1-3-months': '1 to 3 months',
  '3-6-months': '3 to 6 months',
  later: 'Later, still planning',
} as const;
export type ProposalTimeline = keyof typeof PROPOSAL_TIMELINES;

export const MAX_PROPOSAL_SERVICES = 5;

/** Keeps the services the visitor picked that are in the catalogue, once each, in the order picked. */
export function cleanServiceSlugs(raw: readonly string[]): string[] {
  const known = new Set<string>(PROPOSAL_SERVICE_SLUGS);
  const out: string[] = [];
  for (const s of raw) {
    if (known.has(s) && !out.includes(s)) out.push(s);
  }
  return out.slice(0, MAX_PROPOSAL_SERVICES);
}

/** The text stored in the lead's message: a short scope block, then what the visitor wrote. */
export function proposalMessage(services: readonly string[], timeline: ProposalTimeline, message: string): string {
  return [
    'Proposal request',
    `Services: ${services.join(', ')}`,
    `Timeline: ${PROPOSAL_TIMELINES[timeline]}`,
    '',
    message,
  ].join('\n');
}
