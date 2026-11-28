/**
 * Service catalogue rules (blueprint section 3). Pure: no I/O and no framework imports.
 *
 * A service record is stored through the content_entries mechanism. These rules decide whether a
 * record is complete enough to publish on /services/[slug] and whether the catalogue as a whole
 * covers every service the blueprint lists.
 */

export const PRICING_MODELS = ['fixed', 'milestone', 'retainer', 'estimate-led'] as const;
export type PricingModel = (typeof PRICING_MODELS)[number];

export const MIN_FAQS = 4;
export const MIN_DESCRIPTION_LENGTH = 80;
export const MIN_DELIVERABLES = 3;
export const MIN_FEATURES = 3;
export const MAX_FIRST_RESPONSE_HOURS = 72;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type CaseStudyRef = { kind: 'linked'; workItemId: string } | { kind: 'none' };

export interface ServiceFaq {
  question: string;
  answer: string;
}

export interface ServiceRecord {
  slug: string;
  name: string;
  summary: string;
  description: string;
  deliverables: string[];
  features: string[];
  technologies: string[];
  faqs: ServiceFaq[];
  caseStudy: CaseStudyRef;
  pricing: { model: PricingModel; basis: string };
  enquiry: { form: string; ownerRole: string; firstResponseHours: number };
}

/**
 * The services in blueprint section 3, in the blueprint's order and wording (29 entries).
 */
export const BLUEPRINT_SERVICES: ReadonlyArray<{ slug: string; name: string }> = [
  { slug: 'website', name: 'Website development' },
  { slug: 'web-app', name: 'Web application development' },
  { slug: 'e-commerce', name: 'E-commerce development' },
  { slug: 'mobile-application', name: 'Mobile application development' },
  { slug: 'mobile-android', name: 'Android development' },
  { slug: 'mobile-ios', name: 'iOS development' },
  { slug: 'mobile-cross-platform', name: 'Cross-platform development' },
  { slug: 'desktop', name: 'Desktop software and EXE development' },
  { slug: 'saas', name: 'SaaS platform development' },
  { slug: 'enterprise-software', name: 'Enterprise software' },
  { slug: 'crm', name: 'CRM development' },
  { slug: 'erp', name: 'ERP development' },
  { slug: 'hrms-lms', name: 'HRMS and LMS' },
  { slug: 'custom-dashboards', name: 'Custom dashboards' },
  { slug: 'ai-applications', name: 'AI application development' },
  { slug: 'ai-agents', name: 'AI agents and automation' },
  { slug: 'api-integration', name: 'API development and integration' },
  { slug: 'ui-ux-design', name: 'UI/UX design' },
  { slug: 'product-design', name: 'Product design' },
  { slug: 'branding', name: 'Branding and digital identity' },
  { slug: 'seo', name: 'SEO and technical SEO' },
  { slug: 'digital-marketing', name: 'Digital marketing' },
  { slug: 'cloud', name: 'Cloud engineering' },
  { slug: 'devops', name: 'DevOps and deployment' },
  { slug: 'database', name: 'Database engineering' },
  { slug: 'cybersecurity', name: 'Cybersecurity' },
  { slug: 'qa', name: 'Software testing and QA' },
  { slug: 'maintenance', name: 'Maintenance and support' },
  { slug: 'legacy-modernization', name: 'Legacy software modernization' },
];

/** The industries in blueprint section 4, in the blueprint's order (15 entries). */
export const BLUEPRINT_INDUSTRIES: ReadonlyArray<{ slug: string; name: string }> = [
  { slug: 'startups', name: 'Startups' },
  { slug: 'small-and-medium-businesses', name: 'Small and medium businesses' },
  { slug: 'large-enterprises', name: 'Large enterprises' },
  { slug: 'finance-fintech', name: 'Finance and FinTech' },
  { slug: 'healthcare', name: 'Healthcare' },
  { slug: 'education', name: 'Education' },
  { slug: 'retail', name: 'Retail' },
  { slug: 'e-commerce', name: 'E-commerce' },
  { slug: 'real-estate', name: 'Real estate' },
  { slug: 'manufacturing', name: 'Manufacturing' },
  { slug: 'logistics', name: 'Logistics' },
  { slug: 'hospitality', name: 'Hospitality' },
  { slug: 'media-entertainment', name: 'Media and entertainment' },
  { slug: 'professional-services', name: 'Professional services' },
  { slug: 'government-public-sector', name: 'Government and public-sector solutions' },
];

export function isValidSlug(slug: unknown): slug is string {
  return typeof slug === 'string' && slug.length <= 80 && SLUG_PATTERN.test(slug);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isStringList(v: unknown, min: number): v is string[] {
  return Array.isArray(v) && v.length >= min && v.every(isNonEmptyString);
}

/** Returns the problems with one record. An empty array means the record is complete. */
export function validateServiceRecord(record: unknown): string[] {
  const problems: string[] = [];
  if (typeof record !== 'object' || record === null) return ['record is not an object'];
  const r = record as Record<string, unknown>;

  if (!isValidSlug(r.slug)) problems.push('slug must be lowercase letters, digits and single hyphens');
  if (!isNonEmptyString(r.name)) problems.push('name is required');
  if (!isNonEmptyString(r.summary)) problems.push('summary is required');
  if (!isNonEmptyString(r.description) || r.description.trim().length < MIN_DESCRIPTION_LENGTH) {
    problems.push(`description must be at least ${MIN_DESCRIPTION_LENGTH} characters`);
  }
  if (!isStringList(r.deliverables, MIN_DELIVERABLES)) {
    problems.push(`at least ${MIN_DELIVERABLES} deliverables are required, each non-empty`);
  }
  if (!isStringList(r.features, MIN_FEATURES)) {
    problems.push(`at least ${MIN_FEATURES} features are required, each non-empty`);
  }
  if (!isStringList(r.technologies, 1)) problems.push('at least one technology is required');

  if (!Array.isArray(r.faqs) || r.faqs.length < MIN_FAQS) {
    problems.push(`at least ${MIN_FAQS} FAQs are required`);
  } else {
    r.faqs.forEach((f, i) => {
      const faq = f as Partial<ServiceFaq> | null;
      if (!faq || !isNonEmptyString(faq.question) || !faq.question.trim().endsWith('?')) {
        problems.push(`FAQ ${i + 1} needs a question ending in "?"`);
      }
      if (!faq || !isNonEmptyString(faq.answer)) problems.push(`FAQ ${i + 1} needs an answer`);
    });
  }

  const cs = r.caseStudy as CaseStudyRef | undefined;
  if (!cs || typeof cs !== 'object') {
    problems.push('case study must be linked to a work item or marked as none');
  } else if (cs.kind === 'linked') {
    if (!isNonEmptyString(cs.workItemId)) problems.push('a linked case study needs a work item id');
  } else if (cs.kind !== 'none') {
    problems.push('case study must be linked or none');
  }

  const pricing = r.pricing as { model?: unknown; basis?: unknown } | undefined;
  if (!pricing || !(PRICING_MODELS as readonly unknown[]).includes(pricing.model)) {
    problems.push(`pricing model must be one of ${PRICING_MODELS.join(', ')}`);
  }
  if (!pricing || !isNonEmptyString(pricing.basis)) problems.push('pricing needs a stated basis');

  const enquiry = r.enquiry as { form?: unknown; ownerRole?: unknown; firstResponseHours?: unknown } | undefined;
  if (!enquiry || !isNonEmptyString(enquiry.form)) problems.push('enquiry needs a form');
  if (!enquiry || !isNonEmptyString(enquiry.ownerRole)) problems.push('enquiry needs an owner role');
  if (
    !enquiry ||
    !Number.isInteger(enquiry.firstResponseHours) ||
    (enquiry.firstResponseHours as number) < 1 ||
    (enquiry.firstResponseHours as number) > MAX_FIRST_RESPONSE_HOURS
  ) {
    problems.push(`first response time must be a whole number of hours from 1 to ${MAX_FIRST_RESPONSE_HOURS}`);
  }

  return problems;
}

export interface CatalogueCheck {
  missing: string[];
  duplicates: string[];
  invalid: Array<{ slug: string; problems: string[] }>;
}

/** Compares stored records against the blueprint list. Nothing is complete until every check is empty. */
export function checkCatalogue(records: unknown[]): CatalogueCheck {
  const seen = new Map<string, number>();
  const invalid: CatalogueCheck['invalid'] = [];

  for (const rec of records) {
    const slug = typeof rec === 'object' && rec !== null ? String((rec as { slug?: unknown }).slug ?? '') : '';
    seen.set(slug, (seen.get(slug) ?? 0) + 1);
    const problems = validateServiceRecord(rec);
    if (problems.length > 0) invalid.push({ slug, problems });
  }

  const duplicates = [...seen.entries()].filter(([, n]) => n > 1).map(([slug]) => slug);
  const missing = BLUEPRINT_SERVICES.map((s) => s.slug).filter((slug) => !seen.has(slug));
  return { missing, duplicates, invalid };
}

/** Compares stored industry slugs against the blueprint list. */
export function checkIndustries(slugs: string[]): { missing: string[]; unknown: string[] } {
  const known = new Set(BLUEPRINT_INDUSTRIES.map((i) => i.slug));
  const present = new Set(slugs);
  return {
    missing: BLUEPRINT_INDUSTRIES.map((i) => i.slug).filter((s) => !present.has(s)),
    unknown: slugs.filter((s) => !known.has(s)),
  };
}

/** Turns a service name into a URL slug. Used by the admin editor when a slug is not supplied. */
export function slugFromName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
