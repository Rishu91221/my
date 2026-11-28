import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { contentEntries } from '../db/schema';
import { SERVICE_RECORDS } from './service-records';
import { INDUSTRY_RECORDS } from './industry-records';
import {
  blueprintSlugs,
  CatalogueKind,
  CatalogueRecord,
  contentKey,
  ContentStatus,
  parseStored,
  planSave,
  statusAfterSave,
  StoredEntry,
  toPublicRecord,
  validateRecord,
} from './catalogue.rules';

@Injectable()
export class CatalogueService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  private seed(kind: CatalogueKind): CatalogueRecord[] {
    return kind === 'services' ? SERVICE_RECORDS : INDUSTRY_RECORDS;
  }

  private seedRecord(kind: CatalogueKind, slug: string): CatalogueRecord | undefined {
    return this.seed(kind).find((r) => r.slug === slug);
  }

  /** Reads the stored entries for the given slugs in one query, keyed by content key. */
  private async loadStored(tenantId: string, kind: CatalogueKind, slugs: string[]): Promise<Map<string, StoredEntry>> {
    const out = new Map<string, StoredEntry>();
    if (slugs.length === 0) return out;
    const rows = await this.db
      .select()
      .from(contentEntries)
      .where(and(inArray(contentEntries.key, slugs.map((s) => contentKey(kind, s))), eq(contentEntries.tenantId, tenantId)));
    for (const row of rows) {
      const entry = parseStored(row.data);
      if (entry) out.set(row.key, entry);
    }
    return out;
  }

  /** Public: published entries only, in blueprint order. */
  async listPublic(tenantId: string, kind: CatalogueKind): Promise<Record<string, unknown>[]> {
    const slugs = blueprintSlugs(kind);
    const stored = await this.loadStored(tenantId, kind, slugs);
    const out: Record<string, unknown>[] = [];
    for (const slug of slugs) {
      const entry = stored.get(contentKey(kind, slug));
      if (entry?.status === 'published') out.push(toPublicRecord(kind, entry.record));
    }
    return out;
  }

  /** Public: one published entry, or null when it is unpublished or unknown. */
  async getPublic(tenantId: string, kind: CatalogueKind, slug: string): Promise<Record<string, unknown> | null> {
    const stored = await this.loadStored(tenantId, kind, [slug]);
    const entry = stored.get(contentKey(kind, slug));
    return entry?.status === 'published' ? toPublicRecord(kind, entry.record) : null;
  }

  /** Admin: every blueprint entry with its status, whether it has been saved, and its problems. */
  async adminList(tenantId: string, kind: CatalogueKind) {
    const slugs = blueprintSlugs(kind);
    const stored = await this.loadStored(tenantId, kind, slugs);
    return slugs.map((slug) => {
      const entry = stored.get(contentKey(kind, slug));
      const record = entry?.record ?? this.seedRecord(kind, slug);
      return {
        slug,
        name: (record as { name?: string } | undefined)?.name ?? slug,
        status: entry?.status ?? ('draft' as ContentStatus),
        saved: Boolean(entry),
        problems: record ? validateRecord(kind, record) : ['no record'],
      };
    });
  }

  /** Admin: one entry, with the stored version when it exists and the seed draft otherwise. */
  async adminGet(tenantId: string, kind: CatalogueKind, slug: string) {
    const stored = await this.loadStored(tenantId, kind, [slug]);
    const entry = stored.get(contentKey(kind, slug));
    const record = entry?.record ?? this.seedRecord(kind, slug);
    if (!record) return null;
    return {
      status: entry?.status ?? ('draft' as ContentStatus),
      saved: Boolean(entry),
      record,
      problems: validateRecord(kind, record),
    };
  }

  /** Audit row first, then the write: if the audit row cannot be stored, the change does not happen. */
  async adminSave(tenantId: string, kind: CatalogueKind, slug: string, record: unknown, actor: string, ip: string) {
    const plan = planSave(kind, slug, record);
    if (!plan.ok) throw new BadRequestException(plan.problems.join('; '));
    await this.audit.record(actor, `Saved ${contentKey(kind, slug)}`, ip, this.db, undefined, tenantId);
    const status = statusAfterSave();
    await this.upsert(tenantId, kind, slug, { status, record: record as CatalogueRecord });
    return { status };
  }

  /** Publishes the current version only if it is complete. The record is checked again here. */
  async adminPublish(tenantId: string, kind: CatalogueKind, slug: string, actor: string, ip: string) {
    const current = await this.adminGet(tenantId, kind, slug);
    if (!current) throw new BadRequestException('Unknown entry');
    if (current.problems.length > 0) throw new BadRequestException(current.problems.join('; '));
    await this.audit.record(actor, `Published ${contentKey(kind, slug)}`, ip, this.db, undefined, tenantId);
    await this.upsert(tenantId, kind, slug, { status: 'published', record: current.record });
    return { status: 'published' as ContentStatus };
  }

  /** Takes an entry off the public site, keeping its saved record for editing. */
  async adminUnpublish(tenantId: string, kind: CatalogueKind, slug: string, actor: string, ip: string) {
    const current = await this.adminGet(tenantId, kind, slug);
    if (!current) throw new BadRequestException('Unknown entry');
    await this.audit.record(actor, `Unpublished ${contentKey(kind, slug)}`, ip, this.db, undefined, tenantId);
    await this.upsert(tenantId, kind, slug, { status: 'draft', record: current.record });
    return { status: 'draft' as ContentStatus };
  }

  private async upsert(tenantId: string, kind: CatalogueKind, slug: string, entry: StoredEntry) {
    await this.db
      .insert(contentEntries)
      .values({ tenantId, key: contentKey(kind, slug), data: entry as unknown as object })
      .onConflictDoUpdate({
        target: [contentEntries.tenantId, contentEntries.key],
        set: { data: sql`excluded.data`, updatedAt: sql`now()` },
      });
  }
}
