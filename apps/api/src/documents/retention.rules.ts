/** Retention clean-up (blueprint section 19). Pure rule: when a document's content may be purged. */
import { RETENTION_POLICIES, retentionEndsAt, RetentionPolicy } from './documents.rules';

/** Documents are scanned and purged in batches of this size. */
export const PURGE_BATCH_SIZE = 50;

export type RetentionStatus = 'purged' | 'held' | 'permanent' | 'retained' | 'due' | 'unknown_policy';

export type RetentionDoc = {
  createdAt: Date;
  retentionPolicy: string;
  legalHold: boolean;
  purgedAt: Date | null;
};

/**
 * Status of a document's content. Order matters: a purged document stays purged, a legal hold beats any
 * policy, and an unknown policy is never treated as due (its end date would be invalid).
 */
export function retentionStatus(doc: RetentionDoc, now: Date): RetentionStatus {
  if (doc.purgedAt) return 'purged';
  if (doc.legalHold) return 'held';
  if (!(RETENTION_POLICIES as readonly string[]).includes(doc.retentionPolicy)) return 'unknown_policy';
  if (doc.retentionPolicy === 'permanent') return 'permanent';
  const end = retentionEndsAt(doc.createdAt, doc.retentionPolicy as RetentionPolicy);
  if (!end || Number.isNaN(end.getTime())) return 'unknown_policy';
  return now.getTime() < end.getTime() ? 'retained' : 'due';
}

/** Date the retention period ends. Null for permanent records and unknown policies. */
export function retentionEnd(doc: RetentionDoc): Date | null {
  if (!(RETENTION_POLICIES as readonly string[]).includes(doc.retentionPolicy)) return null;
  return retentionEndsAt(doc.createdAt, doc.retentionPolicy as RetentionPolicy);
}

/** Purgeable only when the retention period has ended, there is no legal hold, and the content is not already purged. */
export function canPurge(doc: RetentionDoc, now: Date): { ok: true } | { ok: false; status: RetentionStatus } {
  const status = retentionStatus(doc, now);
  return status === 'due' ? { ok: true } : { ok: false, status };
}
