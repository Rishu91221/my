import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const API_URL = (process.env.API_INTERNAL_URL || 'http://localhost:4000').replace(/\/$/, '');

/** Asks the API whether a session cookie is still live. The API is the source of truth, so logout takes effect at once. */
async function sessionIsLive(path: string, cookieName: string, token: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}${path}`, { headers: { cookie: `${cookieName}=${token}` }, cache: 'no-store' });
    return res.ok;
  } catch {
    return false; // API unreachable: fail closed.
  }
}

/**
 * Script execution needs the per-request nonce or a strict-dynamic chain from it. Inline scripts
 * without the nonce are blocked. Styles still allow inline because the framework emits them.
 */
function buildCsp(nonce: string): string {
  const scriptSrc = process.env.NODE_ENV === 'development'
    ? `script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com`
    : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-inline' https://challenges.cloudflare.com`;
  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "media-src 'self' https:",
    "connect-src 'self' https://challenges.cloudflare.com",
    'frame-src https://challenges.cloudflare.com https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com',
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

/** Returns a redirect when the visitor has no live session for a protected area, otherwise null. */
async function denialFor(request: NextRequest): Promise<NextResponse | null> {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/portal')) {
    if (pathname === '/portal/login') return null;
    const token = request.cookies.get('client_session')?.value;
    if (token && (await sessionIsLive('/v1/portal/auth/me', 'client_session', token))) return null;
    const redirect = NextResponse.redirect(new URL('/portal/login', request.url));
    redirect.cookies.delete('client_session');
    return redirect;
  }
  const token = request.cookies.get('admin_session')?.value;
  if (token && (await sessionIsLive('/v1/auth/me', 'admin_session', token))) return null;
  const redirect = NextResponse.redirect(new URL('/admin', request.url));
  redirect.cookies.delete('admin_session');
  return redirect;
}

type RedirectRule = { from: string; to: string; status: number };
const RULES_TTL_MS = 60_000;
let rulesCache: { at: number; rules: RedirectRule[] } | null = null;

/**
 * Redirect rules come from the API and are kept for a minute per edge instance, so a visitor never
 * waits on the API for each page. A change made in the admin takes up to one minute to show.
 * If the API is unreachable the last good copy is used; with no copy at all, nothing redirects.
 */
async function loadRedirectRules(): Promise<RedirectRule[]> {
  if (rulesCache && Date.now() - rulesCache.at < RULES_TTL_MS) return rulesCache.rules;
  try {
    const res = await fetch(`${API_URL}/v1/public/redirects`, { cache: 'no-store' });
    if (!res.ok) return rulesCache?.rules ?? [];
    const body = (await res.json()) as { rules?: RedirectRule[] };
    const rules = Array.isArray(body.rules) ? body.rules : [];
    rulesCache = { at: Date.now(), rules };
    return rules;
  } catch {
    return rulesCache?.rules ?? [];
  }
}

const NEVER_REDIRECT = ['/admin', '/portal', '/api', '/_next'];

async function redirectFor(request: NextRequest): Promise<NextResponse | null> {
  const { pathname } = request.nextUrl;
  if (NEVER_REDIRECT.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) return null;
  const normal = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const rule = (await loadRedirectRules()).find((r) => r.from === normal);
  if (!rule) return null;
  return NextResponse.redirect(new URL(rule.to, request.url), rule.status);
}

// One nonce per request. Protected areas are checked first; every page then gets the policy.
export async function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce);

  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/portal') || pathname.startsWith('/admin/dashboard')) {
    const denied = await denialFor(request);
    if (denied) {
      denied.headers.set('Content-Security-Policy', csp);
      return denied;
    }
  }

  const redirect = await redirectFor(request);
  if (redirect) return redirect;

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
