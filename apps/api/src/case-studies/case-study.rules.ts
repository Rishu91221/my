/**
 * Case studies and portfolio records (blueprint section 2: portfolio, project case studies; section 13: case-study and
 * portfolio management). Pure rules: no I/O, no framework imports.
 *
 * Lifecycle matches the blog: draft, published, archived. Publishing needs the outcome written up, so no case study goes
 * live without the result a visitor is looking for. Editing a published case study returns it to draft.
 */
import { isSafeImage, validateSlug } from '../cms/document.rules';

export const CASE_STATUSES = ['draft', 'published', 'archived'] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];
export const MAX_METRICS = 6;
export const MAX_TAGS = 30;
export const MAX_GALLERY = 12;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

export type Metric = { label: string; value: string };
export type CaseInput = {
  slug: string;
  title: string;
  clientName: string | null;
  industry: string | null;
  summary: string;
  challenge: string | null;
  approach: string | null;
  outcome: string | null;
  metrics: Metric[];
  technologies: string[];
  services: string[];
  heroUrl: string | null;
  gallery: string[];
  videoId: number | null;
  featured: boolean;
  sortOrder: number;
};
export type Result<T> = { ok: true; value: T } | { ok: false; problems: string[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function readText(value: unknown, field: string, max: number, problems: string[]): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    problems.push(`${field} must be text`);
    return null;
  }
  const s = value.trim();
  if (s === '') return null;
  if (s.length > max) {
    problems.push(`${field} must be at most ${max} characters`);
    return null;
  }
  if (CONTROL.test(s)) {
    problems.push(`${field} contains a control character`);
    return null;
  }
  return s;
}

function readList(value: unknown, field: string, max: number, itemMax: number, problems: string[]): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    problems.push(`${field} must be a list`);
    return [];
  }
  if (value.length > max) {
    problems.push(`${field} can have at most ${max} items`);
    return [];
  }
  const out: string[] = [];
  value.forEach((item, i) => {
    const s = readText(item, `${field} item ${i + 1}`, itemMax, problems);
    if (s) out.push(s);
  });
  return out;
}

export function validateCaseStudy(input: unknown): Result<CaseInput> {
  if (!isObj(input)) return { ok: false, problems: ['The case study must be an object'] };
  const problems: string[] = [];
  const slug = validateSlug(input.slug);
  if (!slug) problems.push('Address (slug) must use lower-case letters, numbers and single hyphens');
  const title = readText(input.title, 'Title', 160, problems);
  if (!title) problems.push('Title is required');
  const summary = readText(input.summary, 'Summary', 400, problems);
  if (!summary) problems.push('Summary is required');
  const clientName = readText(input.clientName, 'Client name', 120, problems);
  const industry = readText(input.industry, 'Industry', 80, problems);
  const challenge = readText(input.challenge, 'Challenge', 4000, problems);
  const approach = readText(input.approach, 'Approach', 4000, problems);
  const outcome = readText(input.outcome, 'Outcome', 4000, problems);

  const metricsRaw = input.metrics ?? [];
  const metrics: Metric[] = [];
  if (!Array.isArray(metricsRaw)) problems.push('Metrics must be a list');
  else if (metricsRaw.length > MAX_METRICS) problems.push(`A case study can show at most ${MAX_METRICS} metrics`);
  else {
    metricsRaw.forEach((m, i) => {
      if (!isObj(m)) {
        problems.push(`Metric ${i + 1} must have a label and a value`);
        return;
      }
      const label = readText(m.label, `Metric ${i + 1} label`, 60, problems);
      const value = readText(m.value, `Metric ${i + 1} value`, 40, problems);
      if (label && value) metrics.push({ label, value });
    });
  }

  const technologies = readList(input.technologies, 'Technologies', MAX_TAGS, 40, problems);
  const services = readList(input.services, 'Services', 12, 60, problems);

  const heroUrl = readText(input.heroUrl, 'Hero image', 500, problems);
  if (heroUrl && !isSafeImage(heroUrl)) problems.push('Hero image must be a path on this site or an https address');
  const galleryRaw = readList(input.gallery, 'Gallery', MAX_GALLERY, 500, problems);
  const gallery = galleryRaw.filter((u) => {
    if (isSafeImage(u)) return true;
    problems.push('Gallery images must be paths on this site or https addresses');
    return false;
  });

  let videoId: number | null = null;
  if (input.videoId !== undefined && input.videoId !== null && input.videoId !== '') {
    const n = Number(input.videoId);
    if (!Number.isInteger(n) || n <= 0) problems.push('The linked video is not valid');
    else videoId = n;
  }
  const featured = input.featured === true;
  let sortOrder = 0;
  if (input.sortOrder !== undefined && input.sortOrder !== null && input.sortOrder !== '') {
    const n = Number(input.sortOrder);
    if (!Number.isInteger(n) || n < 0 || n > 9999) problems.push('Sort order must be a whole number from 0 to 9999');
    else sortOrder = n;
  }

  if (problems.length > 0 || !slug || !title || !summary) return { ok: false, problems };
  return {
    ok: true,
    value: { slug, title, clientName, industry, summary, challenge, approach, outcome, metrics, technologies, services, heroUrl, gallery, videoId, featured, sortOrder },
  };
}

/** Publishing needs the outcome, the result a visitor came to see. */
export function publishProblems(row: { outcome: string | null; summary: string }): string[] {
  const problems: string[] = [];
  if (!row.summary.trim()) problems.push('Add a summary before publishing');
  if (!row.outcome || !row.outcome.trim()) problems.push('Write up the outcome before publishing. It is the result visitors look for.');
  return problems;
}

/** A published case study is visible from the moment it is published. */
export function isPubliclyVisible(row: { status: string; publishedAt: Date | null }, now: Date): boolean {
  return row.status === 'published' && row.publishedAt !== null && row.publishedAt.getTime() <= now.getTime();
}

/** Any edit to a published case study returns it to draft. Archived stays archived until restored. */
export function statusAfterEdit(status: string): CaseStatus {
  return status === 'archived' ? 'archived' : 'draft';
}
