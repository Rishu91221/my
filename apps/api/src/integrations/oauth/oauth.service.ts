import { BadGatewayException, BadRequestException, ForbiddenException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { and, desc, eq, isNull, lt } from 'drizzle-orm';
import { AuditService } from '../../common/audit.service';
import { encryptField, decryptField } from '../../common/crypto';
import { ConfigToken } from '../../config.token';
import type { Env } from '../../config';
import { DB, Db } from '../../db/db.module';
import { oauthConnections, oauthStates } from '../../db/schema';
import { buildAuthorizeUrl, buildRefreshForm, buildTokenForm, isProvider, newPkce, newState, parseOAuthTokens, PROVIDERS, ProviderId, stateIsValid, STATE_TTL_MS } from './oauth.rules';

const envKey = (p: ProviderId) => p.toUpperCase();

@Injectable()
export class OAuthService {
  constructor(@Inject(DB) private readonly db: Db, @Inject(ConfigToken) private readonly env: Env, private readonly audit: AuditService) {}

  private config(provider: ProviderId) {
    const id = process.env[`OAUTH_${envKey(provider)}_CLIENT_ID`];
    const secret = process.env[`OAUTH_${envKey(provider)}_CLIENT_SECRET`];
    const redirect = process.env.OAUTH_REDIRECT_URI;
    if (!id || !secret || !redirect) throw new ServiceUnavailableException(`${provider} sign-in is not configured`);
    return { id, secret, redirect };
  }

  /** Starts a flow for this admin and returns the address to send them to. The state is single-use. */
  async start(provider: string, actor: string, now: Date = new Date()): Promise<{ url: string }> {
    if (!isProvider(provider)) throw new BadRequestException('Unknown provider');
    const cfg = this.config(provider);
    const state = newState();
    const pkce = newPkce();
    await this.db.delete(oauthStates).where(lt(oauthStates.createdAt, new Date(now.getTime() - STATE_TTL_MS)));
    await this.db.insert(oauthStates).values({ state, provider, verifier: pkce.verifier, actor, createdAt: now });
    const url = buildAuthorizeUrl(provider, cfg.id, cfg.redirect, state, pkce.challenge);
    if (!url.ok) throw new ServiceUnavailableException(url.error);
    return { url: url.value };
  }

  /** Finishes a flow: checks state and actor, exchanges the code, stores the tokens encrypted. */
  async callback(code: string, state: string, actor: string, ip: string, now: Date = new Date()): Promise<{ provider: ProviderId }> {
    // Deleting the state row in the same statement makes it single-use, even if two callbacks race.
    const [row] = await this.db.delete(oauthStates).where(eq(oauthStates.state, state)).returning();
    if (!row) throw new ForbiddenException('This sign-in was not started, or was already used');
    if (row.actor !== actor) throw new ForbiddenException('This sign-in was started by another admin');
    const fresh = stateIsValid({ createdAt: row.createdAt }, row.state, state, now);
    if (!fresh.ok) throw new BadRequestException(fresh.error);
    if (!isProvider(row.provider)) throw new BadRequestException('Unknown provider');
    const provider = row.provider;
    const cfg = this.config(provider);

    let res: Response;
    try {
      res = await fetch(PROVIDERS[provider].tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: buildTokenForm(cfg.id, cfg.secret, cfg.redirect, code, row.verifier),
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new BadGatewayException('Could not reach the sign-in provider');
    }
    if (!res.ok) throw new BadGatewayException(`The sign-in provider refused the code (HTTP ${res.status})`);
    const tokens = parseOAuthTokens(await res.json(), now);
    if (!tokens.ok) throw new BadGatewayException(tokens.error);

    const key = this.env.AES_SECRET_KEY;
    const values = {
      provider,
      accessTokenEnc: encryptField(tokens.value.accessToken, key),
      refreshTokenEnc: tokens.value.refreshToken ? encryptField(tokens.value.refreshToken, key) : null,
      expiresAt: tokens.value.expiresAt,
      scopes: tokens.value.scope,
      connectedBy: actor,
      connectedAt: now,
      revokedAt: null,
    };
    await this.db.transaction(async (tx) => {
      await tx.insert(oauthConnections).values(values).onConflictDoUpdate({ target: oauthConnections.provider, set: values });
      await this.audit.record(actor, `Connected ${provider} account`, ip, tx);
    });
    return { provider };
  }

  async connections() {
    const rows = await this.db.select().from(oauthConnections).orderBy(desc(oauthConnections.connectedAt));
    return rows.map((r) => ({
      provider: r.provider,
      scopes: r.scopes,
      connectedBy: r.connectedBy,
      connectedAt: r.connectedAt,
      expiresAt: r.expiresAt,
      connected: r.revokedAt === null && r.accessTokenEnc !== null,
      revokedAt: r.revokedAt,
    }));
  }

  /** Removes the stored tokens. The row stays for the record of who connected and when. */
  async disconnect(provider: string, actor: string, ip: string, now: Date = new Date()): Promise<void> {
    if (!isProvider(provider)) throw new BadRequestException('Unknown provider');
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(oauthConnections)
        .set({ accessTokenEnc: null, refreshTokenEnc: null, revokedAt: now })
        .where(and(eq(oauthConnections.provider, provider), isNull(oauthConnections.revokedAt)))
        .returning({ provider: oauthConnections.provider });
      if (!row) throw new BadRequestException('No active connection for that provider');
      await this.audit.record(actor, `Disconnected ${provider} account`, ip, tx);
    });
  }

  /**
   * For other services: a usable access token, or null when there is none. An expired token is renewed with the
   * stored refresh token, and the new token is saved encrypted. Revoked connections return null.
   */
  async accessToken(provider: ProviderId, now: Date = new Date()): Promise<string | null> {
    const [row] = await this.db.select().from(oauthConnections).where(eq(oauthConnections.provider, provider)).limit(1);
    if (!row || row.revokedAt || !row.accessTokenEnc) return null;
    const key = this.env.AES_SECRET_KEY;
    const expiring = row.expiresAt !== null && row.expiresAt.getTime() - now.getTime() < 60_000;
    if (!expiring) return decryptField(row.accessTokenEnc, key);
    if (!row.refreshTokenEnc) return null;

    let cfg: { id: string; secret: string; redirect: string };
    try {
      cfg = this.config(provider);
    } catch {
      return null;
    }
    const refresh = decryptField(row.refreshTokenEnc, key);
    let res: Response;
    try {
      res = await fetch(PROVIDERS[provider].tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: buildRefreshForm(cfg.id, cfg.secret, refresh),
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      return null;
    }
    if (!res.ok) return null;
    const tokens = parseOAuthTokens(await res.json(), now);
    if (!tokens.ok) return null;
    // Some providers do not send a new refresh token on renewal; the old one stays valid then.
    await this.db
      .update(oauthConnections)
      .set({
        accessTokenEnc: encryptField(tokens.value.accessToken, key),
        refreshTokenEnc: tokens.value.refreshToken ? encryptField(tokens.value.refreshToken, key) : row.refreshTokenEnc,
        expiresAt: tokens.value.expiresAt,
      })
      .where(eq(oauthConnections.provider, provider));
    return tokens.value.accessToken;
  }
}
