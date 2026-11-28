/**
 * Pure helpers for the document folder and retention screens (blueprint section 19). No I/O, so the
 * checks in scripts/unit-documents-folders.ts can run them directly. Same folder rules as the API.
 */

export const ROOT_FOLDER = '/';
export const MAX_FOLDER_DEPTH = 6;
export const MAX_SEGMENT_LENGTH = 60;

/** Error message for a folder path, or null when it is valid. */
export function folderError(path: string): string | null {
  if (path === ROOT_FOLDER) return null;
  if (!path.startsWith('/')) return 'Folder must start with /';
  if (path.includes('..')) return 'Folder cannot contain ..';
  const segments = path.slice(1).split('/');
  if (segments.some((s) => s === '')) return 'Folder cannot contain empty segments';
  if (segments.length > MAX_FOLDER_DEPTH) return `Folders can be nested at most ${MAX_FOLDER_DEPTH} levels deep`;
  for (const segment of segments) {
    if (segment.length > MAX_SEGMENT_LENGTH) return `Each folder name is at most ${MAX_SEGMENT_LENGTH} characters`;
    if (!/^[a-z0-9_-]+$/.test(segment)) return 'Folder names use lowercase letters, digits, hyphen or underscore';
  }
  return null;
}

/** Text to one folder segment: lowercase, spaces to hyphens, other characters dropped, at most 60 characters. */
export function slugSegment(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, MAX_SEGMENT_LENGTH);
}

export type ChildResult = { ok: true; path: string } | { ok: false; error: string };

/** Path of a folder named `name` inside `parent`. The name is slugged first, so "Client Contracts" becomes "client-contracts". */
export function childFolder(parent: string, name: string): ChildResult {
  const segment = slugSegment(name);
  if (segment === '') return { ok: false, error: 'Give the folder a name with letters or digits' };
  const path = parent === ROOT_FOLDER ? `/${segment}` : `${parent}/${segment}`;
  const error = folderError(path);
  return error ? { ok: false, error } : { ok: true, path };
}

export function folderDepth(path: string): number {
  return path === ROOT_FOLDER ? 0 : path.slice(1).split('/').length;
}

/** Bytes for display: B, KB, MB or GB, one decimal place above bytes. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}

const STATUS_LABEL: Record<string, string> = {
  due: 'Due for clean-up',
  retained: 'Within retention',
  held: 'Legal hold',
  permanent: 'Kept permanently',
  purged: 'Purged',
  unknown_policy: 'Unknown policy',
};

export function retentionStatusLabel(status: string): string {
  return STATUS_LABEL[status] ?? 'Unknown';
}

const CATEGORY_LABEL: Record<string, string> = {
  pdf: 'PDF',
  image: 'Images',
  video: 'Video',
  office: 'Office files',
  text: 'Text',
  archive: 'Archives',
  other: 'Other',
};

export function categoryLabel(category: string): string {
  return CATEGORY_LABEL[category] ?? category;
}

/** Types the API will show inline. Mirrors the API preview rule, so the screen offers only links that will work. */
export const PREVIEWABLE_MIME: readonly string[] = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif'];

export function canPreviewMime(mimeType: string): boolean {
  return PREVIEWABLE_MIME.includes(mimeType);
}

/** The version with the highest version number, or null for none. */
export function latestVersion<T extends { versionNo: number }>(versions: T[]): T | null {
  let best: T | null = null;
  for (const v of versions) if (!best || v.versionNo > best.versionNo) best = v;
  return best;
}

/** 2FA code as typed: digits only, at most six. The same input rule as the approval screen. */
export function cleanTotp(value: string): string {
  return value.replace(/\D/g, '').slice(0, 6);
}

/** Six digits, as the authenticator app shows them. The server checks the code itself. */
export function isTotpShape(value: string): boolean {
  return /^\d{6}$/.test(value);
}
