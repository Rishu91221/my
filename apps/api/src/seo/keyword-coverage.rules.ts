/**
 * Keyword coverage (blueprint section 14). Pure rules: for each target keyword, does the page it is meant for
 * carry it in its meta title or meta description, is it used on some other page, or is it missing altogether.
 * The keyword list is supplied by the admin with each request, so nothing is stored.
 */

export const INTENTS = ['informational', 'commercial', 'transactional', 'navigational'] as const;
export type Intent = (typeof INTENTS)[number];
export const PRIORITIES = ['high', 'medium', 'low'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const MAX_KEYWORDS = 100;
export const MAX_KEYWORD_LENGTH = 80;

export type KeywordRequest = { keyword: string; targetPath?: string; intent?: Intent; priority?: Priority };
export type PageMeta = { path: string; title: string | null; description: string | null };
export type CoverageStatus = 'covered' | 'used_elsewhere' | 'missing' | 'target_page_missing';

export type KeywordCoverage = {
  keyword: string;
  normalized: string;
  targetPath: string | null;
  intent: Intent | null;
  priority: Priority;
  status: CoverageStatus;
  matchingPaths: string[];
  advice: string;
};

/** Lower-case, single spaces, no edges. Matching is on this form, so "Web  Development " matches "web development". */
export function normalizeKeyword(raw: string): string {
  return raw.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** A path with a leading slash and no trailing slash, except the root. */
export function normalizePath(raw: string): string {
  const t = raw.trim();
  const withSlash = t.startsWith('/') ? t : `/${t}`;
  return withSlash.length > 1 ? withSlash.replace(/\/+$/, '') : withSlash;
}

function mentions(page: PageMeta, normalized: string): boolean {
  return [page.title, page.description].some((text) => !!text && normalizeKeyword(text).includes(normalized));
}

/** Coverage for each keyword against the live pages. Pages are matched by path, and a keyword is never counted twice on one page. */
export function keywordCoverage(keywords: KeywordRequest[], pages: PageMeta[]): KeywordCoverage[] {
  const byPath = new Map(pages.map((p) => [normalizePath(p.path), p]));
  return keywords.map((k) => {
    const normalized = normalizeKeyword(k.keyword);
    const targetPath = k.targetPath ? normalizePath(k.targetPath) : null;
    const matchingPaths = pages.filter((p) => mentions(p, normalized)).map((p) => normalizePath(p.path));
    const target = targetPath ? byPath.get(targetPath) : undefined;

    let status: CoverageStatus;
    let advice: string;
    if (targetPath && !target) {
      status = 'target_page_missing';
      advice = `No live page at ${targetPath}. Publish the page or change the target.`;
    } else if (target && mentions(target, normalized)) {
      status = 'covered';
      advice = 'The target page already carries this keyword in its meta title or description.';
    } else if (targetPath && matchingPaths.length > 0) {
      status = 'used_elsewhere';
      advice = `Add it to the meta title or description of ${targetPath}, or retarget it. It is currently on ${matchingPaths.join(', ')}.`;
    } else if (targetPath) {
      status = 'missing';
      advice = `Add it to the meta title or description of ${targetPath}.`;
    } else if (matchingPaths.length > 0) {
      status = 'covered';
      advice = 'Used on at least one live page. Set a target page to track it precisely.';
    } else {
      status = 'missing';
      advice = 'Not used on any live page. Choose a target page and add it to its meta title or description.';
    }

    return {
      keyword: k.keyword.trim(),
      normalized,
      targetPath,
      intent: k.intent ?? null,
      priority: k.priority ?? 'medium',
      status,
      matchingPaths,
      advice,
    };
  });
}

/** Counts by status, for the summary line at the top of the page. */
export function coverageSummary(rows: KeywordCoverage[]): Record<CoverageStatus, number> & { total: number } {
  const out = { covered: 0, used_elsewhere: 0, missing: 0, target_page_missing: 0, total: rows.length };
  for (const r of rows) out[r.status] += 1;
  return out;
}
