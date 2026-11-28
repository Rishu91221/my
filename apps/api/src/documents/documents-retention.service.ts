import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gt, isNull, ne, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { documents, documentVersions } from '../db/schema';
import { UploadsService } from '../uploads/uploads.service';
import { canPurge, PURGE_BATCH_SIZE, RetentionStatus, retentionEnd, retentionStatus } from './retention.rules';

/** Actor recorded for purges that no person started (the worker). */
export const RETENTION_ACTOR = 'system:retention';

export interface CleanupReport {
  dryRun: boolean;
  scanned: number;
  due: number;
  purged: number;
  skipped: number;
  failed: number;
  failedIds: number[];
  /** Dry run only: the first due documents (at most one batch), for review. */
  candidates: { id: number; title: string; endsAt: string | null }[];
}

type PurgeOutcome = 'purged' | 'skipped';

/**
 * Retention clean-up (blueprint section 19). Deletes the stored objects of documents whose retention period
 * has ended, then keeps the metadata row (with checksums) and sets purged_at as proof of deletion.
 */
@Injectable()
export class DocumentsRetentionService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService, private readonly storage: UploadsService) {}

  /**
   * Scans documents in batches of PURGE_BATCH_SIZE, by id. A dry run changes nothing. A real run purges each due
   * document in its own transaction. Worker-callable: pass `now`, `dryRun` and, for a person, their username and IP.
   * Stops the whole run when R2 is not configured (503), so nothing is half-done for lack of storage.
   */
  async runRetentionCleanup(now: Date, dryRun: boolean, actor: string = RETENTION_ACTOR, ip: string | null = null): Promise<CleanupReport> {
    const report: CleanupReport = { dryRun, scanned: 0, due: 0, purged: 0, skipped: 0, failed: 0, failedIds: [], candidates: [] };
    let cursor = 0;
    for (;;) {
      const batch = await this.db
        .select({
          id: documents.id,
          title: documents.title,
          createdAt: documents.createdAt,
          retentionPolicy: documents.retentionPolicy,
          legalHold: documents.legalHold,
          purgedAt: documents.purgedAt,
        })
        .from(documents)
        .where(
          and(
            gt(documents.id, cursor),
            isNull(documents.purgedAt),
            eq(documents.legalHold, false),
            ne(documents.retentionPolicy, 'permanent'),
          ),
        )
        .orderBy(asc(documents.id))
        .limit(PURGE_BATCH_SIZE);
      if (batch.length === 0) break;
      cursor = batch[batch.length - 1].id;
      report.scanned += batch.length;

      for (const row of batch) {
        if (!canPurge(row, now).ok) continue;
        report.due += 1;
        if (dryRun) {
          if (report.candidates.length < PURGE_BATCH_SIZE) {
            report.candidates.push({ id: row.id, title: row.title, endsAt: retentionEnd(row)?.toISOString() ?? null });
          }
          continue;
        }
        try {
          const outcome = await this.purgeOne(row.id, now, actor, ip);
          if (outcome === 'purged') report.purged += 1;
          else report.skipped += 1;
        } catch (e) {
          if (e instanceof HttpException && e.getStatus() === HttpStatus.SERVICE_UNAVAILABLE) throw e;
          report.failed += 1;
          report.failedIds.push(row.id);
        }
      }
      if (batch.length < PURGE_BATCH_SIZE) break;
    }
    return report;
  }

  /**
   * One document, in one transaction. The row is locked and the rule is checked again, so a legal hold placed
   * a moment earlier still stops the purge. The audit row is written first (fail-closed): if it fails, nothing is deleted.
   */
  private async purgeOne(documentId: number, now: Date, actor: string, ip: string | null): Promise<PurgeOutcome> {
    return this.db.transaction(async (tx): Promise<PurgeOutcome> => {
      const [doc] = await tx.select().from(documents).where(eq(documents.id, documentId)).limit(1).for('update');
      if (!doc || !canPurge(doc, now).ok) return 'skipped';
      const versions = await tx.select({ key: documentVersions.storageKey }).from(documentVersions).where(eq(documentVersions.documentId, documentId));
      await this.audit.record(actor, `document.purge:${documentId}`, ip, tx);
      for (const v of versions) await this.storage.deleteObject(v.key);
      await tx.update(documents).set({ purgedAt: now }).where(eq(documents.id, documentId));
      return 'purged';
    });
  }

  /** Every document with its retention status and end date, earliest end first. Metadata only, never file content. */
  async overview(now: Date) {
    const docs = await this.db
      .select({
        id: documents.id,
        title: documents.title,
        category: documents.category,
        folder: documents.folder,
        retentionPolicy: documents.retentionPolicy,
        legalHold: documents.legalHold,
        createdAt: documents.createdAt,
        purgedAt: documents.purgedAt,
        deletedAt: documents.deletedAt,
      })
      .from(documents)
      .orderBy(asc(documents.id));

    const sizes = await this.db
      .select({ documentId: documentVersions.documentId, bytes: sql<number>`coalesce(sum(${documentVersions.sizeBytes}), 0)::float8` })
      .from(documentVersions)
      .groupBy(documentVersions.documentId);
    const sizeOf = new Map(sizes.map((s) => [s.documentId, Number(s.bytes)]));

    const counts: Record<RetentionStatus, number> = { purged: 0, held: 0, permanent: 0, retained: 0, due: 0, unknown_policy: 0 };
    const rows = docs.map((d) => {
      const status = retentionStatus(d, now);
      counts[status] += 1;
      const end = retentionEnd(d);
      return {
        id: d.id,
        title: d.title,
        category: d.category,
        folder: d.folder,
        retentionPolicy: d.retentionPolicy,
        legalHold: d.legalHold,
        deleted: d.deletedAt !== null,
        status,
        endsAt: end ? end.toISOString() : null,
        purgedAt: d.purgedAt ? d.purgedAt.toISOString() : null,
        sizeBytes: sizeOf.get(d.id) ?? 0,
      };
    });
    rows.sort((a, b) => {
      if (a.endsAt === b.endsAt) return a.id - b.id;
      if (a.endsAt === null) return 1;
      if (b.endsAt === null) return -1;
      return a.endsAt < b.endsAt ? -1 : 1;
    });
    return { now: now.toISOString(), counts, rows };
  }
}
