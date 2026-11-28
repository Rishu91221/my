/**
 * UTM capture for leads (blueprint section 5: lead source and campaign tracking).
 * Pure rules: only the five standard parameters are kept, values are lower-cased,
 * trimmed, length-capped and limited to a safe character set. Anything else is dropped.
 */

export const UTM_FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const;
export type UtmField = (typeof UTM_FIELDS)[number];
export type UtmValues = Partial<Record<UtmField, string>>;

export const UTM_MAX_LENGTH = 100;
const SAFE_VALUE = /^[a-z0-9 _.+:/-]+$/;

/** Returns a cleaned value, or undefined if the input is not a usable UTM value. */
export function cleanUtmValue(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const value = raw.trim().slice(0, UTM_MAX_LENGTH).toLowerCase();
  if (!value || !SAFE_VALUE.test(value)) return undefined;
  return value;
}

/** Keeps only the known UTM fields from an untrusted object (for example a request body). */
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

/** Reads the five UTM parameters from a query string such as "?utm_source=x&utm_medium=y". */
export function utmFromQuery(query: string): UtmValues {
  const params = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query);
  const raw: Record<string, string> = {};
  for (const field of UTM_FIELDS) {
    const value = params.get(field);
    if (value !== null) raw[field] = value;
  }
  return sanitizeUtm(raw);
}

/** Column values for an insert into the leads table, with nulls for missing parameters. */
export function utmColumns(utm: UtmValues): {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmTerm: string | null;
  utmContent: string | null;
} {
  return {
    utmSource: utm.utm_source ?? null,
    utmMedium: utm.utm_medium ?? null,
    utmCampaign: utm.utm_campaign ?? null,
    utmTerm: utm.utm_term ?? null,
    utmContent: utm.utm_content ?? null,
  };
}
