/**
 * Google service-account auth (blueprint section 21). Pure: builds and checks the signed assertion and
 * the token response. The HTTP call and the token cache live in google-auth.service.ts.
 */
import { createSign } from 'node:crypto';

export const TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const JWT_BEARER = 'urn:ietf:params:oauth:grant-type:jwt-bearer';
/** Google accepts at most one hour per assertion. */
export const MAX_ASSERTION_LIFETIME_SEC = 3600;

export type ServiceAccount = { clientEmail: string; privateKey: string };

const b64url = (input: string) => Buffer.from(input, 'utf8').toString('base64url');

/**
 * An RS256 JWT asserting this service account, for one scope. `subject` is set when the account acts for a
 * user in a Google Workspace domain (domain-wide delegation).
 */
export function buildAssertion(account: ServiceAccount, scope: string, nowSec: number, lifetimeSec = MAX_ASSERTION_LIFETIME_SEC, subject?: string): string {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.clientEmail)) throw new Error('Service account email is not valid');
  if (!account.privateKey.includes('-----BEGIN') || !account.privateKey.includes('PRIVATE KEY-----')) {
    throw new Error('Service account key must be a PEM private key');
  }
  if (!scope.trim()) throw new Error('A scope is required');
  if (subject !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject)) throw new Error('Impersonated user must be an email address');
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({
      iss: account.clientEmail,
      scope,
      aud: TOKEN_URL,
      iat: nowSec,
      exp: nowSec + Math.min(lifetimeSec, MAX_ASSERTION_LIFETIME_SEC),
      ...(subject ? { sub: subject } : {}),
    }),
  );
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  const signature = signer.sign(account.privateKey).toString('base64url');
  return `${header}.${claims}.${signature}`;
}

/** Reads the token endpoint's answer. Refuses a response without a token or a lifetime. */
export function parseTokenResponse(json: unknown, nowSec: number): { accessToken: string; expiresAtSec: number } {
  if (json === null || typeof json !== 'object') throw new Error('Token response was not an object');
  const { access_token, expires_in } = json as { access_token?: unknown; expires_in?: unknown };
  if (typeof access_token !== 'string' || access_token.length < 10) throw new Error('Token response has no access token');
  if (typeof expires_in !== 'number' || !Number.isFinite(expires_in) || expires_in <= 0) {
    throw new Error('Token response has no lifetime');
  }
  return { accessToken: access_token, expiresAtSec: nowSec + expires_in };
}

/** A cached token is reused until 60 seconds before it expires. */
export function tokenStillValid(expiresAtSec: number, nowSec: number): boolean {
  return expiresAtSec - nowSec > 60;
}
