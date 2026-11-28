/**
 * Blog (blueprint section 13: blog management, article categories, author management, draft and publishing
 * workflows, content scheduling). Pure rules: no I/O, no framework imports.
 *
 * An article is a draft, scheduled (a future publish time), published, or archived. Scheduling needs no worker: the
 * public list only returns articles whose publish time has passed. Any edit to a live or scheduled article returns it
 * to draft, so visitors only ever see a version that was published with a fresh 2FA code.
 */
import { isSafeImage, validateSlug } from '../cms/document.rules';

export const ARTICLE_STATUSES = ['draft', 'scheduled', 'published', 'archived'] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];
export const BODY_KINDS = ['heading', 'paragraph', 'list', 'quote', 'image', 'divider'] as const;
export const MAX_BODY_BLOCKS = 200;
export const MAX_LIST_ITEMS = 50;
/** A publish time this close to now counts as now, so "publish" and "schedule for a minute ahead" agree. */
export const SCHEDULE_GRACE_MS = 60_000;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

export type BodyBlock =
  | { kind: 'heading'; level: 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'quote'; text: string; cite: string | null }
  | { kind: 'image'; src: string; alt: string; caption: string | null }
  | { kind: 'divider' };

export type ArticleInput = {
  title: string;
  slug: string;
  excerpt: string | null;
  categoryId: number | null;
  authorId: number;
  coverImage: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  body: BodyBlock[];
};
export type CategoryInput = { name: string; slug: string; description: string | null };
export type AuthorInput = { name: string; slug: string; role: string | null; bio: string | null; avatarUrl: string | null };
export type Result<T> = { ok: true; value: T } | { ok: false; problems: string[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Trimmed plain text. Missing or blank values are a problem unless the field is optional, then they are null. */
function readText(value: unknown, field: string, max: number, problems: string[], optional: boolean): string | null {
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
    if (!optional) problems.push(`${field} is required`);
    return null;
  }
  if (typeof value !== 'string') {
    problems.push(`${field} must be text`);
    return null;
  }
  const s = value.trim();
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
const required = (value: unknown, field: string, max: number, problems: string[]): string =>
  readText(value, field, max, problems, false) ?? '';
const optional = (value: unknown, field: string, max: number, problems: string[]): string | null =>
  readText(value, field, max, problems, true);

/** A reference to another row (author, category). Whole numbers above zero only. */
function refId(value: unknown, field: string, problems: string[], isOptional: boolean): number | null {
  if (value === undefined || value === null || value === '') {
    if (!isOptional) problems.push(`${field} is required`);
    return null;
  }
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    problems.push(`${field} is not valid`);
    return null;
  }
  return n;
}

function imageAddress(value: unknown, field: string, problems: string[]): string | null {
  const s = readText(value, field, 500, problems, true);
  if (s === null) return null;
  if (!isSafeImage(s)) {
    problems.push(`${field} must be a path on this site or an https address`);
    return null;
  }
  return s;
}

/** One block of an article body. Every value is plain text; links are not allowed inside the body. */
export function validateBlock(raw: unknown, at: string, problems: string[]): BodyBlock | null {
  if (!isObj(raw)) {
    problems.push(`${at} must be an object`);
    return null;
  }
  const before = problems.length;
  let block: BodyBlock | null = null;
  switch (raw.kind) {
    case 'heading': {
      const level = raw.level;
      if (level !== 2 && level !== 3) problems.push(`${at} heading level must be 2 or 3`);
      const text = required(raw.text, `${at} heading`, 300, problems);
      if (level === 2 || level === 3) block = { kind: 'heading', level, text };
      break;
    }
    case 'paragraph':
      block = { kind: 'paragraph', text: required(raw.text, `${at} paragraph`, 4000, problems) };
      break;
    case 'list': {
      if (typeof raw.ordered !== 'boolean') problems.push(`${at} list must say whether it is ordered (true or false)`);
      const items: unknown = raw.items;
      if (!Array.isArray(items) || items.length < 1 || items.length > MAX_LIST_ITEMS) {
        problems.push(`${at} list needs between 1 and ${MAX_LIST_ITEMS} items`);
        break;
      }
      block = {
        kind: 'list',
        ordered: raw.ordered === true,
        items: items.map((item, i) => required(item, `${at} item ${i + 1}`, 300, problems)),
      };
      break;
    }
    case 'quote':
      block = {
        kind: 'quote',
        text: required(raw.text, `${at} quote`, 1000, problems),
        cite: optional(raw.cite, `${at} quote source`, 160, problems),
      };
      break;
    case 'image': {
      const src = required(raw.src, `${at} image`, 500, problems);
      if (src && !isSafeImage(src)) problems.push(`${at} image must be a path on this site or an https address`);
      block = {
        kind: 'image',
        src,
        alt: required(raw.alt, `${at} image description`, 200, problems),
        caption: optional(raw.caption, `${at} image caption`, 300, problems),
      };
      break;
    }
    case 'divider':
      block = { kind: 'divider' };
      break;
    default:
      problems.push(`${at} has an unknown kind`);
  }
  return problems.length > before ? null : block;
}

export function validateArticle(input: unknown): Result<ArticleInput> {
  if (!isObj(input)) return { ok: false, problems: ['The article must be an object'] };
  const problems: string[] = [];
  const title = required(input.title, 'Title', 160, problems);
  const slug = validateSlug(input.slug);
  if (!slug) problems.push('Slug must use lower-case letters, numbers and single hyphens');
  const excerpt = optional(input.excerpt, 'Excerpt', 300, problems);
  const categoryId = refId(input.categoryId, 'Category', problems, true);
  const authorId = refId(input.authorId, 'Author', problems, false);
  const coverImage = imageAddress(input.coverImage, 'Cover image', problems);
  const metaTitle = optional(input.metaTitle, 'Meta title', 70, problems);
  const metaDescription = optional(input.metaDescription, 'Meta description', 160, problems);

  const raw: unknown = input.body ?? [];
  let body: BodyBlock[] = [];
  if (!Array.isArray(raw)) problems.push('Body must be a list of blocks');
  else if (raw.length > MAX_BODY_BLOCKS) problems.push(`An article can have at most ${MAX_BODY_BLOCKS} blocks`);
  else body = raw.map((b, i) => validateBlock(b, `Block ${i + 1}`, problems)).filter((b): b is BodyBlock => b !== null);

  if (problems.length > 0 || !slug || authorId === null) return { ok: false, problems };
  return {
    ok: true,
    value: { title, slug, excerpt, categoryId, authorId, coverImage, metaTitle, metaDescription, body },
  };
}

export function validateCategory(input: unknown): Result<CategoryInput> {
  if (!isObj(input)) return { ok: false, problems: ['The category must be an object'] };
  const problems: string[] = [];
  const name = required(input.name, 'Name', 120, problems);
  const slug = validateSlug(input.slug);
  if (!slug) problems.push('Slug must use lower-case letters, numbers and single hyphens');
  const description = optional(input.description, 'Description', 500, problems);
  if (problems.length > 0 || !slug) return { ok: false, problems };
  return { ok: true, value: { name, slug, description } };
}

export function validateAuthor(input: unknown): Result<AuthorInput> {
  if (!isObj(input)) return { ok: false, problems: ['The author must be an object'] };
  const problems: string[] = [];
  const name = required(input.name, 'Name', 120, problems);
  const slug = validateSlug(input.slug);
  if (!slug) problems.push('Slug must use lower-case letters, numbers and single hyphens');
  const role = optional(input.role, 'Role', 120, problems);
  const bio = optional(input.bio, 'Bio', 1000, problems);
  const avatarUrl = imageAddress(input.avatarUrl, 'Photo', problems);
  if (problems.length > 0 || !slug) return { ok: false, problems };
  return { ok: true, value: { name, slug, role, bio, avatarUrl } };
}

export type PublishPlan = { status: 'published' | 'scheduled'; publishedAt: Date };

/** Publish now, or schedule for a later time. No time means now. A time in the past is refused, so nothing is backdated. */
export function planPublish(now: Date, requestedAt: Date | null): Result<PublishPlan> {
  if (requestedAt === null) return { ok: true, value: { status: 'published', publishedAt: now } };
  const t = requestedAt.getTime();
  if (Number.isNaN(t)) return { ok: false, problems: ['The publish time is not a valid date'] };
  if (t < now.getTime() - SCHEDULE_GRACE_MS) {
    return { ok: false, problems: ['The publish time has already passed. Pick a later time, or publish without a time.'] };
  }
  if (t <= now.getTime() + SCHEDULE_GRACE_MS) return { ok: true, value: { status: 'published', publishedAt: now } };
  return { ok: true, value: { status: 'scheduled', publishedAt: requestedAt } };
}

/** True when visitors can see the article at this moment: published or scheduled, and the publish time has passed. */
export function isLive(article: { status: string; publishedAt: Date | null }, now: Date): boolean {
  return (
    (article.status === 'published' || article.status === 'scheduled') &&
    article.publishedAt !== null &&
    article.publishedAt.getTime() <= now.getTime()
  );
}

/** Any edit to a live or scheduled article takes it back to draft. Archived articles stay archived until restored. */
export function statusAfterEdit(status: string): ArticleStatus {
  if (status === 'archived') return 'archived';
  return 'draft';
}

const countWords = (s: string): number => (s.trim() === '' ? 0 : s.trim().split(/\s+/).length);

export function wordCount(body: BodyBlock[]): number {
  let n = 0;
  for (const b of body) {
    if (b.kind === 'list') for (const item of b.items) n += countWords(item);
    else if (b.kind === 'image') n += countWords(b.alt);
    else if (b.kind !== 'divider') n += countWords(b.text);
  }
  return n;
}

/** About 220 words a minute, never less than one minute. */
export function readingMinutes(body: BodyBlock[]): number {
  return Math.max(1, Math.ceil(wordCount(body) / 220));
}

/** A starting URL slug from a title, such as "Hello, World 2026" becomes "hello-world-2026". The editor checks the result. */
export function suggestSlug(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/, '');
}

/** A whole number from a query string, or the fallback when it is missing, not a number, or outside the range. */
export function parseIntInRange(raw: string | undefined, min: number, max: number, fallback: number): number {
  if (raw === undefined || !/^\d+$/.test(raw)) return fallback;
  const n = Number(raw);
  return n >= min && n <= max ? n : fallback;
}
