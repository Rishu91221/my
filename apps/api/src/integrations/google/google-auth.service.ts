import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { buildAssertion, JWT_BEARER, parseTokenResponse, ServiceAccount, TOKEN_URL, tokenStillValid } from './google-auth.rules';

type Cached = { accessToken: string; expiresAtSec: number };

/**
 * Gets access tokens for the configured service account. Configuration comes from
 * GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_KEY (PEM, with \n escapes allowed).
 * Without both, every call fails with 503, so the rest of the API keeps working.
 */
@Injectable()
export class GoogleAuthService {
  private readonly cache = new Map<string, Cached>();

  account(): ServiceAccount {
    const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    const key = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
    if (!email || !key) throw new ServiceUnavailableException('Google integration is not configured');
    return { clientEmail: email, privateKey: key.replace(/\\n/g, '\n') };
  }

  async accessToken(scope: string, subject?: string, now: Date = new Date()): Promise<string> {
    const nowSec = Math.floor(now.getTime() / 1000);
    const cacheKey = `${scope}|${subject ?? ''}`;
    const hit = this.cache.get(cacheKey);
    if (hit && tokenStillValid(hit.expiresAtSec, nowSec)) return hit.accessToken;

    let assertion: string;
    try {
      assertion = buildAssertion(this.account(), scope, nowSec, undefined, subject);
    } catch (e) {
      if (e instanceof ServiceUnavailableException) throw e;
      throw new ServiceUnavailableException('Google service account key is invalid');
    }
    const body = new URLSearchParams({ grant_type: JWT_BEARER, assertion });
    let res: Response;
    try {
      res = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new BadGatewayException('Could not reach Google to get a token');
    }
    if (!res.ok) throw new BadGatewayException(`Google refused the token request (HTTP ${res.status})`);
    let parsed: Cached;
    try {
      parsed = parseTokenResponse(await res.json(), nowSec);
    } catch (e) {
      throw new BadGatewayException(e instanceof Error ? e.message : 'Bad token response');
    }
    this.cache.set(cacheKey, parsed);
    return parsed.accessToken;
  }
}
