/**
 * Catalogue types and the public read used by the service and industry pages.
 * The API returns only published entries, so a draft can never reach a visitor.
 */
export type CatalogueKind = 'services' | 'industries';

export interface CatalogueFaq {
  question: string;
  answer: string;
}

export interface PublicServiceRecord {
  slug: string;
  name: string;
  summary: string;
  description: string;
  deliverables: string[];
  features: string[];
  technologies: string[];
  faqs: CatalogueFaq[];
  caseStudy: { kind: 'linked' | 'none' };
  pricing: { model: string; basis: string };
  enquiry: { firstResponseHours: number };
}

export interface PublicIndustryRecord {
  slug: string;
  name: string;
  summary: string;
  description: string;
  challenges: string[];
  solutions: string[];
  faqs: CatalogueFaq[];
  relatedServices: string[];
}

export const PRICING_LABEL: Record<string, string> = {
  fixed: 'Fixed price',
  milestone: 'Milestone-based',
  retainer: 'Monthly retainer',
  'estimate-led': 'Estimate after scoping',
};

import { publicHostHeader } from './public-host';

const API_URL = (
  process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
).replace(/\/$/, '');

/** Returns the published entry, or null when it is unpublished, unknown, or the API is unreachable. */
export async function getPublicCatalogueEntry<T>(kind: CatalogueKind, slug: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}/v1/catalogue/${kind}/${encodeURIComponent(slug)}`, {
      headers: publicHostHeader(),
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
