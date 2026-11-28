import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { videos } from '../db/schema';
import { Result, validateVideo, VideoInput } from './videos.rules';

@Injectable()
export class VideosService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  private checked(result: Result<VideoInput>): VideoInput {
    if (!result.ok) throw new BadRequestException(result.problems.join('; '));
    return result.value;
  }

  async list(tenantId: string) {
    return this.db.select().from(videos).where(eq(videos.tenantId, tenantId)).orderBy(asc(videos.title));
  }

  async get(tenantId: string, id: number) {
    const [row] = await this.db.select().from(videos).where(and(eq(videos.id, id), eq(videos.tenantId, tenantId))).limit(1);
    if (!row) throw new NotFoundException('Video not found');
    return row;
  }

  async create(tenantId: string, actor: string, ip: string | null, raw: unknown) {
    const input = this.checked(validateVideo(raw));
    return this.db.transaction(async (tx) => {
      const [row] = await tx.insert(videos).values({ tenantId, ...input, createdBy: actor, updatedBy: actor }).returning();
      await this.audit.record(actor, 'video.create', ip, tx, { before: {}, after: { title: row.title, provider: row.provider } }, tenantId);
      return row;
    });
  }

  async update(tenantId: string, actor: string, ip: string | null, id: number, raw: unknown) {
    const input = this.checked(validateVideo(raw));
    return this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(videos)
        .where(and(eq(videos.id, id), eq(videos.tenantId, tenantId)))
        .limit(1)
        .for('update');
      if (!current) throw new NotFoundException('Video not found');
      const [row] = await tx
        .update(videos)
        .set({ ...input, updatedBy: actor, updatedAt: new Date() })
        .where(eq(videos.id, id))
        .returning();
      await this.audit.record(actor, 'video.update', ip, tx, { before: { title: current.title }, after: { title: row.title } }, tenantId);
      return row;
    });
  }

  /** Case studies that used this video keep their page and lose only the embed (the database sets the link to empty). */
  async remove(tenantId: string, actor: string, ip: string | null, id: number) {
    return this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(videos)
        .where(and(eq(videos.id, id), eq(videos.tenantId, tenantId)))
        .limit(1)
        .for('update');
      if (!current) throw new NotFoundException('Video not found');
      await tx.delete(videos).where(eq(videos.id, id));
      await this.audit.record(actor, 'video.delete', ip, tx, { before: { title: current.title }, after: {} }, tenantId);
      return { removed: true };
    });
  }
}
