import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, lte } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DEFAULT_LOCALE, Locale, SUPPORTED_LOCALES } from '../content/locale.rules';
import { DB, Db } from '../db/db.module';
import { cmsDocumentLive, cmsDocumentRevisions, cmsDocuments } from '../db/schema';
import { canPublish, canSchedule, nextRevisionNumber, payloadTooLarge } from './cms.rules';
import { DocumentKind, emptyPage, emptySite, validateDocument, validateSlug } from './document.rules';

const isSupportedLocale = (v: string): v is Locale => (SUPPORTED_LOCALES as readonly string[]).includes(v);

type DocRow = typeof cmsDocuments.$inferSelect;
type RevRow = typeof cmsDocumentRevisions.$inferSelect;

/**
 * Pages and site settings. Every method takes the tenant first, every read is filtered by it, and every write records it.
 * The lifecycle is the one the existing CMS uses: draft, scheduled, published, superseded. Archiving takes a document
 * off the public site and keeps its history.
 */
@Injectable()
export class CmsDocumentsService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  private async loadDocument(tenantId: string, id: number): Promise<DocRow> {
    const [row] = await this.db
      .select()
      .from(cmsDocuments)
      .where(and(eq(cmsDocuments.id, id), eq(cmsDocuments.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new NotFoundException('Document not found');
    return row;
  }

  /** Locks the document row, so two editors cannot take the same revision number at once. */
  private async lockActiveDocument(tx: Db, tenantId: string, id: number): Promise<DocRow> {
    const [row] = await tx
      .select()
      .from(cmsDocuments)
      .where(and(eq(cmsDocuments.id, id), eq(cmsDocuments.tenantId, tenantId)))
      .limit(1)
      .for('update');
    if (!row) throw new NotFoundException('Document not found');
    if (row.archivedAt) throw new ConflictException('This document is archived. Restore it before changing it.');
    return row;
  }

  private async lockRevision(tx: Db, tenantId: string, id: number): Promise<RevRow> {
    const [row] = await tx
      .select()
      .from(cmsDocumentRevisions)
      .where(and(eq(cmsDocumentRevisions.id, id), eq(cmsDocumentRevisions.tenantId, tenantId)))
      .limit(1)
      .for('update');
    if (!row) throw new NotFoundException('Revision not found');
    return row;
  }

  private checkDocument(kind: string, input: unknown): Record<string, unknown> {
    const result = validateDocument(kind as DocumentKind, input);
    if (!result.ok) throw new BadRequestException(result.problems.join('; '));
    return result.value;
  }

  private async insertDraft(tx: Db, tenantId: string, documentId: number, locale: string, document: unknown, actor: string): Promise<RevRow> {
    const existing = await tx
      .select({ n: cmsDocumentRevisions.revisionNo })
      .from(cmsDocumentRevisions)
      .where(
        and(
          eq(cmsDocumentRevisions.tenantId, tenantId),
          eq(cmsDocumentRevisions.documentId, documentId),
          eq(cmsDocumentRevisions.locale, locale),
        ),
      );
    const [row] = await tx
      .insert(cmsDocumentRevisions)
      .values({
        tenantId,
        documentId,
        locale,
        revisionNo: nextRevisionNumber(existing.map((r) => r.n)),
        document: document as object,
        status: 'draft',
        authoredBy: actor,
      })
      .returning();
    return row;
  }

  async createDocument(tenantId: string, actor: string, ip: string, input: { kind: string; slug?: string; title: string }) {
    if (input.kind !== 'page' && input.kind !== 'site') throw new BadRequestException('Kind must be page or site');
    const kind = input.kind as DocumentKind;
    const slug = kind === 'site' ? 'site' : validateSlug(input.slug);
    if (!slug) throw new BadRequestException('Slug must use lowercase letters, numbers and single hyphens (80 characters at most)');
    // A slug that is a language code would be read as a language prefix on the public site (/fr/...).
    if (kind === 'page' && (SUPPORTED_LOCALES as readonly string[]).includes(slug)) throw new BadRequestException('This address is reserved for a language. Choose another.');
    const title = kind === 'site' ? 'Site settings' : input.title.trim();
    if (title.length < 1 || title.length > 160) throw new BadRequestException('Title must be 1 to 160 characters');
    const initial = kind === 'site' ? emptySite() : emptyPage(title);

    return this.db.transaction(async (tx) => {
      const [dupe] = await tx
        .select({ id: cmsDocuments.id })
        .from(cmsDocuments)
        .where(and(eq(cmsDocuments.tenantId, tenantId), eq(cmsDocuments.kind, kind), eq(cmsDocuments.slug, slug)))
        .limit(1);
      if (dupe) throw new ConflictException('A document with this address already exists');
      const [doc] = await tx
        .insert(cmsDocuments)
        .values({ tenantId, kind, slug, title, createdBy: actor })
        .returning();
      await this.insertDraft(tx, tenantId, doc.id, DEFAULT_LOCALE, initial, actor);
      await this.audit.record(actor, `cms.document.create:${doc.id}:${kind}:${slug}`, ip, tx, undefined, tenantId);
      return doc;
    });
  }

  listDocuments(tenantId: string) {
    return this.db
      .select()
      .from(cmsDocuments)
      .where(eq(cmsDocuments.tenantId, tenantId))
      .orderBy(asc(cmsDocuments.kind), asc(cmsDocuments.slug));
  }

  /** One document with every saved revision (newest first) and the versions currently live. */
  async getDocument(tenantId: string, id: number) {
    const doc = await this.loadDocument(tenantId, id);
    const revisions = await this.db
      .select()
      .from(cmsDocumentRevisions)
      .where(and(eq(cmsDocumentRevisions.tenantId, tenantId), eq(cmsDocumentRevisions.documentId, id)))
      .orderBy(desc(cmsDocumentRevisions.id))
      .limit(200);
    const live = await this.db
      .select()
      .from(cmsDocumentLive)
      .where(and(eq(cmsDocumentLive.tenantId, tenantId), eq(cmsDocumentLive.documentId, id)));
    return { document: doc, revisions, live };
  }

  /** Drafts need no second code. Nothing is public until it is published. */
  async saveDraft(tenantId: string, actor: string, ip: string, id: number, locale: string, input: unknown) {
    if (!isSupportedLocale(locale)) throw new BadRequestException('This language is not supported');
    if (payloadTooLarge(input)) throw new BadRequestException('Content is too large');
    return this.db.transaction(async (tx) => {
      const doc = await this.lockActiveDocument(tx, tenantId, id);
      const value = this.checkDocument(doc.kind, input);
      const row = await this.insertDraft(tx, tenantId, id, locale, value, actor);
      await this.audit.record(actor, `cms.document.draft:${id}:${locale}:${row.revisionNo}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  async schedule(tenantId: string, actor: string, ip: string, revisionId: number, at: Date) {
    return this.db.transaction(async (tx) => {
      const rev = await this.lockRevision(tx, tenantId, revisionId);
      if (!canPublish(rev.status)) throw new ConflictException('Only a draft or scheduled revision can be scheduled');
      await this.lockActiveDocument(tx, tenantId, rev.documentId);
      const check = canSchedule(at, new Date());
      if (!check.ok) throw new BadRequestException(check.error);
      const [row] = await tx
        .update(cmsDocumentRevisions)
        .set({ status: 'scheduled', scheduledAt: at })
        .where(and(eq(cmsDocumentRevisions.id, revisionId), eq(cmsDocumentRevisions.tenantId, tenantId)))
        .returning();
      await this.audit.record(actor, `cms.document.schedule:${rev.documentId}:${rev.locale}:${rev.revisionNo}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  async publish(tenantId: string, actor: string, ip: string, revisionId: number) {
    return this.db.transaction(async (tx) => {
      const rev = await this.lockRevision(tx, tenantId, revisionId);
      return this.publishLocked(tx, tenantId, rev, actor, ip);
    });
  }

  /**
   * Makes a revision live for its language. The revision it replaces is marked superseded and keeps its full
   * document, so the history of every publish can be read back. The document is checked again before it goes out.
   */
  private async publishLocked(tx: Db, tenantId: string, rev: RevRow, actor: string, ip: string | null) {
    if (!canPublish(rev.status)) throw new ConflictException('This revision is already live or superseded');
    const doc = await this.lockActiveDocument(tx, tenantId, rev.documentId);
    this.checkDocument(doc.kind, rev.document);
    const now = new Date();
    await tx
      .update(cmsDocumentRevisions)
      .set({ status: 'superseded' })
      .where(
        and(
          eq(cmsDocumentRevisions.tenantId, tenantId),
          eq(cmsDocumentRevisions.documentId, rev.documentId),
          eq(cmsDocumentRevisions.locale, rev.locale),
          eq(cmsDocumentRevisions.status, 'published'),
        ),
      );
    const [live] = await tx
      .update(cmsDocumentRevisions)
      .set({ status: 'published', publishedBy: actor, publishedAt: now, scheduledAt: null })
      .where(and(eq(cmsDocumentRevisions.id, rev.id), eq(cmsDocumentRevisions.tenantId, tenantId)))
      .returning();
    await tx
      .insert(cmsDocumentLive)
      .values({ tenantId, documentId: rev.documentId, locale: rev.locale, revisionId: rev.id, document: rev.document as object, publishedAt: now })
      .onConflictDoUpdate({
        target: [cmsDocumentLive.tenantId, cmsDocumentLive.documentId, cmsDocumentLive.locale],
        set: { revisionId: rev.id, document: rev.document as object, publishedAt: now },
      });
    await this.audit.record(actor, `cms.document.publish:${rev.documentId}:${rev.locale}:${rev.revisionNo}`, ip, tx, undefined, tenantId);
    return live;
  }

  /** Restoring an old version never overwrites history: its document is copied into a new draft. */
  async copyToDraft(tenantId: string, actor: string, ip: string, revisionId: number) {
    const [rev] = await this.db
      .select()
      .from(cmsDocumentRevisions)
      .where(and(eq(cmsDocumentRevisions.id, revisionId), eq(cmsDocumentRevisions.tenantId, tenantId)))
      .limit(1);
    if (!rev) throw new NotFoundException('Revision not found');
    return this.db.transaction(async (tx) => {
      await this.lockActiveDocument(tx, tenantId, rev.documentId);
      const row = await this.insertDraft(tx, tenantId, rev.documentId, rev.locale, rev.document, actor);
      await this.audit.record(actor, `cms.document.copy:${rev.documentId}:${rev.locale}:${rev.revisionNo}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /**
   * Archives or restores a document. Archiving takes every language off the public site, cancels scheduled
   * publishes for it, and keeps all revisions. Restoring brings it back as a document with nothing live until it is published again.
   */
  async setArchived(tenantId: string, actor: string, ip: string, id: number, archived: boolean) {
    return this.db.transaction(async (tx) => {
      const doc = await this.loadDocument(tenantId, id);
      if (archived === (doc.archivedAt !== null)) return doc;
      if (archived) {
        await tx
          .delete(cmsDocumentLive)
          .where(and(eq(cmsDocumentLive.tenantId, tenantId), eq(cmsDocumentLive.documentId, id)));
        await tx
          .update(cmsDocumentRevisions)
          .set({ status: 'draft', scheduledAt: null })
          .where(
            and(
              eq(cmsDocumentRevisions.tenantId, tenantId),
              eq(cmsDocumentRevisions.documentId, id),
              eq(cmsDocumentRevisions.status, 'scheduled'),
            ),
          );
      }
      const [row] = await tx
        .update(cmsDocuments)
        .set({ archivedAt: archived ? new Date() : null })
        .where(and(eq(cmsDocuments.id, id), eq(cmsDocuments.tenantId, tenantId)))
        .returning();
      await this.audit.record(actor, `cms.document.${archived ? 'archive' : 'restore'}:${id}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /** Public page for a slug. Falls back to the default language when the requested one is not live. */
  async livePage(tenantId: string, slug: string, locale: Locale) {
    if (!validateSlug(slug)) throw new NotFoundException('Page not found');
    return this.liveDocument(tenantId, 'page', slug, locale);
  }

  liveSite(tenantId: string, locale: Locale) {
    return this.liveDocument(tenantId, 'site', 'site', locale);
  }

  private async liveDocument(tenantId: string, kind: DocumentKind, slug: string, locale: Locale) {
    const [doc] = await this.db
      .select({ id: cmsDocuments.id })
      .from(cmsDocuments)
      .where(
        and(
          eq(cmsDocuments.tenantId, tenantId),
          eq(cmsDocuments.kind, kind),
          eq(cmsDocuments.slug, slug),
          isNull(cmsDocuments.archivedAt),
        ),
      )
      .limit(1);
    if (!doc) throw new NotFoundException('Page not found');
    const wanted = [...new Set<string>([locale, DEFAULT_LOCALE])];
    const rows = await this.db
      .select()
      .from(cmsDocumentLive)
      .where(
        and(
          eq(cmsDocumentLive.tenantId, tenantId),
          eq(cmsDocumentLive.documentId, doc.id),
          inArray(cmsDocumentLive.locale, wanted),
        ),
      );
    const chosen = rows.find((r) => r.locale === locale) ?? rows.find((r) => r.locale === DEFAULT_LOCALE);
    if (!chosen) throw new NotFoundException('Page not published');
    return { locale: chosen.locale, document: chosen.document };
  }

  /**
   * Publishes scheduled revisions whose time has come. Run by the worker. This is the one deliberately cross-tenant
   * query: it sweeps every tenant's due revisions, and each one is published under its own tenant, never another's.
   */
  async publishDue(now = new Date()): Promise<number> {
    const due = await this.db
      .select({ id: cmsDocumentRevisions.id, tenantId: cmsDocumentRevisions.tenantId })
      .from(cmsDocumentRevisions)
      .where(and(eq(cmsDocumentRevisions.status, 'scheduled'), lte(cmsDocumentRevisions.scheduledAt, now)))
      .orderBy(asc(cmsDocumentRevisions.scheduledAt))
      .limit(20);
    let published = 0;
    for (const row of due) {
      try {
        await this.db.transaction(async (tx) => {
          const rev = await this.lockRevision(tx, row.tenantId, row.id);
          if (rev.status !== 'scheduled') return;
          await this.publishLocked(tx, row.tenantId, rev, 'scheduler', null);
          published += 1;
        });
      } catch (e) {
        console.error(`scheduled document publish failed for revision ${row.id}:`, e instanceof Error ? e.message : e);
      }
    }
    return published;
  }
}
