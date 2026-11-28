import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, lte, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { PUBLIC_CONTENT_KEYS } from '../content/content.controller';
import { DB, Db } from '../db/db.module';
import { contentEntries, contentRevisions } from '../db/schema';
import { canPublish, canSchedule, changedKeys, nextRevisionNumber, payloadTooLarge } from './cms.rules';
import { pickChanged } from '../common/audit-values.rules';

/** Key-based content (the nine site keys). Every method takes the tenant first. */
@Injectable()
export class CmsService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  private assertKey(key: string) {
    if (!PUBLIC_CONTENT_KEYS.has(key)) throw new BadRequestException('Unknown content key');
  }

  private async lockRevision(tx: Db, tenantId: string, id: number) {
    const [row] = await tx
      .select()
      .from(contentRevisions)
      .where(and(eq(contentRevisions.id, id), eq(contentRevisions.tenantId, tenantId)))
      .limit(1)
      .for('update');
    if (!row) throw new NotFoundException('Revision not found');
    return row;
  }

  async saveDraft(tenantId: string, key: string, data: unknown, actor: string, ip: string | null) {
    this.assertKey(key);
    if (data === undefined || data === null) throw new BadRequestException('Missing data');
    if (payloadTooLarge(data)) throw new BadRequestException('Content is too large');
    return this.db.transaction(async (tx) => {
      const existing = await tx
        .select({ n: contentRevisions.revisionNo })
        .from(contentRevisions)
        .where(and(eq(contentRevisions.tenantId, tenantId), eq(contentRevisions.key, key)));
      const [row] = await tx
        .insert(contentRevisions)
        .values({ tenantId, key, revisionNo: nextRevisionNumber(existing.map((r) => r.n)), data: data as object, status: 'draft', authoredBy: actor })
        .returning();
      await this.audit.record(actor, `cms.draft:${key}:${row.revisionNo}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  listRevisions(tenantId: string, key: string) {
    this.assertKey(key);
    return this.db
      .select()
      .from(contentRevisions)
      .where(and(eq(contentRevisions.tenantId, tenantId), eq(contentRevisions.key, key)))
      .orderBy(desc(contentRevisions.revisionNo))
      .limit(100);
  }

  async schedule(tenantId: string, id: number, at: Date, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const rev = await this.lockRevision(tx, tenantId, id);
      if (!canPublish(rev.status)) throw new ConflictException('Only a draft or scheduled revision can be scheduled');
      const check = canSchedule(at, new Date());
      if (!check.ok) throw new BadRequestException(check.error);
      await this.audit.record(actor, `cms.schedule:${rev.key}:${rev.revisionNo}`, ip, tx, undefined, tenantId);
      const [updated] = await tx
        .update(contentRevisions)
        .set({ status: 'scheduled', scheduledAt: at })
        .where(and(eq(contentRevisions.id, id), eq(contentRevisions.tenantId, tenantId)))
        .returning();
      return updated;
    });
  }

  /**
   * Makes a revision live. The previous live revision is marked superseded and keeps its full data,
   * so the before and after of every publish can be read back from the revision history.
   */
  async publish(tenantId: string, id: number, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const rev = await this.lockRevision(tx, tenantId, id);
      if (!canPublish(rev.status)) throw new ConflictException('This revision is already live or superseded');
      const [live] = await tx
        .select()
        .from(contentEntries)
        .where(and(eq(contentEntries.key, rev.key), eq(contentEntries.tenantId, tenantId)))
        .limit(1);
      const changed = changedKeys(live ? (live.data as Record<string, unknown>) : null, rev.data as Record<string, unknown>);
      await tx
        .update(contentRevisions)
        .set({ status: 'superseded' })
        .where(and(eq(contentRevisions.tenantId, tenantId), eq(contentRevisions.key, rev.key), eq(contentRevisions.status, 'published')));
      await tx
        .update(contentRevisions)
        .set({ status: 'published', publishedBy: actor, publishedAt: new Date(), scheduledAt: null })
        .where(and(eq(contentRevisions.id, id), eq(contentRevisions.tenantId, tenantId)));
      await tx
        .insert(contentEntries)
        .values({ tenantId, key: rev.key, data: rev.data as object })
        .onConflictDoUpdate({
          target: [contentEntries.tenantId, contentEntries.key],
          set: { data: sql`excluded.data`, updatedAt: sql`now()` },
        });
      await this.audit.record(
        actor,
        `cms.publish:${rev.key}:${rev.revisionNo}:changed=${changed.join(',') || 'none'}`,
        ip,
        tx,
        pickChanged(live ? (live.data as Record<string, unknown>) : null, rev.data as Record<string, unknown>, changed),
        tenantId,
      );
      return { key: rev.key, revisionNo: rev.revisionNo, changed };
    });
  }

  /** Restoring an old version never overwrites history: it copies that data into a new draft. */
  async copyToDraft(tenantId: string, id: number, actor: string, ip: string | null) {
    const [rev] = await this.db
      .select()
      .from(contentRevisions)
      .where(and(eq(contentRevisions.id, id), eq(contentRevisions.tenantId, tenantId)))
      .limit(1);
    if (!rev) throw new NotFoundException('Revision not found');
    return this.saveDraft(tenantId, rev.key, rev.data, actor, ip);
  }

  /**
   * Publishes scheduled revisions whose time has come. Run by the worker. This is the one deliberately cross-tenant
   * query: each due revision is published under its own tenant, never another's.
   */
  async publishDue(now = new Date()): Promise<number> {
    const due = await this.db
      .select({ id: contentRevisions.id, key: contentRevisions.key, tenantId: contentRevisions.tenantId })
      .from(contentRevisions)
      .where(and(eq(contentRevisions.status, 'scheduled'), lte(contentRevisions.scheduledAt, now)))
      .orderBy(asc(contentRevisions.scheduledAt))
      .limit(20);
    let published = 0;
    for (const row of due) {
      try {
        await this.publish(row.tenantId, row.id, 'scheduler', null);
        published += 1;
      } catch (e) {
        console.error(`scheduled publish failed for ${row.key}:`, e instanceof Error ? e.message : e);
      }
    }
    return published;
  }
}
