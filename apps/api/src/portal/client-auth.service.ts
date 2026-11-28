import { BadRequestException, ConflictException, HttpException, HttpStatus, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { and, eq, gt } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { emailHash } from '../common/crypto';
import { RateLimitService } from '../common/rate-limit.service';
import { DB, Db } from '../db/db.module';
import { clientSessions, clientUsers, contacts } from '../db/schema';
import { hashPassword, verifyPassword } from '../auth/password';
import { signSession, SESSION_TTL_SECONDS, verifySessionToken } from '../auth/session';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { randomUUID } from 'crypto';

const WINDOW_MS = 15 * 60 * 1000;
const LOGIN_IP_MAX = 10;
const LOGIN_EMAIL_MAX = 5;
const MIN_PASSWORD = 12;
const MAX_PASSWORD = 256;

export type ClientIdentity = { id: number; contactId: number; email: string; tenantId: string };

@Injectable()
export class ClientAuthService {
  private dummyHash: Promise<string> | null = null;

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ConfigToken) private readonly env: Env,
    private readonly rateLimit: RateLimitService,
    private readonly audit: AuditService,
  ) {}

  /** Admin creates the portal login for a contact. The email must match the contact's email. */
  async createAccount(actor: string, ip: string, contactId: number, rawEmail: string, password: string) {
    const email = rawEmail.trim().toLowerCase();
    if (password.length < MIN_PASSWORD) throw new BadRequestException(`Password must be at least ${MIN_PASSWORD} characters`);
    if (password.length > MAX_PASSWORD) throw new BadRequestException('Password is too long');

    const [contact] = await this.db.select().from(contacts).where(eq(contacts.id, contactId)).limit(1);
    if (!contact) throw new NotFoundException('Contact not found');
    if (contact.emailHash !== emailHash(email)) throw new BadRequestException('That email does not match this contact');

    const [existingForContact] = await this.db.select({ id: clientUsers.id }).from(clientUsers).where(eq(clientUsers.contactId, contactId)).limit(1);
    if (existingForContact) throw new ConflictException('This contact already has a portal login');

    const passwordHash = await hashPassword(password);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(clientUsers)
        .values({ contactId, email, passwordHash })
        .onConflictDoNothing({ target: clientUsers.email })
        .returning({ id: clientUsers.id, email: clientUsers.email, contactId: clientUsers.contactId });
      if (!row) throw new ConflictException('That email already has a portal login');
      await this.audit.record(actor, `Created client account ${row.id} for contact ${contactId}`, ip, tx);
      return row;
    });
  }

  private async dummy(): Promise<string> {
    if (!this.dummyHash) this.dummyHash = hashPassword(randomUUID());
    return this.dummyHash;
  }

  async login(rawEmail: string, password: string, ip: string): Promise<string> {
    const email = rawEmail.trim().toLowerCase();
    const ipOk = await this.rateLimit.hit(`client-login:${ip}`, LOGIN_IP_MAX, WINDOW_MS);
    const emailOk = await this.rateLimit.hit(`client-login-user:${email}`, LOGIN_EMAIL_MAX, WINDOW_MS);
    if (!ipOk || !emailOk) throw new HttpException('Too many failed attempts. Try again in 15 minutes.', HttpStatus.TOO_MANY_REQUESTS);

    const [user] = await this.db.select().from(clientUsers).where(eq(clientUsers.email, email)).limit(1);
    // Hash even when the account is missing, so response time does not reveal which emails exist.
    const ok = await verifyPassword(password, user?.passwordHash ?? (await this.dummy()));
    if (!user || !ok) {
      await this.audit.record(user ? `client:${email}` : null, 'Client login failed', ip);
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.rateLimit.reset(`client-login-user:${email}`);
    const session = signSession(String(user.id), this.env.JWT_SECRET, 'client');
    await this.db.transaction(async (tx) => {
      await tx.insert(clientSessions).values({ id: session.sid, clientUserId: user.id, expiresAt: session.expiresAt });
      await tx.update(clientUsers).set({ lastLoginAt: new Date() }).where(eq(clientUsers.id, user.id));
      await this.audit.record(`client:${email}`, 'Client login', ip, tx);
    });
    return session.token;
  }

  async logout(token: string | undefined, ip: string): Promise<void> {
    const claims = token ? verifySessionToken(token, this.env.JWT_SECRET) : null;
    if (!claims || claims.typ !== 'client') return;
    await this.db.delete(clientSessions).where(eq(clientSessions.id, claims.sid));
    await this.audit.record(`client:${claims.sub}`, 'Client logout', ip);
  }

  /** Resolves a client session token to a client identity, or null if invalid, expired or revoked. */
  async resolve(token: string | undefined): Promise<ClientIdentity | null> {
    const claims = token ? verifySessionToken(token, this.env.JWT_SECRET) : null;
    if (!claims || claims.typ !== 'client') return null;
    const [row] = await this.db
      .select({ id: clientUsers.id, contactId: clientUsers.contactId, email: clientUsers.email, tenantId: clientUsers.tenantId })
      .from(clientSessions)
      .innerJoin(clientUsers, eq(clientUsers.id, clientSessions.clientUserId))
      .where(and(eq(clientSessions.id, claims.sid), gt(clientSessions.expiresAt, new Date())))
      .limit(1);
    return row ?? null;
  }
}

export { SESSION_TTL_SECONDS };
