import { createHash } from 'crypto';
import { and, eq } from 'drizzle-orm';
import * as OTPAuth from 'otpauth';
import { Db } from '../db/db.module';
import { backupCodes, users } from '../db/schema';

export const sha256Hex = (text: string) => createHash('sha256').update(text).digest('hex');

export function buildTotp(username: string, secretBase32: string): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer: 'Nova Horizon',
    label: username,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
}

/**
 * Accepts a 6-digit TOTP (30 s window, one step either side) or an 8-character backup code.
 * Backup codes are single-use: the row is deleted on success.
 */
export async function verifyTotpOrBackupCode(db: Db, username: string, rawCode: unknown): Promise<boolean> {
  const [user] = await db.select({ secret: users.totpSecret }).from(users).where(eq(users.username, username)).limit(1);
  if (!user?.secret) return false;

  const code = String(rawCode ?? '').replace(/\s+/g, '');
  if (/^\d{6}$/.test(code)) {
    return buildTotp(username, user.secret).validate({ token: code, window: 1 }) !== null;
  }

  const upper = code.toUpperCase();
  if (/^[0-9A-F]{8}$/.test(upper)) {
    const used = await db
      .delete(backupCodes)
      .where(and(eq(backupCodes.username, username), eq(backupCodes.codeHash, sha256Hex(upper))))
      .returning({ id: backupCodes.id });
    return used.length > 0;
  }
  return false;
}
