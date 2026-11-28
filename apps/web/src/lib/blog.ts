/**
 * Blog data for the public site and the admin editor (blueprint section 13). Public reads go to the API, which returns
 * only live articles. Types and the small helpers mirror apps/api/src/blog/blog.rules.ts. Keep the two in step.
 */
import { publicHostHeader } from './public-host';

const API_URL = (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');

export type BlogBlock =
  | { kind: 'heading'; level: 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'quote'; text: string; cite: string | null }
  | { kind: 'image'; src: string; alt: string; caption: string | null }
  | { kind: 'divider' };

export type BlogArticleSummary = {
  id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  coverImage: string | null;
  publishedAt: string;
  categoryName: string | null;
  categorySlug: string | null;
  authorName: string;
};

export type BlogArticle = BlogArticleSummary & {
  metaTitle: string | null;
  metaDescription: string | null;
  body: BlogBlock[];
  categoryDescription: string | null;
  authorRole: string | null;
  authorBio: string | null;
  authorAvatar: string | null;
};

export type BlogCategory = { id: number; name: string; slug: string; description: string | null };
export type BlogListPage = { items: BlogArticleSummary[]; total: number; page: number; pageSize: number };

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, { headers: publicHostHeader(), next: { revalidate: 60 } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** A page of live articles, newest first. Null when the API cannot be reached. */
export function readLiveArticles(opts: { category?: string; page?: number; pageSize?: number } = {}): Promise<BlogListPage | null> {
  const q = new URLSearchParams();
  if (opts.category) q.set('category', opts.category);
  q.set('page', String(opts.page ?? 1));
  q.set('pageSize', String(opts.pageSize ?? 12));
  return getJson<BlogListPage>(`/v1/blog/articles?${q.toString()}`);
}

/** One live article. Null when it does not exist or is not live. */
export function readLiveArticle(slug: string): Promise<BlogArticle | null> {
  return getJson<BlogArticle>(`/v1/blog/articles/${encodeURIComponent(slug)}`);
}

export async function readBlogCategories(): Promise<BlogCategory[]> {
  return (await getJson<BlogCategory[]>('/v1/blog/categories')) ?? [];
}

export function formatArticleDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

const countWords = (s: string): number => (s.trim() === '' ? 0 : s.trim().split(/\s+/).length);

/** About 220 words a minute, never less than one minute. */
export function readingMinutes(body: BlogBlock[]): number {
  let n = 0;
  for (const b of body) {
    if (b.kind === 'list') for (const item of b.items) n += countWords(item);
    else if (b.kind === 'image') n += countWords(b.alt);
    else if (b.kind !== 'divider') n += countWords(b.text);
  }
  return Math.max(1, Math.ceil(n / 220));
}

/** A starting URL slug from a title. Mirrors suggestSlug in blog.rules.ts. */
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
