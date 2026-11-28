import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, ne } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { caseStudies, videos } from '../db/schema';
import { embedUrl } from '../videos/videos.rules';
import { CaseInput, isPubliclyVisible, publishProblems, Result, statusAfterEdit, validateCaseStudy } from './case-study.rules';

type CaseRow = typeof caseStudies.$inferSelect;

@Injectable()
export class CaseStudyService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  private checked(result: Result<CaseInput>): CaseInput {
    if (!result.ok) throw new BadRequestException(result.problems.join('; '));
    return result.value;
  }

  private async lock(tx: Db, tenantId: string, id: number): Promise<CaseRow> {
    const [row] = await tx
      .select()
      .from(caseStudies)
      .where(and(eq(caseStudies.id, id), eq(caseStudies.tenantId, tenantId)))
      .limit(1)
      .for('update');
    if (!row) throw new NotFoundException('Case study not found');
    return row;
  }

  private async assertVideo(tx: Db, tenantId: string, videoId: number | null): Promise<void> {
    if (videoId === null) return;
    const [v] = await tx.select({ id: videos.id }).from(videos).where(and(eq(videos.id, videoId), eq(videos.tenantId, tenantId))).limit(1);
    if (!v) throw new BadRequestException('The linked video was not found');
  }

  private async assertSlugFree(tx: Db, tenantId: string, slug: string, exceptId: number | null): Promise<void> {
    const where = exceptId === null
      ? and(eq(caseStudies.tenantId, tenantId), eq(caseStudies.slug, slug))
      : and(eq(caseStudies.tenantId, tenantId), eq(caseStudies.slug, slug), ne(caseStudies.id, exceptId));
    const [row] = await tx.select({ id: caseStudies.id }).from(caseStudies).where(where).limit(1);
    if (row) throw new ConflictException('Another case study already uses this address (slug)');
  }

  async list(tenantId: string, status: string | null) {
    const where = status
      ? and(eq(caseStudies.tenantId, tenantId), eq(caseStudies.status, status))
      : eq(caseStudies.tenantId, tenantId);
    return this.db.select().from(caseStudies).where(where).orderBy(asc(caseStudies.sortOrder), desc(caseStudies.id));
  }

  async get(tenantId: string, id: number): Promise<CaseRow> {
    const [row] = await this.db
      .select()
      .from(caseStudies)
      .where(and(eq(caseStudies.id, id), eq(caseStudies.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new NotFoundException('Case study not found');
    return row;
  }

  async create(tenantId: string, actor: string, ip: string | null, raw: unknown): Promise<CaseRow> {
    const input = this.checked(validateCaseStudy(raw));
    return this.db.transaction(async (tx) => {
      await this.assertVideo(tx, tenantId, input.videoId);
      await this.assertSlugFree(tx, tenantId, input.slug, null);
      const [row] = await tx
        .insert(caseStudies)
        .values({ tenantId, ...input, status: 'draft', publishedAt: null, createdBy: actor, updatedBy: actor })
        .returning();
      await this.audit.record(actor, 'case.create', ip, tx, { before: {}, after: { slug: row.slug, title: row.title } }, tenantId);
      return row;
    });
  }

  async update(tenantId: string, actor: string, ip: string | null, id: number, raw: unknown): Promise<CaseRow> {
    const input = this.checked(validateCaseStudy(raw));
    return this.db.transaction(async (tx) => {
      const current = await this.lock(tx, tenantId, id);
      if (current.status === 'archived') throw new ConflictException('This case study is archived. Restore it before changing it.');
      await this.assertVideo(tx, tenantId, input.videoId);
      await this.assertSlugFree(tx, tenantId, input.slug, id);
      const status = statusAfterEdit(current.status);
      const [row] = await tx
        .update(caseStudies)
        .set({ ...input, status, publishedAt: null, updatedBy: actor, updatedAt: new Date() })
        .where(eq(caseStudies.id, id))
        .returning();
      await this.audit.record(
        actor,
        'case.update',
        ip,
        tx,
        { before: { status: current.status, title: current.title }, after: { status, title: row.title } },
        tenantId,
      );
      return row;
    });
  }

  async publish(tenantId: string, actor: string, ip: string | null, id: number): Promise<CaseRow> {
    return this.db.transaction(async (tx) => {
      const current = await this.lock(tx, tenantId, id);
      if (current.status === 'archived') throw new ConflictException('This case study is archived. Restore it before publishing.');
      const problems = publishProblems(current);
      if (problems.length > 0) throw new BadRequestException(problems.join('; '));
      const now = new Date();
      const [row] = await tx
        .update(caseStudies)
        .set({ status: 'published', publishedAt: now, updatedBy: actor, updatedAt: now })
        .where(eq(caseStudies.id, id))
        .returning();
      await this.audit.record(actor, 'case.publish', ip, tx, { before: { status: current.status }, after: { status: 'published' } }, tenantId);
      return row;
    });
  }

  async unpublish(tenantId: string, actor: string, ip: string | null, id: number): Promise<CaseRow> {
    return this.db.transaction(async (tx) => {
      const current = await this.lock(tx, tenantId, id);
      if (current.status === 'archived') throw new ConflictException('This case study is archived. Restore it first.');
      const [row] = await tx
        .update(caseStudies)
        .set({ status: 'draft', publishedAt: null, updatedBy: actor, updatedAt: new Date() })
        .where(eq(caseStudies.id, id))
        .returning();
      await this.audit.record(actor, 'case.unpublish', ip, tx, { before: { status: current.status }, after: { status: 'draft' } }, tenantId);
      return row;
    });
  }

  async setArchived(tenantId: string, actor: string, ip: string | null, id: number, archived: boolean): Promise<CaseRow> {
    return this.db.transaction(async (tx) => {
      const current = await this.lock(tx, tenantId, id);
      if (archived === (current.status === 'archived')) return current;
      const [row] = await tx
        .update(caseStudies)
        .set({ status: archived ? 'archived' : 'draft', publishedAt: archived ? current.publishedAt : null, updatedBy: actor, updatedAt: new Date() })
        .where(eq(caseStudies.id, id))
        .returning();
      await this.audit.record(actor, archived ? 'case.archive' : 'case.restore', ip, tx, { before: { status: current.status }, after: { status: row.status } }, tenantId);
      return row;
    });
  }

  /** Published case studies for the portfolio: featured first, then the chosen order, then the newest. */
  async listPublic(tenantId: string, now: Date = new Date()) {
    const rows = await this.db
      .select()
      .from(caseStudies)
      .where(and(eq(caseStudies.tenantId, tenantId), eq(caseStudies.status, 'published')))
      .orderBy(desc(caseStudies.featured), asc(caseStudies.sortOrder), desc(caseStudies.publishedAt));
    return rows.filter((r) => isPubliclyVisible(r, now)).map(publicShape);
  }

  async getPublic(tenantId: string, slug: string, now: Date = new Date()) {
    const [row] = await this.db
      .select()
      .from(caseStudies)
      .where(and(eq(caseStudies.tenantId, tenantId), eq(caseStudies.slug, slug)))
      .limit(1);
    if (!row || !isPubliclyVisible(row, now)) throw new NotFoundException('Case study not found');
    let video: null | {
      title: string; provider: string; embedUrl: string | null; posterUrl: string | null; caption: string | null; transcript: string | null; durationSeconds: number | null;
    } = null;
    if (row.videoId !== null) {
      const [v] = await this.db.select().from(videos).where(and(eq(videos.id, row.videoId), eq(videos.tenantId, tenantId))).limit(1);
      if (v) {
        video = {
          title: v.title,
          provider: v.provider,
          embedUrl: embedUrl(v),
          posterUrl: v.posterUrl,
          caption: v.caption,
          transcript: v.transcript,
          durationSeconds: v.durationSeconds,
        };
      }
    }
    return { ...publicShape(row), video };
  }
}

/** The fields a visitor may see. Internal fields (who edited, the video id) are left out. */
function publicShape(r: CaseRow) {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    clientName: r.clientName,
    industry: r.industry,
    summary: r.summary,
    challenge: r.challenge,
    approach: r.approach,
    outcome: r.outcome,
    metrics: r.metrics,
    technologies: r.technologies,
    services: r.services,
    heroUrl: r.heroUrl,
    gallery: r.gallery,
    featured: r.featured,
    publishedAt: r.publishedAt,
  };
}
