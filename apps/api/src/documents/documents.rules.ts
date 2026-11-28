/** Documents and file governance (blueprint section 19). Pure rules: versions, approval, retention and access. */

const EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'text/plain': 'txt',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

/**
 * Filename for a download. Keeps only letters, digits, dot, dash and underscore, so the value is
 * safe inside a Content-Disposition header. The extension comes from the MIME type, not the title.
 */
export function safeFilename(title: string, mimeType: string): string {
  const stem = title.normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[._-]+|[._-]+$/g, '').slice(0, 120);
  const ext = EXTENSIONS[mimeType];
  return `${stem || 'document'}${ext ? `.${ext}` : ''}`;
}

export const RETENTION_POLICIES = ['1y', '3y', '7y', 'permanent'] as const;
export type RetentionPolicy = (typeof RETENTION_POLICIES)[number];
export const VISIBILITIES = ['internal', 'client'] as const;
export const VERSION_STATUSES = ['draft', 'in_review', 'approved', 'rejected'] as const;
export const ALLOWED_MIME = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
] as const;
export const MAX_BYTES = 50 * 1024 * 1024;

export type Result = { ok: true } | { ok: false; error: string };

export function validUpload(mimeType: string, sizeBytes: number, sha256: string): Result {
  if (!(ALLOWED_MIME as readonly string[]).includes(mimeType)) return { ok: false, error: 'File type is not allowed' };
  if (!Number.isInteger(sizeBytes) || sizeBytes < 1 || sizeBytes > MAX_BYTES) return { ok: false, error: 'File size must be between 1 byte and 50 MB' };
  if (!/^[0-9a-f]{64}$/.test(sha256)) return { ok: false, error: 'Checksum must be a SHA-256 hex digest' };
  return { ok: true };
}

/** Date a document may first be deleted. Null means it is kept permanently. */
export function retentionEndsAt(createdAt: Date, policy: RetentionPolicy): Date | null {
  if (policy === 'permanent') return null;
  const years = Number(policy.replace('y', ''));
  const end = new Date(createdAt.getTime());
  end.setUTCFullYear(end.getUTCFullYear() + years);
  return end;
}

/** A document under legal hold, or still inside its retention period, cannot be deleted. */
export function canDelete(doc: { retentionPolicy: string; createdAt: Date; legalHold: boolean }, now: Date): Result {
  if (doc.legalHold) return { ok: false, error: 'This document is under legal hold' };
  if (doc.retentionPolicy === 'permanent') return { ok: false, error: 'Permanent records cannot be deleted' };
  const end = retentionEndsAt(doc.createdAt, doc.retentionPolicy as RetentionPolicy);
  if (end && now.getTime() < end.getTime()) return { ok: false, error: `Retained until ${end.toISOString().slice(0, 10)}` };
  return { ok: true };
}

export type Viewer = { kind: 'staff' } | { kind: 'client'; contactId: number };

/** Staff see everything. A client sees only client-visible documents addressed to their own contact. */
export function canView(doc: { visibility: string; clientContactId: number | null }, viewer: Viewer): boolean {
  if (viewer.kind === 'staff') return true;
  return doc.visibility === 'client' && doc.clientContactId !== null && doc.clientContactId === viewer.contactId;
}

export function canSubmit(status: string): Result {
  return status === 'draft' || status === 'rejected' ? { ok: true } : { ok: false, error: 'Only a draft or rejected version can be submitted' };
}

/** Four-eyes: the person who uploaded a version cannot approve it. */
export function canDecide(status: string, uploadedBy: string, decidedBy: string): Result {
  if (status !== 'in_review') return { ok: false, error: 'Only a version in review can be decided' };
  if (uploadedBy === decidedBy) return { ok: false, error: 'The person who uploaded a version cannot approve it' };
  return { ok: true };
}

export function nextVersionNo(existing: number[]): number {
  return existing.length === 0 ? 1 : Math.max(...existing) + 1;
}
