/**
 * OAuth 2.0 authorization code flow with PKCE (blueprint section 21). Pure: builds the URLs and forms,
 * checks the state, reads the token answer. The stored state and the HTTP calls live in oauth.service.ts.
 */
import { createHash, randomBytes } from 'node:crypto';
import { fail, ok, Result, safeEqual } from '../common.rules';

export type ProviderId =
  | 'google'
  | 'microsoft'
  | 'hubspot'
  | 'salesforce'
  | 'zoho'
  | 'jira'
  | 'asana'
  | 'linear';

export type ProviderDef = {
  authorizeUrl: string;
  tokenUrl: string;
  scopes: string[];
  /** Most providers separate scopes with a space. Zoho and Linear expect a comma. */
  scopeSeparator?: ' ' | ',';
  /** Extra parameters the provider needs on the authorize request. */
  extraParams?: Record<string, string>;
};

/**
 * Authorization-code endpoints. Vendor URLs and scope names follow each vendor's OAuth 2.0 documentation;
 * confirm them against the vendor's current developer docs before going live.
 */
export const PROVIDERS: Record<ProviderId, ProviderDef> = {
  google: {
    authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scopes: ['openid', 'email', 'https://www.googleapis.com/auth/calendar.readonly'],
  },
  microsoft: {
    authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scopes: ['offline_access', 'User.Read', 'Calendars.Read'],
  },
  // CRM. Contacts and deals are read and written through the CRM objects API.
  hubspot: {
    authorizeUrl: 'https://app.hubspot.com/oauth/authorize',
    tokenUrl: 'https://api.hubapi.com/oauth/v1/token',
    scopes: ['crm.objects.contacts.read', 'crm.objects.contacts.write', 'crm.objects.deals.read', 'crm.objects.deals.write'],
  },
  salesforce: {
    authorizeUrl: 'https://login.salesforce.com/services/oauth2/authorize',
    tokenUrl: 'https://login.salesforce.com/services/oauth2/token',
    scopes: ['api', 'refresh_token'],
  },
  zoho: {
    authorizeUrl: 'https://accounts.zoho.com/oauth/v2/auth',
    tokenUrl: 'https://accounts.zoho.com/oauth/v2/token',
    scopes: ['ZohoCRM.modules.contacts.ALL', 'ZohoCRM.modules.deals.ALL'],
    scopeSeparator: ',',
    extraParams: { access_type: 'offline', prompt: 'consent' },
  },
  // Project collaboration. Tasks and milestones are mirrored to a chosen board or project.
  jira: {
    authorizeUrl: 'https://auth.atlassian.com/authorize',
    tokenUrl: 'https://auth.atlassian.com/oauth/token',
    scopes: ['read:jira-work', 'write:jira-work', 'offline_access'],
    extraParams: { audience: 'api.atlassian.com', prompt: 'consent' },
  },
  asana: {
    authorizeUrl: 'https://app.asana.com/-/oauth_authorize',
    tokenUrl: 'https://app.asana.com/-/oauth_token',
    scopes: [],
  },
  linear: {
    authorizeUrl: 'https://linear.app/oauth/authorize',
    tokenUrl: 'https://api.linear.app/oauth/token',
    scopes: ['read', 'write'],
    scopeSeparator: ',',
  },
};

export const PROVIDER_IDS = Object.keys(PROVIDERS) as ProviderId[];

/** A started flow must be finished within ten minutes. */
export const STATE_TTL_MS = 10 * 60 * 1000;

export function isProvider(value: string): value is ProviderId {
  return (PROVIDER_IDS as string[]).includes(value);
}

const b64url = (buf: Buffer) => buf.toString('base64url');

/** A PKCE verifier (43 to 128 characters) and its S256 challenge. `random` is injectable for tests. */
export function newPkce(random: (n: number) => Buffer = randomBytes): { verifier: string; challenge: string } {
  const verifier = b64url(random(32));
  const challenge = b64url(createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

export function newState(random: (n: number) => Buffer = randomBytes): string {
  return b64url(random(24));
}

export function buildAuthorizeUrl(provider: ProviderId, clientId: string, redirectUri: string, state: string, challenge: string): Result<string> {
  if (!clientId) return fail('Client id is not configured');
  if (!redirectUri.startsWith('https://')) return fail('Redirect address must use https');
  const p = PROVIDERS[provider];
  const url = new URL(p.authorizeUrl);
  const params: Record<string, string> = { client_id: clientId, redirect_uri: redirectUri, response_type: 'code' };
  if (p.scopes.length > 0) params.scope = p.scopes.join(p.scopeSeparator ?? ' ');
  Object.assign(params, { state, code_challenge: challenge, code_challenge_method: 'S256' }, p.extraParams ?? {});
  url.search = new URLSearchParams(params).toString();
  return ok(url.toString());
}

export function buildTokenForm(clientId: string, clientSecret: string, redirectUri: string, code: string, verifier: string): URLSearchParams {
  return new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    client_secret: clientSecret,
    code_verifier: verifier,
  });
}

/** The state must match the stored value and be used within its ten minutes. */
export function stateIsValid(stored: { createdAt: Date }, storedState: string, received: string, now: Date): Result<true> {
  if (!safeEqual(storedState, received)) return fail('State does not match the flow that was started');
  if (now.getTime() - stored.createdAt.getTime() > STATE_TTL_MS) return fail('This sign-in took too long. Start again.');
  return ok(true);
}

export type TokenSet = { accessToken: string; refreshToken: string | null; expiresAt: Date | null; scope: string };

export function parseOAuthTokens(json: unknown, now: Date): Result<TokenSet> {
  if (json === null || typeof json !== 'object') return fail('Token response was not an object');
  const t = json as Record<string, unknown>;
  if (typeof t.access_token !== 'string' || t.access_token.length < 10) return fail('Token response has no access token');
  const expiresIn = typeof t.expires_in === 'number' && t.expires_in > 0 ? t.expires_in : null;
  return ok({
    accessToken: t.access_token,
    refreshToken: typeof t.refresh_token === 'string' ? t.refresh_token : null,
    expiresAt: expiresIn === null ? null : new Date(now.getTime() + expiresIn * 1000),
    scope: typeof t.scope === 'string' ? t.scope : '',
  });
}

/** Form for renewing an access token with a stored refresh token. */
export function buildRefreshForm(clientId: string, clientSecret: string, refreshToken: string): URLSearchParams {
  return new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret });
}
