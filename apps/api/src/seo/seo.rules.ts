/** SEO redirects and link checks (blueprint section 14). Pure rules: no database, no network. */

export const ALLOWED_STATUS = [301, 302, 307, 308] as const;
export const MAX_PATH_LENGTH = 300;
export const MAX_HOPS = 10;
export const MAX_LINK_CHECK_PATHS = 200;

export type Rule = { from: string; to: string; status: number; active: boolean };
export type Result<T = undefined> = { ok: true; value: T } | { ok: false; error: string };

/**
 * Internal paths only. A redirect can never send a visitor to another host, which closes off
 * open-redirect abuse. Query strings and fragments are refused because matching is by path.
 * A trailing slash is dropped (except on the root) so /services/ and /services match the same rule.
 */
export function normalizePath(input: unknown): Result<string> {
  if (typeof input !== 'string') return { ok: false, error: 'Path must be text' };
  let p = input.trim();
  if (p.length === 0 || p.length > MAX_PATH_LENGTH) {
    return { ok: false, error: `Path must be 1 to ${MAX_PATH_LENGTH} characters` };
  }
  if (!p.startsWith('/') || p.startsWith('//')) {
    return { ok: false, error: 'Path must start with a single slash and stay on this site' };
  }
  if (/[\s\\?#\x00-\x1f\x7f]/.test(p)) {
    return { ok: false, error: 'Path cannot contain spaces, backslashes, queries, fragments or control characters' };
  }
  if (p.split('/').some((segment) => segment === '.' || segment === '..')) {
    return { ok: false, error: 'Path cannot contain . or .. segments' };
  }
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return { ok: true, value: p };
}

export function validateRedirect(input: { from: unknown; to: unknown; status?: unknown }): Result<{ from: string; to: string; status: number }> {
  const from = normalizePath(input.from);
  if (!from.ok) return from;
  const to = normalizePath(input.to);
  if (!to.ok) return to;
  if (from.value === to.value) return { ok: false, error: 'A path cannot redirect to itself' };
  const status = input.status === undefined ? 301 : input.status;
  if (!(ALLOWED_STATUS as readonly unknown[]).includes(status)) {
    return { ok: false, error: 'Status must be 301, 302, 307 or 308' };
  }
  return { ok: true, value: { from: from.value, to: to.value, status: status as number } };
}

/** Follows active rules from a start path. Stops at a loop, or once the chain is longer than MAX_HOPS. */
export function resolveTarget(rules: Pick<Rule, 'from' | 'to' | 'active'>[], start: string): { final: string; hops: number; loop: boolean; tooLong: boolean } {
  const map = new Map<string, string>();
  for (const r of rules) if (r.active) map.set(r.from, r.to);
  const seen = new Set<string>([start]);
  let current = start;
  let hops = 0;
  while (map.has(current)) {
    if (hops >= MAX_HOPS) return { final: current, hops, loop: false, tooLong: true };
    current = map.get(current) as string;
    hops += 1;
    if (seen.has(current)) return { final: current, hops, loop: true, tooLong: false };
    seen.add(current);
  }
  return { final: current, hops, loop: false, tooLong: false };
}

/**
 * Checks the whole table as it would be after the candidate is applied. Every start point is
 * followed, so a new edge that lengthens or closes a chain upstream is caught too.
 */
export function checkChain(existing: Rule[], candidate: { from: string; to: string; active: boolean }): Result {
  const others = existing.filter((r) => r.from !== candidate.from);
  const next: Rule[] = candidate.active
    ? [...others, { from: candidate.from, to: candidate.to, status: 301, active: true }]
    : others;
  if (!candidate.active) return { ok: true, value: undefined };
  for (const r of next) {
    if (!r.active) continue;
    const walk = resolveTarget(next, r.from);
    if (walk.loop) return { ok: false, error: 'This redirect would create a loop' };
    if (walk.tooLong) return { ok: false, error: `This redirect would make a chain longer than ${MAX_HOPS} hops` };
  }
  return { ok: true, value: undefined };
}

/** Exact path match, used by the public rules endpoint and mirrored in the web middleware. */
export function matchRedirect(rules: Rule[], pathname: string): Rule | null {
  const normal = normalizePath(pathname);
  if (!normal.ok) return null;
  return rules.find((r) => r.active && r.from === normal.value) ?? null;
}

/** A link check is broken when the page is missing (4xx or 5xx) or could not be reached at all. */
export function isBrokenStatus(status: number | null): boolean {
  return status === null || status >= 400;
}
