/**
 * Media library (blueprint section 13: media library, image optimization). Pure rules: no I/O, no framework imports.
 * Images are stored by the upload service (R2, raster formats only, checked by magic bytes). This module keeps the
 * record: where the file is, its checksum, its description for screen readers, and its folder.
 */
import { isSafeImage } from '../cms/document.rules';

export const DEFAULT_FOLDER = 'general';
export const MAX_ALT = 200;
const FOLDER = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const SHA256 = /^[a-f0-9]{64}$/;

export type Result<T> = { ok: true; value: T } | { ok: false; problems: string[] };
export type MediaMeta = { alt: string; title: string | null; folder: string; decorative: boolean };
export type NewAsset = { url: string; mimeType: string; sizeBytes: number; sha256: string };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function plain(value: unknown, field: string, max: number, problems: string[]): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    problems.push(`${field} must be text`);
    return null;
  }
  const s = value.trim();
  if (s === '') return null;
  if (s.length > max) {
    problems.push(`${field} must be at most ${max} characters`);
    return null;
  }
  if (CONTROL.test(s)) {
    problems.push(`${field} contains a control character`);
    return null;
  }
  return s;
}

/**
 * Description and folder for an image. A description is required unless the image is marked decorative, in which case
 * screen readers skip it. Decorative images store an empty description.
 */
export function validateMediaMeta(input: unknown): Result<MediaMeta> {
  if (!isObj(input)) return { ok: false, problems: ['The media details must be an object'] };
  const problems: string[] = [];
  const decorative = input.decorative === true || input.decorative === 'true';
  const alt = plain(input.alt, 'Description', MAX_ALT, problems);
  if (!decorative && !alt) problems.push('Describe the image for people who cannot see it, or mark it as decorative');
  const title = plain(input.title, 'Title', 160, problems);
  const folderRaw = plain(input.folder, 'Folder', 40, problems) ?? DEFAULT_FOLDER;
  if (!FOLDER.test(folderRaw)) problems.push('Folder must use lower-case letters, numbers and single hyphens');
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, value: { alt: decorative ? '' : (alt ?? ''), title, folder: folderRaw, decorative } };
}

/** The record written after a successful upload. The URL must be a public address the upload service returned. */
export function validateNewAsset(input: unknown): Result<NewAsset> {
  if (!isObj(input)) return { ok: false, problems: ['The asset must be an object'] };
  const problems: string[] = [];
  const url = typeof input.url === 'string' ? input.url : '';
  if (!isSafeImage(url) || !/^https:\/\//.test(url)) problems.push('The stored image address must be https');
  if (typeof input.mimeType !== 'string' || !/^image\/(jpeg|png|webp|avif|gif)$/.test(input.mimeType)) {
    problems.push('The image type is not allowed');
  }
  if (typeof input.sizeBytes !== 'number' || !Number.isInteger(input.sizeBytes) || input.sizeBytes <= 0) {
    problems.push('The file size is not valid');
  }
  if (typeof input.sha256 !== 'string' || !SHA256.test(input.sha256)) problems.push('The checksum is not valid');
  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    value: { url, mimeType: input.mimeType as string, sizeBytes: input.sizeBytes as number, sha256: input.sha256 as string },
  };
}

/** A short name for the file list when no title was given: the file name without its folder and extension. */
export function fallbackTitle(url: string): string {
  const name = url.split('/').pop() ?? 'image';
  return name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').slice(0, 160) || 'image';
}
