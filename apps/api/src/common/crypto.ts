import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

/**
 * AES-256-GCM, compatible with the existing Cloudflare (Web Crypto) format:
 *   "<ivHex>:<ciphertextHex><tagHex>"
 * Web Crypto appends the 16-byte auth tag to the ciphertext, so existing leads in the
 * old database decrypt with the same AES_SECRET_KEY after migration.
 */
export function encryptField(plain: string, keyHex: string): string {
  const key = Buffer.from(keyHex, 'hex');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${Buffer.concat([ct, tag]).toString('hex')}`;
}

export function decryptField(value: string, keyHex: string): string {
  const [ivHex, bodyHex] = value.split(':');
  const body = Buffer.from(bodyHex, 'hex');
  const tag = body.subarray(body.length - 16);
  const ct = body.subarray(0, body.length - 16);
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

/** Lower-cased email hash used for duplicate detection. Never reversible, never shown. */
export function emailHash(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}
