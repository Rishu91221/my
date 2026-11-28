import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { HttpException, HttpStatus, Inject, Injectable, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import * as OTPAuth from 'otpauth';
import { DB, Db } from '../db/db.module';
import { backupCodes, users } from '../db/schema';
import { AuditService } from '../common/audit.service';
import { RateLimitService } from '../common/rate-limit.service';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { verifyPassword } from './password';
import { signSession, verifySessionToken } from './session';
import { sessions } from '../db/schema';
import { DEFAULT_TENANT_ID } from '../common/tenant.rules';
import { buildTotp, sha256Hex, verifyTotpOrBackupCode } from './totp';

const WINDOW_MS = 15 * 60 * 1000;
const LOGIN_IP_MAX = 10;
const LOGIN_USER_MAX = 5;
const STEP_UP_MAX = 5;

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ConfigToken) private readonly env: Env,
    private readonly rateLimit: RateLimitService,
    private readonly audit: AuditService,
  ) {}

  async has2FA(username: string): Promise<boolean> {
    if (username.length < 3 || username.length > 64) return false;
    const [user] = await this.db.select({ secret: users.totpSecret }).from(users).where(eq(users.username, username)).limit(1);
    return Boolean(user?.secret);
  }

  /** Password and 2FA are both required. Failures are counted per IP and per account. */
  async login(username: string, password: string, totpCode: string, ip: string, userAgent: string | null = null): Promise<string> {
    if (!username || !password || !totpCode) {
      throw new BadRequestException('Username, password and 2FA code are required');
    }
    const ipKey = `login:${ip}`;
    const userKey = `login-user:${username}`;
    const ipOk = await this.rateLimit.hit(ipKey, LOGIN_IP_MAX, WINDOW_MS);
    const userOk = await this.rateLimit.hit(userKey, LOGIN_USER_MAX, WINDOW_MS);
    if (!ipOk || !userOk) {
      throw new HttpException('Too many failed attempts. Try again in 15 minutes.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const [user] = await this.db.select().from(users).where(eq(users.username, username)).limit(1);
    if (user && !user.totpSecret) {
      throw new BadRequestException('2FA is not set up for this account');
    }
    const passwordOk = user ? await verifyPassword(password, user.passwordHash) : false;
    const totpOk = passwordOk && (await verifyTotpOrBackupCode(this.db, username, totpCode));

    if (!passwordOk || !totpOk) {
      await this.audit.record(user ? username : null, 'Login Failed', ip);
      // Same message for bad password, bad code or unknown user: no account enumeration.
      throw new UnauthorizedException('Invalid username, password or 2FA code');
    }

    await this.rateLimit.reset(ipKey);
    await this.rateLimit.reset(userKey);
    const session = signSession(user.username, this.env.JWT_SECRET, 'admin');
    await this.db.insert(sessions).values({
      id: session.sid,
      username: user.username,
      tenantId: (user as { tenantId?: string }).tenantId ?? DEFAULT_TENANT_ID,
      expiresAt: session.expiresAt,
      ip,
      userAgent: userAgent ? userAgent.slice(0, 300) : null,
      lastSeenAt: new Date(),
    });
    await this.audit.record(user.username, 'Login Success', ip);
    return session.token;
  }

  /** Deletes the server-side session so the token stops working immediately. */
  async logout(token: string | undefined, ip: string): Promise<void> {
    const claims = token ? verifySessionToken(token, this.env.JWT_SECRET) : null;
    if (!claims || claims.typ !== 'admin') return;
    await this.db.delete(sessions).where(eq(sessions.id, claims.sid));
    await this.audit.record(claims.sub, 'Logout', ip);
  }

  /** One-time 2FA enrolment. Needs ADMIN_SETUP_KEY and refuses to run twice for the same user. */
  async setup2FA(username: string, setupKey: string, ip: string) {
    if (!this.env.ADMIN_SETUP_KEY || !constantTimeEqualText(setupKey, this.env.ADMIN_SETUP_KEY)) {
      throw new UnauthorizedException('Invalid setup key');
    }
    if (!username) throw new BadRequestException('Username is required');

    const [user] = await this.db.select().from(users).where(eq(users.username, username)).limit(1);
    if (!user) throw new HttpException('Unknown user. Create the user first.', HttpStatus.NOT_FOUND);
    if (user.totpSecret) throw new HttpException('2FA is already set up for this user', HttpStatus.CONFLICT);

    const secret = new OTPAuth.Secret({ size: 20 });
    const codes: string[] = [];
    for (let i = 0; i < 10; i++) {
      codes.push(randomBytes(4).toString('hex').toUpperCase());
    }

    await this.db.transaction(async (tx) => {
      await tx.delete(backupCodes).where(eq(backupCodes.username, username));
      await tx.update(users).set({ totpSecret: secret.base32 }).where(eq(users.username, username));
      await tx.insert(backupCodes).values(codes.map((c) => ({ username, codeHash: sha256Hex(c) })));
      await this.audit.record(username, '2FA set up', ip, tx);
    });

    return {
      secret: secret.base32,
      otpauthUrl: buildTotp(username, secret.base32).toString(),
      backupCodes: codes,
    };
  }

  /** Used by admin routes that change sensitive data: the acting admin must confirm with a fresh code. */
  async requireStepUp(username: string, totpCode: unknown): Promise<void> {
    const key = `stepup:${username}`;
    if (!(await this.rateLimit.hit(key, STEP_UP_MAX, WINDOW_MS))) {
      throw new HttpException('Too many attempts. Try again in 15 minutes.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!(await verifyTotpOrBackupCode(this.db, username, totpCode))) {
      throw new UnauthorizedException('Invalid 2FA code');
    }
    await this.rateLimit.reset(key);
  }
}

function constantTimeEqualText(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb) && a.length === b.length;
}
