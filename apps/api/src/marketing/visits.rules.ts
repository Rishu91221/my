/**
 * Landing page visits and campaign landing paths (blueprint section 15). Pure rules.
 * A path is the page's address on the site: it starts with "/", has no query string or fragment, and uses only
 * letters, digits, "/", "-", "_" and ".". Paths are stored lower-case, without a trailing slash, except the root.
 */
import { cleanUtmValue } from '../leads/utm.rules';

export const MAX_PATH_LENGTH = 300;
const PATH_CHARS = /^\/[a-z0-9/_.-]*$/;

export type PathCheck = { ok: true; path: string } | { ok: false; error: string };

export function validatePagePath(raw: unknown): PathCheck {
  if (typeof raw !== 'string') return { ok: false, error: 'Path must be text' };
  const trimmed = raw.trim();
  if (trimmed.length === 0) return { ok: false, error: 'Path is empty' };
  if (trimmed.length > MAX_PATH_LENGTH) return { ok: false, error: `Path must be at most ${MAX_PATH_LENGTH} characters` };
  if (!trimmed.startsWith('/')) return { ok: false, error: 'Path must start with /' };
  if (trimmed.includes('?') || trimmed.includes('#')) return { ok: false, error: 'Path must not contain a query string or fragment' };
  const lower = trimmed.toLowerCase();
  if (!PATH_CHARS.test(lower)) return { ok: false, error: 'Path may use only letters, digits, /, -, _ and .' };
  if (lower.split('/').some((seg) => seg === '..')) return { ok: false, error: 'Path must not contain ..' };
  const path = lower.length > 1 ? lower.replace(/\/+$/, '') : lower;
  return { ok: true, path };
}

export type VisitRecord = { path: string; utmSource: string | null; utmCampaign: string | null };

/**
 * A visit to store: the validated path and the two UTM values the site sends (source and campaign). Each value is
 * cleaned with the same rules as lead UTM capture, so anything malformed is stored as null.
 */
export function visitRecord(path: string, utmSource: unknown, utmCampaign: unknown): VisitRecord {
  return {
    path,
    utmSource: cleanUtmValue(utmSource) ?? null,
    utmCampaign: cleanUtmValue(utmCampaign) ?? null,
  };
}
