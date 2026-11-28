import { createHmac, randomUUID, timingSafeEqual } from 'crypto';

export const SESSION_COOKIE = 'admin_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 hours

export type SessionType = 'admin' | 'client';
export type SessionClaims = { sid: string; sub: string; typ: SessionType; exp: number };

const b64url = (input: string) => Buffer.from(input, 'utf8').toString('base64url');

/** Minimal HS256 JWT. Only HS256 is produced or accepted, which rules out alg-confusion. */
export function signSession(sub: string, secret: string, typ: SessionType = 'admin'): { token: string; sid: string; expiresAt: Date } {
  const sid = randomUUID();
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + SESSION_TTL_SECONDS;
  const payload = b64url(JSON.stringify({ sid, sub, typ, iat, exp }));
  const sig = createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url');
  return { token: `${header}.${payload}.${sig}`, sid, expiresAt: new Date(exp * 1000) };
}

/** Checks the signature and expiry only. The caller must still confirm the session row exists. */
export function verifySessionToken(token: string, secret: string): SessionClaims | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  const expected = createHmac('sha256', secret).update(`${header}.${payload}`).digest();
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof data.sid !== 'string' || typeof data.sub !== 'string' || !data.sub) return null;
    if (data.typ !== 'admin' && data.typ !== 'client') return null;
    if (typeof data.exp !== 'number' || Math.floor(Date.now() / 1000) >= data.exp) return null;
    return { sid: data.sid, sub: data.sub, typ: data.typ, exp: data.exp };
  } catch {
    return null;
  }
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return undefined;
}
