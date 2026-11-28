/**
 * Site search rules (blueprint section 2: search functionality).
 * Pure functions with no imports, so `scripts/unit-search.ts` can run them directly with Node.
 *
 * Matching: every query word must appear somewhere in an entry (AND). Words found in the
 * title score higher than words found only in the body, and a title that starts with the word scores higher still.
 */

export interface SearchEntry {
  title: string;
  href: string;
  /** Short category label such as "Service", "Industry" or "Page". */
  section: string;
  /** Searchable body text. Optional. */
  text?: string;
}

const MAX_TOKENS = 8;

/** Splits a query into lowercase words. Accents are folded and punctuation is dropped. */
export function tokenize(query: string): string[] {
  return query
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length > 0)
    .slice(0, MAX_TOKENS);
}

/** Returns 0 when any word is missing. Otherwise returns a score; higher is a better match. */
export function scoreEntry(entry: SearchEntry, tokens: string[]): number {
  if (tokens.length === 0) return 0;
  const title = entry.title.toLowerCase();
  const body = `${entry.section} ${entry.text ?? ''}`.toLowerCase();
  let score = 0;
  for (const token of tokens) {
    const inTitle = title.includes(token);
    const inBody = body.includes(token);
    if (!inTitle && !inBody) return 0;
    if (inTitle) {
      score += 3;
      if (title.startsWith(token)) score += 1;
    } else {
      score += 1;
    }
  }
  return score;
}

/** Ranks entries for a query. Ties sort by title so results are stable between requests. */
export function searchEntries(entries: SearchEntry[], query: string, limit = 25): SearchEntry[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  return entries
    .map((entry) => ({ entry, score: scoreEntry(entry, tokens) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title))
    .slice(0, Math.max(0, limit))
    .map((r) => r.entry);
}
