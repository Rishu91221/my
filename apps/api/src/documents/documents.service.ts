import { BadRequestException, ConflictException, HttpException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { createHash } from 'crypto';
import { AuditService } from '../common/audit.service';
import { pickChanged } from '../common/audit-values.rules';
import { DB, Db } from '../db/db.module';
import { documents, documentVersions, storageQuotas } from '../db/schema';
import { UploadsService } from '../uploads/uploads.service';
import { canDecide, canDelete, canSubmit, canView, nextVersionNo, RETENTION_POLICIES, safeFilename, validUpload, Viewer, VISIBILITIES } from './documents.rules';
import { buildFolderTree, validateFolder } from './folders.rules';
import { canPreview } from './preview.rules';
import { checksumMatches } from './integrity.rules';
import { effectiveQuota, quotaStatus, summarizeStorage, uploadWithinQuota } from './storage.rules';

export interface UploadInput {
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
}

@Injectable()
export class DocumentsService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService, private readonly storage: UploadsService) {}

  private checkUpload(u: UploadInput) {
    const check = validUpload(u.mimeType, u.sizeBytes, u.sha256);
    if (!check.ok) throw new BadRequestException(check.error);
  }

  /** Creates the document and its first version (draft). File bytes are already in R2 under storageKey. */
  async create(
    input: { title: string; category: string; visibility: string; retentionPolicy: string; clientContactId?: number; projectId?: number; upload: UploadInput },
    actor: string,
    ip: string | null,
    tenantId: string,
  ) {
    if (!(RETENTION_POLICIES as readonly string[]).includes(input.retentionPolicy)) throw new BadRequestException('Unknown retention policy');
    if (!(VISIBILITIES as readonly string[]).includes(input.visibility)) throw new BadRequestException('Unknown visibility');
    this.checkUpload(input.upload);
    return this.db.transaction(async (tx) => {
      // Serialises uploads per tenant, so two requests cannot both read the same usage and both pass the quota.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${tenantId}))`);
      const usage = await this.usageFor(tx, tenantId);
      const gate = uploadWithinQuota({ totalBytes: usage.totalBytes, sizeBytes: input.upload.sizeBytes, quotaBytes: usage.quotaBytes });
      if (!gate.ok) throw new HttpException(gate.error, HttpStatus.PAYLOAD_TOO_LARGE);
      const [doc] = await tx
        .insert(documents)
        .values({
          tenantId,
          title: input.title,
          category: input.category,
          visibility: input.visibility,
          retentionPolicy: input.retentionPolicy,
          clientContactId: input.clientContactId ?? null,
          projectId: input.projectId ?? null,
          createdBy: actor,
        })
        .returning();
      const [version] = await tx
        .insert(documentVersions)
        .values({ tenantId, documentId: doc.id, versionNo: 1, ...input.upload, uploadedBy: actor })
        .returning();
      await this.audit.record(actor, `document.create:${doc.id}`, ip, tx);
      return { ...doc, currentVersion: version };
    });
  }

  async addVersion(documentId: number, upload: UploadInput, actor: string, ip: string | null) {
    this.checkUpload(upload);
    return this.db.transaction(async (tx) => {
      const [doc] = await tx.select().from(documents).where(and(eq(documents.id, documentId), isNull(documents.deletedAt))).limit(1);
      if (!doc) throw new NotFoundException('Document not found');
      const existing = await tx.select({ n: documentVersions.versionNo }).from(documentVersions).where(eq(documentVersions.documentId, documentId));
      const [version] = await tx
        .insert(documentVersions)
        .values({ documentId, versionNo: nextVersionNo(existing.map((r) => r.n)), ...upload, uploadedBy: actor })
        .returning();
      await this.audit.record(actor, `document.version:${documentId}:${version.versionNo}`, ip, tx);
      return version;
    });
  }

  async submit(versionId: number, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [v] = await tx.select().from(documentVersions).where(eq(documentVersions.id, versionId)).limit(1).for('update');
      if (!v) throw new NotFoundException('Version not found');
      const check = canSubmit(v.status);
      if (!check.ok) throw new ConflictException(check.error);
      await this.audit.record(actor, `document.submit:${versionId}`, ip, tx);
      const [updated] = await tx.update(documentVersions).set({ status: 'in_review' }).where(eq(documentVersions.id, versionId)).returning();
      return updated;
    });
  }

  /** Four-eyes: the person who uploaded the version cannot approve it. */
  async decide(versionId: number, approve: boolean, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [v] = await tx.select().from(documentVersions).where(eq(documentVersions.id, versionId)).limit(1).for('update');
      if (!v) throw new NotFoundException('Version not found');
      const check = canDecide(v.status, v.uploadedBy, actor);
      if (!check.ok) throw new ConflictException(check.error);
      const status = approve ? 'approved' : 'rejected';
      await this.audit.record(actor, `document.${status}:${versionId}`, ip, tx);
      const [updated] = await tx
        .update(documentVersions)
        .set({ status, decidedBy: actor, decidedAt: new Date() })
        .where(eq(documentVersions.id, versionId))
        .returning();
      return updated;
    });
  }

  async setLegalHold(documentId: number, hold: boolean, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [doc] = await tx.update(documents).set({ legalHold: hold }).where(eq(documents.id, documentId)).returning();
      if (!doc) throw new NotFoundException('Document not found');
      await this.audit.record(actor, `document.legal_hold:${documentId}:${hold}`, ip, tx);
      return doc;
    });
  }

  /** Soft delete, and only when retention and legal hold allow it. The record stays for audit. */
  async remove(documentId: number, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [doc] = await tx.select().from(documents).where(and(eq(documents.id, documentId), isNull(documents.deletedAt))).limit(1).for('update');
      if (!doc) throw new NotFoundException('Document not found');
      const check = canDelete(doc, new Date());
      if (!check.ok) throw new ConflictException(check.error);
      await this.audit.record(actor, `document.delete:${documentId}`, ip, tx);
      const [updated] = await tx.update(documents).set({ deletedAt: new Date() }).where(eq(documents.id, documentId)).returning();
      return updated;
    });
  }

  async versions(documentId: number) {
    return this.db.select().from(documentVersions).where(eq(documentVersions.documentId, documentId)).orderBy(desc(documentVersions.versionNo));
  }

  /** Versions waiting for a decision, oldest first. */
  async reviewQueue() {
    return this.db
      .select({
        versionId: documentVersions.id,
        documentId: documents.id,
        title: documents.title,
        versionNo: documentVersions.versionNo,
        uploadedBy: documentVersions.uploadedBy,
        sizeBytes: documentVersions.sizeBytes,
        mimeType: documentVersions.mimeType,
        createdAt: documentVersions.createdAt,
      })
      .from(documentVersions)
      .innerJoin(documents, eq(documents.id, documentVersions.documentId))
      .where(and(eq(documentVersions.status, 'in_review'), isNull(documents.deletedAt)))
      .orderBy(asc(documentVersions.createdAt));
  }

  /** Finds a version for download and records the download in the audit log. Deleted documents are never served. */
  async downloadTarget(versionId: number, actor: string, ip: string | null) {
    const row = await this.contentRow(versionId);
    await this.audit.record(actor, `document.download:${versionId}`, ip);
    return {
      storageKey: row.version.storageKey,
      filename: safeFilename(`${row.title}-v${row.version.versionNo}`, row.version.mimeType),
    };
  }

  /** The version row for a content route. Deleted gives 404. Purged content is gone, so 410. */
  private async contentRow(versionId: number) {
    const [row] = await this.db
      .select({ version: documentVersions, title: documents.title, deletedAt: documents.deletedAt, purgedAt: documents.purgedAt })
      .from(documentVersions)
      .innerJoin(documents, eq(documents.id, documentVersions.documentId))
      .where(eq(documentVersions.id, versionId))
      .limit(1);
    if (!row || row.deletedAt) throw new NotFoundException('Version not found');
    if (row.purgedAt) throw new HttpException('The content of this document was purged under its retention policy', HttpStatus.GONE);
    return row;
  }

  /**
   * Checks a version can be previewed inline and records the preview. Only PDF and raster images. Other
   * types get 415, so the admin uses the download route for them. Audited before any bytes are read.
   */
  async previewTarget(versionId: number, actor: string, ip: string | null) {
    const row = await this.contentRow(versionId);
    if (!canPreview(row.version.mimeType)) {
      throw new HttpException('This file type cannot be previewed. Download it instead.', HttpStatus.UNSUPPORTED_MEDIA_TYPE);
    }
    await this.audit.record(actor, `document.preview:${versionId}`, ip);
    return {
      storageKey: row.version.storageKey,
      mimeType: row.version.mimeType,
      filename: safeFilename(`${row.title}-v${row.version.versionNo}`, row.version.mimeType),
    };
  }

  /**
   * Re-reads a version's object from R2, hashes it and compares with the stored sha256. Read-only for the
   * document, but audited. Throws 503 through UploadsService when R2 is not configured, before any audit row.
   * Returns the hashes, never the file bytes.
   */
  async verifyVersion(versionId: number, actor: string, ip: string | null) {
    const row = await this.contentRow(versionId);
    const stored = row.version.sha256;
    let computed: string | null = null;
    try {
      const file = await this.storage.openObject(row.version.storageKey);
      const hash = createHash('sha256');
      for await (const chunk of file.body) hash.update(chunk as Buffer);
      computed = hash.digest('hex');
    } catch (e) {
      if (e instanceof HttpException) throw e;
      computed = null; // object missing or unreadable: reported as such, not as a match
    }
    const match = computed !== null && checksumMatches(stored, computed);
    const outcome = computed === null ? 'unreadable' : match ? 'match' : 'mismatch';
    await this.audit.record(actor, `document.verify:${versionId}:${outcome}`, ip);
    return { versionId, readable: computed !== null, match, storedSha256: stored, computedSha256: computed };
  }

  /** Moves a document to a folder. Audited with the old and new folder. No 2FA: moving does not change content. */
  async moveToFolder(documentId: number, folder: string, actor: string, ip: string | null) {
    const check = validateFolder(folder);
    if (!check.ok) throw new BadRequestException(check.error);
    return this.db.transaction(async (tx) => {
      const [doc] = await tx
        .select()
        .from(documents)
        .where(and(eq(documents.id, documentId), isNull(documents.deletedAt)))
        .limit(1)
        .for('update');
      if (!doc) throw new NotFoundException('Document not found');
      if (doc.purgedAt) throw new ConflictException('A purged document cannot be moved');
      if (doc.folder === folder) return doc;
      await this.audit.record(actor, `document.move:${documentId}`, ip, tx, pickChanged({ folder: doc.folder }, { folder }, ['folder']));
      const [updated] = await tx.update(documents).set({ folder }).where(eq(documents.id, documentId)).returning();
      return updated;
    });
  }

  /** Folder tree with document counts. Excludes deleted and purged documents. */
  async folderTree() {
    const rows = await this.db
      .select({ folder: documents.folder, count: sql<number>`count(*)::int` })
      .from(documents)
      .where(and(isNull(documents.deletedAt), isNull(documents.purgedAt)))
      .groupBy(documents.folder);
    return buildFolderTree(rows);
  }

  /** Bytes and file counts by category and by folder. Purged content is excluded, because it no longer exists in storage. */
  async storageUsage(tenantId: string) {
    return this.usageFor(this.db, tenantId);
  }

  private async usageFor(executor: Pick<Db, 'select'>, tenantId: string) {
    const rows = await executor
      .select({ mimeType: documentVersions.mimeType, sizeBytes: documentVersions.sizeBytes, folder: documents.folder })
      .from(documentVersions)
      .innerJoin(documents, eq(documents.id, documentVersions.documentId))
      .where(and(eq(documents.tenantId, tenantId), eq(documentVersions.tenantId, tenantId), isNull(documents.purgedAt)));
    const summary = summarizeStorage(rows);
    const quotaBytes = await this.quotaFor(tenantId, executor);
    return { ...summary, quotaBytes, ...quotaStatus(summary.totalBytes, quotaBytes) };
  }

  /** The tenant's quota: the admin-set row if present, else DOCUMENT_QUOTA_BYTES, else the default. */
  async quotaFor(tenantId: string, executor: Pick<Db, 'select'> = this.db): Promise<number> {
    const [row] = await executor.select({ quotaBytes: storageQuotas.quotaBytes }).from(storageQuotas).where(eq(storageQuotas.tenantId, tenantId)).limit(1);
    return effectiveQuota(row ? row.quotaBytes : null, process.env.DOCUMENT_QUOTA_BYTES);
  }

  /** Sets the tenant's quota. The caller has already checked the step-up code and the value. */
  async setQuota(tenantId: string, bytes: number, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(storageQuotas)
        .values({ tenantId, quotaBytes: bytes, updatedAt: new Date() })
        .onConflictDoUpdate({ target: storageQuotas.tenantId, set: { quotaBytes: bytes, updatedAt: new Date() } })
        .returning();
      await this.audit.record(actor, `document.quota:${bytes}`, ip, tx);
      return { quotaBytes: row.quotaBytes };
    });
  }

  /** Lists documents a viewer may see. Clients get only their own approved versions. */
  async list(viewer: Viewer) {
    const docs = await this.db.select().from(documents).where(isNull(documents.deletedAt)).orderBy(desc(documents.id));
    const visible = docs.filter((d) => canView(d, viewer));
    const out = [];
    for (const d of visible) {
      const versions = await this.versions(d.id);
      const shown = viewer.kind === 'client' ? versions.filter((v) => v.status === 'approved') : versions;
      out.push({ ...d, versions: shown });
    }
    return out;
  }
}
