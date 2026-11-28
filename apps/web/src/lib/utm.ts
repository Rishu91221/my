/**
 * First-visit UTM capture (blueprint section 5). The first campaign a visitor arrives from is kept,
 * so later visits do not overwrite where the lead came from. Pure functions; storage is passed in.
 */

export const UTM_FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const;
export type UtmValues = Partial<Record<(typeof UTM_FIELDS)[number], string>>;

export const UTM_STORAGE_KEY = 'nh_first_utm';
const MAX_LENGTH = 100;
const SAFE_VALUE = /^[a-z0-9 _.+:/-]+$/;

export function cleanUtmValue(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const value = raw.trim().slice(0, MAX_LENGTH).toLowerCase();
  return value && SAFE_VALUE.test(value) ? value : undefined;
}

export function sanitizeUtm(input: unknown): UtmValues {
  const out: UtmValues = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  const source = input as Record<string, unknown>;
  for (const field of UTM_FIELDS) {
    const value = cleanUtmValue(source[field]);
    if (value !== undefined) out[field] = value;
  }
  return out;
}

/** Reads UTM parameters from a query string such as window.location.search. */
export function parseUtm(search: string): UtmValues {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const raw: Record<string, string> = {};
  for (const field of UTM_FIELDS) {
    const value = params.get(field);
    if (value !== null) raw[field] = value;
  }
  return sanitizeUtm(raw);
}

/** Parses what is stored. Anything malformed or empty counts as nothing stored. */
export function readStored(raw: string | null): UtmValues | null {
  if (!raw) return null;
  try {
    const clean = sanitizeUtm(JSON.parse(raw));
    return Object.keys(clean).length > 0 ? clean : null;
  } catch {
    return null;
  }
}

/**
 * Decides what to keep. An existing first-visit record always wins. Otherwise the incoming
 * campaign is kept, but only if it carries at least one UTM value.
 */
export function pickFirstVisit(stored: UtmValues | null, incoming: UtmValues): UtmValues | null {
  if (stored && Object.keys(stored).length > 0) return stored;
  return Object.keys(incoming).length > 0 ? incoming : null;
}

/** Reads the stored first-visit UTM values. Returns {} when storage is blocked or empty. */
export function currentUtm(): UtmValues {
  try {
    return readStored(window.localStorage.getItem(UTM_STORAGE_KEY)) ?? {};
  } catch {
    return {};
  }
}

/** Reads a referral code from ?ref=. Returns it in upper case if it has the right shape, otherwise undefined. */
export function referralFromSearch(search: string): string | undefined {
  const raw = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search).get('ref');
  if (!raw) return undefined;
  const value = raw.trim().toUpperCase();
  return /^[A-Z0-9]{8}$/.test(value) ? value : undefined;
}
