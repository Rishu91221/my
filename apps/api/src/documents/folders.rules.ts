/** Document folders (blueprint section 19). Pure rules: path validation, segments and the folder tree. */

export const ROOT_FOLDER = '/';
export const MAX_FOLDER_DEPTH = 6;
export const MAX_SEGMENT_LENGTH = 60;

const SEGMENT = /^[a-z0-9_-]+$/;

export type FolderResult = { ok: true } | { ok: false; error: string };

/**
 * A folder is "/" or a path of 1 to 6 segments, each lowercase letters, digits, hyphen or underscore,
 * at most 60 characters. No empty segments (so no trailing or doubled slashes) and no "..".
 */
export function validateFolder(path: unknown): FolderResult {
  if (typeof path !== 'string') return { ok: false, error: 'Folder must be a text path' };
  if (path === ROOT_FOLDER) return { ok: true };
  if (!path.startsWith('/')) return { ok: false, error: 'Folder must start with /' };
  if (path.includes('..')) return { ok: false, error: 'Folder cannot contain ..' };
  const segments = path.slice(1).split('/');
  if (segments.some((s) => s === '')) return { ok: false, error: 'Folder cannot contain empty segments' };
  if (segments.length > MAX_FOLDER_DEPTH) return { ok: false, error: `Folders can be nested at most ${MAX_FOLDER_DEPTH} levels deep` };
  for (const segment of segments) {
    if (segment.length > MAX_SEGMENT_LENGTH) return { ok: false, error: `Each folder name is at most ${MAX_SEGMENT_LENGTH} characters` };
    if (!SEGMENT.test(segment)) return { ok: false, error: 'Folder names use lowercase letters, digits, hyphen or underscore' };
  }
  return { ok: true };
}

export function folderSegments(path: string): string[] {
  return path === ROOT_FOLDER ? [] : path.slice(1).split('/');
}

export function folderDepth(path: string): number {
  return folderSegments(path).length;
}

/** Every folder above a path, shallowest first, not including the root and not including the path itself. */
export function ancestorFolders(path: string): string[] {
  const segs = folderSegments(path);
  const out: string[] = [];
  for (let i = 1; i < segs.length; i++) out.push(`/${segs.slice(0, i).join('/')}`);
  return out;
}

/** True when `path` is `base` or lies inside it. Every path is inside the root. */
export function isWithinFolder(path: string, base: string): boolean {
  if (base === ROOT_FOLDER) return true;
  return path === base || path.startsWith(`${base}/`);
}

/** Parent folder of a path. The parent of a top-level folder is the root. */
export function parentFolder(path: string): string {
  const segs = folderSegments(path);
  return segs.length <= 1 ? ROOT_FOLDER : `/${segs.slice(0, -1).join('/')}`;
}

/** Turns free text into one folder segment: lowercase, spaces to hyphens, other characters dropped, at most 60 characters. */
export function slugSegment(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, MAX_SEGMENT_LENGTH);
}

export type FolderCount = { folder: string; count: number };
export type FolderNode = { path: string; name: string; depth: number; ownCount: number; totalCount: number };

function compareFolders(a: string, b: string): number {
  const sa = folderSegments(a);
  const sb = folderSegments(b);
  for (let i = 0; i < Math.min(sa.length, sb.length); i++) {
    if (sa[i] !== sb[i]) return sa[i] < sb[i] ? -1 : 1;
  }
  return sa.length - sb.length;
}

/**
 * Builds the folder tree with counts. Each folder's ownCount is the documents directly in it. totalCount
 * includes everything below it. Ancestors that hold no documents still appear, so the tree has no gaps.
 * Invalid paths are skipped. Output is sorted so that a parent always comes before its children.
 */
export function buildFolderTree(counts: FolderCount[]): FolderNode[] {
  const own = new Map<string, number>([[ROOT_FOLDER, 0]]);
  for (const { folder, count } of counts) {
    if (!validateFolder(folder).ok) continue;
    for (const ancestor of ancestorFolders(folder)) if (!own.has(ancestor)) own.set(ancestor, 0);
    if (folder !== ROOT_FOLDER && !own.has(folder)) own.set(folder, 0);
    own.set(folder, (own.get(folder) ?? 0) + count);
  }
  const paths = [...own.keys()].sort(compareFolders);
  return paths.map((path) => {
    let totalCount = 0;
    for (const other of paths) if (isWithinFolder(other, path)) totalCount += own.get(other) ?? 0;
    const segs = folderSegments(path);
    return {
      path,
      name: path === ROOT_FOLDER ? ROOT_FOLDER : segs[segs.length - 1],
      depth: segs.length,
      ownCount: own.get(path) ?? 0,
      totalCount,
    };
  });
}
