/**
 * Checks the first bytes of a file against the claimed type. The browser-supplied MIME type
 * alone is not trusted. Returns the file extension to store under, or null if it does not match.
 */
export function detectImageExtension(buf: Buffer): 'jpg' | 'png' | 'webp' | 'avif' | 'gif' | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.length >= 6 && buf.subarray(0, 6).toString('ascii') === 'GIF87a') return 'gif';
  if (buf.length >= 6 && buf.subarray(0, 6).toString('ascii') === 'GIF89a') return 'gif';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  if (buf.length >= 12 && buf.subarray(4, 12).toString('ascii') === 'ftypavif') return 'avif';
  return null;
}
