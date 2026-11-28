/**
 * Catalogue rules for services and industries (blueprint sections 3 and 4). Pure: no I/O and no
 * framework imports. Decides how entries are keyed, what a stored entry looks like, which fields the
 * public may see, and whether a save or publish is allowed.
 */
import {
  BLUEPRINT_INDUSTRIES,
  BLUEPRINT_SERVICES,
  isValidSlug,
  validateServiceRecord,
  type ServiceRecord,
} from './service-catalogue.rules';

export const CATALOGUE_KINDS = ['services', 'industries'] as const;
export type CatalogueKind = (typeof CATALOGUE_KINDS)[number];

export const CONTENT_STATUSES = ['draft', 'published'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const MIN_CHALLENGES = 3;
export const MIN_SOLUTIONS = 3;
export const MIN_INDUSTRY_FAQS = 4;
export const MIN_INDUSTRY_DESCRIPTION = 80;

export interface IndustryRecord {
  slug: string;
  name: string;
  summary: string;
  description: string;
  challenges: string[];
  solutions: string[];
  faqs: { question: string; answer: string }[];
  relatedServices: string[];
}

export type CatalogueRecord = ServiceRecord | IndustryRecord;

/** What is stored in content_entries.data for one entry. */
export interface StoredEntry {
  status: ContentStatus;
  record: CatalogueRecord;
}

export function isCatalogueKind(value: unknown): value is CatalogueKind {
  return typeof value === 'string' && (CATALOGUE_KINDS as readonly string[]).includes(value);
}

/** Services are stored as service.<slug>, industries as industry.<slug>. */
export function contentKey(kind: CatalogueKind, slug: string): string {
  return `${kind === 'services' ? 'service' : 'industry'}.${slug}`;
}

export function blueprintSlugs(kind: CatalogueKind): string[] {
  return (kind === 'services' ? BLUEPRINT_SERVICES : BLUEPRINT_INDUSTRIES).map((s) => s.slug);
}

export function isBlueprintSlug(kind: CatalogueKind, slug: unknown): slug is string {
  return typeof slug === 'string' && isValidSlug(slug) && blueprintSlugs(kind).includes(slug);
}

const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/** Returns the problems with one industry record. An empty array means the record is complete. */
export function validateIndustryRecord(record: unknown): string[] {
  if (typeof record !== 'object' || record === null) return ['record is not an object'];
  const r = record as Record<string, unknown>;
  const problems: string[] = [];

  if (!isValidSlug(r.slug)) problems.push('slug must be lowercase letters, digits and single hyphens');
  if (!nonEmpty(r.name)) problems.push('name is required');
  if (!nonEmpty(r.summary)) problems.push('summary is required');
  if (!nonEmpty(r.description) || r.description.trim().length < MIN_INDUSTRY_DESCRIPTION) {
    problems.push(`description must be at least ${MIN_INDUSTRY_DESCRIPTION} characters`);
  }
  if (!Array.isArray(r.challenges) || r.challenges.length < MIN_CHALLENGES || !r.challenges.every(nonEmpty)) {
    problems.push(`at least ${MIN_CHALLENGES} challenges are required, each non-empty`);
  }
  if (!Array.isArray(r.solutions) || r.solutions.length < MIN_SOLUTIONS || !r.solutions.every(nonEmpty)) {
    problems.push(`at least ${MIN_SOLUTIONS} solutions are required, each non-empty`);
  }
  if (!Array.isArray(r.faqs) || r.faqs.length < MIN_INDUSTRY_FAQS) {
    problems.push(`at least ${MIN_INDUSTRY_FAQS} FAQs are required`);
  } else {
    r.faqs.forEach((f, i) => {
      const faq = f as { question?: unknown; answer?: unknown } | null;
      if (!faq || !nonEmpty(faq.question) || !faq.question.trim().endsWith('?')) {
        problems.push(`FAQ ${i + 1} needs a question ending in "?"`);
      }
      if (!faq || !nonEmpty(faq.answer)) problems.push(`FAQ ${i + 1} needs an answer`);
    });
  }
  const known = new Set(BLUEPRINT_SERVICES.map((s) => s.slug));
  if (
    !Array.isArray(r.relatedServices) ||
    r.relatedServices.length < 1 ||
    !r.relatedServices.every((s) => typeof s === 'string' && known.has(s))
  ) {
    problems.push('related services must name at least one blueprint service');
  }
  return problems;
}

export function validateRecord(kind: CatalogueKind, record: unknown): string[] {
  return kind === 'services' ? validateServiceRecord(record) : validateIndustryRecord(record);
}

/** Reads the stored envelope. Anything malformed is treated as absent rather than served. */
export function parseStored(data: unknown): StoredEntry | null {
  if (typeof data !== 'object' || data === null) return null;
  const d = data as { status?: unknown; record?: unknown };
  if (!(CONTENT_STATUSES as readonly unknown[]).includes(d.status)) return null;
  if (typeof d.record !== 'object' || d.record === null) return null;
  return { status: d.status as ContentStatus, record: d.record as CatalogueRecord };
}

/**
 * The fields a visitor may see. Enquiry owner and the linked work item id are internal, so they are
 * removed. Only the response time is shown.
 */
export function toPublicRecord(kind: CatalogueKind, record: CatalogueRecord): Record<string, unknown> {
  if (kind === 'industries') return { ...(record as IndustryRecord) };
  const s = record as ServiceRecord;
  return {
    slug: s.slug,
    name: s.name,
    summary: s.summary,
    description: s.description,
    deliverables: s.deliverables,
    features: s.features,
    technologies: s.technologies,
    faqs: s.faqs,
    caseStudy: { kind: s.caseStudy.kind },
    pricing: { model: s.pricing.model, basis: s.pricing.basis },
    enquiry: { firstResponseHours: s.enquiry.firstResponseHours },
  };
}

/** A save is allowed only when the record is complete and its slug matches the URL. */
export function planSave(
  kind: CatalogueKind,
  slug: string,
  record: unknown,
): { ok: true } | { ok: false; problems: string[] } {
  const problems = validateRecord(kind, record);
  if (typeof record === 'object' && record !== null && (record as { slug?: unknown }).slug !== slug) {
    problems.push('record slug must match the URL');
  }
  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}

/** Saving always returns the entry to draft. A change goes live only after an explicit publish. */
export function statusAfterSave(): ContentStatus {
  return 'draft';
}
