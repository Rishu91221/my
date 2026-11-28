import { pbkdf2, randomBytes, timingSafeEqual } from 'crypto';
import { promisify } from 'util';

const pbkdf2Async = promisify(pbkdf2);
export const PBKDF2_ITERATIONS = 100_000;

/** Format: pbkdf2$<iterations>$<saltHex>$<hashHex>. Same format as the old Cloudflare code. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await pbkdf2Async(password, salt, PBKDF2_ITERATIONS, 32, 'sha256');
  return `pbkdf2$${PBKDF2_ITERATIONS}$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iterations = parseInt(parts[1], 10);
  if (!Number.isFinite(iterations) || iterations < 1) return false;
  if (!/^([0-9a-f]{2})+$/i.test(parts[2]) || !/^([0-9a-f]{2})+$/i.test(parts[3])) return false;
  const expected = Buffer.from(parts[3], 'hex');
  const actual = await pbkdf2Async(password, Buffer.from(parts[2], 'hex'), iterations, expected.length, 'sha256');
  return timingSafeEqual(actual, expected);
}
