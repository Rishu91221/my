import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { asc, eq, sql } from 'drizzle-orm';
import * as OTPAuth from 'otpauth';
import { AuthService } from '../auth/auth.service';
import { hashPassword } from '../auth/password';
import { sha256Hex, buildTotp } from '../auth/totp';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { backupCodes, sessions, users } from '../db/schema';

const USERNAME_RE = /^[A-Za-z0-9 ._-]{3,64}$/;
const MIN_PASSWORD = 12;
const MAX_PASSWORD = 256;

export function checkUsername(name: string): string {
  const trimmed = name.trim();
  if (!USERNAME_RE.test(trimmed)) {
    throw new BadRequestException('Username must be 3-64 characters: letters, numbers, spaces, dot, dash or underscore');
  }
  return trimmed;
}

export function checkPassword(password: string): string {
  if (password.length < MIN_PASSWORD) throw new BadRequestException(`Password must be at least ${MIN_PASSWORD} characters`);
  if (password.length > MAX_PASSWORD) throw new BadRequestException('Password is too long');
  return password;
}

type Issued = { username: string; secret: string; otpauthUrl: string; backupCodes: string[] };

/** New authenticator secret plus 10 single-use backup codes. Only hashes are stored. */
function issueTwoFactor(username: string): Issued & { backupHashes: string[] } {
  const secret = new OTPAuth.Secret({ size: 20 });
  const codes: string[] = [];
  for (let i = 0; i < 10; i++) {
    codes.push(Buffer.from(crypto.getRandomValues(new Uint8Array(4))).toString('hex').toUpperCase());
  }
  return {
    username,
    secret: secret.base32,
    otpauthUrl: buildTotp(username, secret.base32).toString(),
    backupCodes: codes,
    backupHashes: codes.map(sha256Hex),
  };
}

@Injectable()
export class AdminUsersService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  async list(me: string) {
    const rows = await this.db
      .select({ username: users.username, totpSecret: users.totpSecret })
      .from(users)
      .orderBy(asc(sql`lower(${users.username})`));
    return { me, users: rows.map((r) => ({ username: r.username, has2FA: Boolean(r.totpSecret) })) };
  }

  private async findUser(username: string) {
    const [row] = await this.db.select().from(users).where(eq(users.username, username)).limit(1);
    return row ?? null;
  }

  async create(actor: string, ip: string, rawName: string, password: string, totpCode: unknown) {
    await this.auth.requireStepUp(actor, totpCode);
    const name = checkUsername(rawName);
    checkPassword(password);
    if (await this.findUser(name)) throw new ConflictException('That username already exists');

    const passwordHash = await hashPassword(password);
    const issued = issueTwoFactor(name);
    try {
      await this.db.transaction(async (tx) => {
        await this.audit.record(actor, `Created admin ${name}`, ip, tx);
        await tx.insert(users).values({ username: name, passwordHash, role: 'admin', totpSecret: issued.secret });
        await tx.insert(backupCodes).values(issued.backupHashes.map((h) => ({ username: name, codeHash: h })));
      });
    } catch {
      throw new ConflictException('That username already exists');
    }
    return { username: name, secret: issued.secret, otpauthUrl: issued.otpauthUrl, backupCodes: issued.backupCodes };
  }

  async resetTwoFactor(actor: string, ip: string, target: string, totpCode: unknown) {
    await this.auth.requireStepUp(actor, totpCode);
    if (!(await this.findUser(target))) throw new NotFoundException('User not found');
    const issued = issueTwoFactor(target);
    await this.db.transaction(async (tx) => {
      await this.audit.record(actor, `Reset 2FA for ${target}`, ip, tx);
      await tx.update(users).set({ totpSecret: issued.secret }).where(eq(users.username, target));
      await tx.delete(backupCodes).where(eq(backupCodes.username, target));
      await tx.insert(backupCodes).values(issued.backupHashes.map((h) => ({ username: target, codeHash: h })));
      // A new authenticator means old sessions were started under the old one: end them.
      await tx.delete(sessions).where(eq(sessions.username, target));
    });
    return { username: target, secret: issued.secret, otpauthUrl: issued.otpauthUrl, backupCodes: issued.backupCodes };
  }

  async changePassword(actor: string, ip: string, target: string, password: string, totpCode: unknown) {
    await this.auth.requireStepUp(actor, totpCode);
    checkPassword(password);
    if (!(await this.findUser(target))) throw new NotFoundException('User not found');
    const hash = await hashPassword(password);
    await this.db.transaction(async (tx) => {
      await this.audit.record(actor, `Changed password for ${target}`, ip, tx);
      await tx.update(users).set({ passwordHash: hash }).where(eq(users.username, target));
      await tx.delete(sessions).where(eq(sessions.username, target));
    });
    return { username: target };
  }

  async rename(actor: string, ip: string, target: string, newRaw: string, totpCode: unknown) {
    await this.auth.requireStepUp(actor, totpCode);
    const name = checkUsername(newRaw);
    if (!(await this.findUser(target))) throw new NotFoundException('User not found');
    if (name === target) return { username: name };
    if (await this.findUser(name)) throw new ConflictException('That username is already taken');
    await this.db.transaction(async (tx) => {
      await this.audit.record(actor, `Renamed ${target} to ${name}`, ip, tx);
      await tx.update(users).set({ username: name }).where(eq(users.username, target));
      await tx.update(backupCodes).set({ username: name }).where(eq(backupCodes.username, target));
      // Sessions are keyed by username: end the old name's sessions so the admin signs in again.
      await tx.delete(sessions).where(eq(sessions.username, target));
    });
    return { username: name };
  }
}

