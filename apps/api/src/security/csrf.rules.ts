/**
 * Section 22: cross-site request forgery, defence in depth. Pure: no I/O.
 *
 * The admin and client session cookies are SameSite=strict, which stops most cross-site requests from
 * carrying them. That does not stop a request from a sibling subdomain of the same site, because
 * "same-site" allows it. So every state-changing request that carries a session cookie must also come
 * from an allowed origin. A request with no session cookie has no ambient authority to forge, so it passes.
 */

export const SESSION_COOKIE_NAMES = ['admin_session', 'client_session'] as const;
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export type CsrfInput = {
  method: string;
  cookieHeader?: string;
  origin?: string;
  secFetchSite?: string;
  allowedOrigins: string[];
};

export type CsrfDecision = { allowed: boolean; reason: string };

/** Lower-cased scheme and host with no trailing slash, so "https://Site.com/" matches "https://site.com". */
export function normalizeOrigin(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return `${u.protocol}//${u.host.toLowerCase()}`;
  } catch {
    return null;
  }
}

export function hasSessionCookie(cookieHeader: string | undefined): boolean {
  if (!cookieHeader) return false;
  return cookieHeader.split(';').some((part) => {
    const name = part.split('=')[0]?.trim();
    return (SESSION_COOKIE_NAMES as readonly string[]).includes(name ?? '');
  });
}

export function csrfDecision(input: CsrfInput): CsrfDecision {
  if (!UNSAFE_METHODS.has(input.method.toUpperCase())) return { allowed: true, reason: 'safe method' };
  if (!hasSessionCookie(input.cookieHeader)) return { allowed: true, reason: 'no session cookie' };

  const allowed = new Set(input.allowedOrigins.map(normalizeOrigin).filter((o): o is string => o !== null));

  if (input.origin !== undefined) {
    if (input.origin === 'null') return { allowed: false, reason: 'opaque origin' };
    const origin = normalizeOrigin(input.origin);
    if (origin && allowed.has(origin)) return { allowed: true, reason: 'origin allowed' };
    return { allowed: false, reason: 'origin not allowed' };
  }

  // Some clients send no Origin header. Accept only requests the browser itself marks as same-origin.
  if (input.secFetchSite === 'same-origin' || input.secFetchSite === 'none') {
    return { allowed: true, reason: 'same-origin fetch metadata' };
  }
  return { allowed: false, reason: 'no origin and not same-origin' };
}
