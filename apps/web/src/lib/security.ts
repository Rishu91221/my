// AES-256 Encryption & HMAC Signing for Edge Runtime

// 1. Convert strings to ArrayBuffers for Web Crypto
const enc = new TextEncoder();
const dec = new TextDecoder();

function bufferToHex(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(buffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBuffer(hex: string) {
  const bytes = new Uint8Array(Math.ceil(hex.length / 2));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  }
  return bytes.buffer;
}

// 2. HMAC-SHA256 Signing (For session tokens)
export async function createHmacSignature(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return bufferToHex(signature);
}

// 3. AES-256-GCM Encryption (For sensitive database fields)
export async function encryptData(text: string, secretHex: string) {
  const key = await crypto.subtle.importKey(
    'raw', hexToBuffer(secretHex), { name: 'AES-GCM' }, false, ['encrypt']
  );
  const iv = crypto.getRandomValues(new Uint8Array(12)); // 96-bit IV
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv }, key, enc.encode(text)
  );
  return `${bufferToHex(iv.buffer)}:${bufferToHex(encrypted)}`;
}

// 4. AES-256-GCM Decryption
export async function decryptData(encryptedText: string, secretHex: string) {
  const [ivHex, encryptedHex] = encryptedText.split(':');
  const key = await crypto.subtle.importKey(
    'raw', hexToBuffer(secretHex), { name: 'AES-GCM' }, false, ['decrypt']
  );
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: hexToBuffer(ivHex) }, key, hexToBuffer(encryptedHex)
  );
  return dec.decode(decrypted);
}

// 5. Generate a secure random hex string (for AES_SECRET_KEY)
export function generateSecureHex(length: number = 32) {
  return bufferToHex(crypto.getRandomValues(new Uint8Array(length)).buffer);
}
