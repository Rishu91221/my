/**
 * One HTTP helper for vendor APIs. It sets a timeout, refuses redirects, and turns a failed response into a short
 * error that names the step and the status. It never logs request headers, query strings or bodies: those can
 * hold tokens or personal data. The error text is cleaned again by external-sync.rules.ts before it is stored.
 */

const TIMEOUT_MS = 15_000;
const MAX_BODY_IN_ERROR = 200;

export type VendorRequest = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  json?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
};

export async function vendorRequest(label: string, url: string, req: VendorRequest = {}): Promise<unknown> {
  const target = new URL(url);
  for (const [k, v] of Object.entries(req.query ?? {})) {
    if (v !== undefined) target.searchParams.set(k, String(v));
  }
  const headers: Record<string, string> = { Accept: 'application/json', ...(req.headers ?? {}) };
  let body: string | undefined;
  if (req.json !== undefined) {
    body = JSON.stringify(req.json);
    headers['Content-Type'] = 'application/json';
  }

  let res: Response;
  try {
    res = await fetch(target.toString(), {
      method: req.method ?? 'GET',
      headers,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error(`${label}: could not reach the service`);
  }

  const text = await res.text();
  if (!res.ok) {
    const snippet = text ? ` ${text.slice(0, MAX_BODY_IN_ERROR)}` : '';
    throw new Error(`${label}: HTTP ${res.status}${snippet}`);
  }
  if (res.status === 204 || text.length === 0) return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return {};
  }
}

/** Reads a string or number field from an unknown JSON object, or returns null. */
export function field(value: unknown, ...path: string[]): string | null {
  let cur: unknown = value;
  for (const key of path) {
    if (cur === null || typeof cur !== 'object') return null;
    cur = (cur as Record<string, unknown>)[key];
  }
  if (typeof cur === 'string' && cur.length > 0) return cur;
  if (typeof cur === 'number' && Number.isFinite(cur)) return String(cur);
  return null;
}

/** Requires an https address for a server setting, so tokens are never sent over plain http. */
export function httpsBase(label: string, value: string | undefined, fallback?: string): string {
  const raw = (value && value.trim()) || fallback;
  if (!raw) throw new Error(`${label} is not configured`);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${label} is not a valid address`);
  }
  if (url.protocol !== 'https:') throw new Error(`${label} must use https`);
  return url.origin;
}
