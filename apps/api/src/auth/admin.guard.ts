import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { ipAllowed, parseAllowlist } from '../security/ip.rules';
import { and, eq, gt } from 'drizzle-orm';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { DB, Db } from '../db/db.module';
import { sessions } from '../db/schema';
import { DEFAULT_TENANT_ID } from '../common/tenant.rules';
import { shouldTouch } from '../security/session-rules';
import { readCookie, SESSION_COOKIE, verifySessionToken } from './session';

/** Every admin route passes through here: valid signature, unexpired, and the session row still exists. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(@Inject(ConfigToken) private readonly env: Env, @Inject(DB) private readonly db: Db) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    if (!ipAllowed(req.ip, parseAllowlist(process.env.ADMIN_IP_ALLOWLIST))) {
      throw new ForbiddenException('Admin access is not allowed from this network');
    }
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    const claims = token ? verifySessionToken(token, this.env.JWT_SECRET) : null;
    if (!claims || claims.typ !== 'admin') throw new UnauthorizedException('Your session has expired. Please log in again.');

    const now = new Date();
    const [row] = await this.db
      .select({ id: sessions.id, lastSeenAt: sessions.lastSeenAt, tenantId: sessions.tenantId })
      .from(sessions)
      .where(and(eq(sessions.id, claims.sid), gt(sessions.expiresAt, now)))
      .limit(1);
    if (!row) throw new UnauthorizedException('Your session has expired. Please log in again.');
    if (shouldTouch(row.lastSeenAt, now)) {
      await this.db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, claims.sid));
    }

    req.adminUser = claims.sub;
    req.adminSessionId = claims.sid;
    req.tenantId = row.tenantId ?? DEFAULT_TENANT_ID;
    return true;
  }
}
