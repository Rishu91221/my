/** Storage usage (blueprint section 19). Pure rules: group stored bytes by file category and by folder. */

export const CATEGORIES = ['pdf', 'image', 'video', 'office', 'text', 'archive', 'other'] as const;
export type MimeCategory = (typeof CATEGORIES)[number];

export function mimeCategory(mimeType: string): MimeCategory {
  if (mimeType === 'application/pdf') return 'pdf';
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('text/')) return 'text';
  if (mimeType === 'application/zip') return 'archive';
  if (mimeType.startsWith('application/vnd.openxmlformats-officedocument.')) return 'office';
  return 'other';
}

export type StorageRow = { mimeType: string; folder: string; sizeBytes: number };

export type StorageSummary = {
  totalBytes: number;
  totalFiles: number;
  byCategory: { category: MimeCategory; bytes: number; files: number }[];
  byFolder: { folder: string; bytes: number; files: number }[];
};

/**
 * Totals per version row. Categories come out in a fixed order (zero rows included) so the screen is stable.
 * Folders are sorted by bytes, largest first.
 */
export function summarizeStorage(rows: StorageRow[]): StorageSummary {
  const byCat = new Map<MimeCategory, { bytes: number; files: number }>(CATEGORIES.map((c) => [c, { bytes: 0, files: 0 }]));
  const byFolder = new Map<string, { bytes: number; files: number }>();
  let totalBytes = 0;
  for (const row of rows) {
    totalBytes += row.sizeBytes;
    const cat = byCat.get(mimeCategory(row.mimeType)) ?? { bytes: 0, files: 0 };
    cat.bytes += row.sizeBytes;
    cat.files += 1;
    byCat.set(mimeCategory(row.mimeType), cat);
    const folder = byFolder.get(row.folder) ?? { bytes: 0, files: 0 };
    folder.bytes += row.sizeBytes;
    folder.files += 1;
    byFolder.set(row.folder, folder);
  }
  return {
    totalBytes,
    totalFiles: rows.length,
    byCategory: CATEGORIES.map((category) => ({ category, ...(byCat.get(category) ?? { bytes: 0, files: 0 }) })),
    byFolder: [...byFolder.entries()]
      .map(([folder, v]) => ({ folder, bytes: v.bytes, files: v.files }))
      .sort((a, b) => b.bytes - a.bytes || (a.folder < b.folder ? -1 : a.folder > b.folder ? 1 : 0)),
  };
}

/* ---------------- Storage quota (blueprint section 19) ---------------- */

export const DEFAULT_QUOTA_BYTES = 10 * 1024 ** 3;
export const QUOTA_WARNING_PERCENT = 80;
export const QUOTA_CRITICAL_PERCENT = 95;
export type QuotaLevel = 'ok' | 'warning' | 'critical' | 'over';

/** How full the quota is, and what to tell the admin. A zero or negative quota counts as full. */
export function quotaStatus(totalBytes: number, quotaBytes: number): { percentUsed: number; level: QuotaLevel } {
  const percentUsed = quotaBytes > 0 ? Math.round((totalBytes / quotaBytes) * 1000) / 10 : 100;
  const level: QuotaLevel =
    percentUsed > 100 ? 'over' : percentUsed >= QUOTA_CRITICAL_PERCENT ? 'critical' : percentUsed >= QUOTA_WARNING_PERCENT ? 'warning' : 'ok';
  return { percentUsed, level };
}

/** Whether an upload fits. A full or over-full quota refuses any upload, even a zero-byte one. */
export function uploadWithinQuota(args: { totalBytes: number; sizeBytes: number; quotaBytes: number }): { ok: true } | { ok: false; error: string } {
  if (args.quotaBytes <= 0 || args.totalBytes + args.sizeBytes > args.quotaBytes || args.totalBytes >= args.quotaBytes) {
    return { ok: false, error: 'Storage quota reached. Free space or ask an admin to raise the quota before uploading.' };
  }
  return { ok: true };
}

export const MAX_QUOTA_BYTES = 10 * 1024 ** 4; // 10 TB ceiling for an admin-set quota

/** Checks an admin-entered quota in bytes. Must be a whole number above zero and at most the ceiling. */
export function validateQuotaBytes(input: unknown): { ok: true; value: number } | { ok: false; error: string } {
  if (typeof input !== 'number' || !Number.isSafeInteger(input) || input <= 0) {
    return { ok: false, error: 'Quota must be a whole number of bytes above zero' };
  }
  if (input > MAX_QUOTA_BYTES) return { ok: false, error: 'Quota cannot exceed 10 TB' };
  return { ok: true, value: input };
}

/** The quota in force: the admin-set value when one exists, otherwise the environment default. */
export function effectiveQuota(stored: number | null, envRaw: string | undefined): number {
  return stored !== null && stored > 0 ? stored : parseQuotaBytes(envRaw);
}

/** Reads the quota from the environment. Anything that is not a positive whole number gives the default. */
export function parseQuotaBytes(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_QUOTA_BYTES;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : DEFAULT_QUOTA_BYTES;
}
