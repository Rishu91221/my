/**
 * Admin record search rules (blueprint section 25). Pure: no I/O and no framework imports.
 */

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 80;
export const RESULTS_PER_GROUP = 8;

export const SEARCH_GROUPS = ['contacts', 'companies', 'projects', 'quotes', 'invoices', 'tickets', 'leads'] as const;
export type SearchGroup = (typeof SEARCH_GROUPS)[number];

/** Trims, collapses spaces and drops control characters. Refuses queries that are too short or too long. */
export function normaliseQuery(raw: unknown): Result<string> {
  if (typeof raw !== 'string') return { ok: false, error: 'Enter something to search for' };
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleaned.length < MIN_QUERY_LENGTH) return { ok: false, error: `Enter at least ${MIN_QUERY_LENGTH} characters` };
  if (cleaned.length > MAX_QUERY_LENGTH) return { ok: false, error: `Keep the search under ${MAX_QUERY_LENGTH} characters` };
  return { ok: true, value: cleaned };
}

/**
 * A LIKE pattern that matches the text anywhere. % and _ and the backslash are escaped first, so a user
 * cannot widen the match with wildcards.
 */
export function likePattern(term: string): string {
  const escaped = term.replace(/[\\%_]/g, (c) => `\\${c}`);
  return `%${escaped}%`;
}

export function looksLikeEmail(term: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(term);
}
