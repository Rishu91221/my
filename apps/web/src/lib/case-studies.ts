/**
 * Case studies and portfolio data for the public site (blueprint section 2: portfolio, project case studies). Public reads
 * go to the API, which returns only published, visible records. Types mirror apps/api/src/case-studies/case-study.rules.ts.
 */
import { publicHostHeader } from './public-host';
import type { VideoView } from '@/components/media/VideoEmbed';

const API_URL = (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');

export type CaseMetric = { label: string; value: string };
export type CaseStudySummary = {
  id: number;
  slug: string;
  title: string;
  clientName: string | null;
  industry: string | null;
  summary: string;
  heroUrl: string | null;
  metrics: CaseMetric[];
  technologies: string[];
  services: string[];
  featured: boolean;
  publishedAt: string;
};
export type CaseStudy = CaseStudySummary & {
  challenge: string | null;
  approach: string | null;
  outcome: string | null;
  gallery: string[];
  video: VideoView | null;
};

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, { headers: publicHostHeader(), next: { revalidate: 60 } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** Every published case study, featured first. Null when the API cannot be reached. */
export function readCaseStudies(): Promise<CaseStudySummary[] | null> {
  return getJson<CaseStudySummary[]>('/v1/case-studies');
}

export function readCaseStudy(slug: string): Promise<CaseStudy | null> {
  return getJson<CaseStudy>(`/v1/case-studies/${encodeURIComponent(slug)}`);
}
