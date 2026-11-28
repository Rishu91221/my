import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { mediaAssets } from '../db/schema';
import { fallbackTitle, MediaMeta, NewAsset, Result, validateMediaMeta, validateNewAsset } from './media.rules';

@Injectable()
export class MediaService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  private checked<T>(result: Result<T>): T {
    if (!result.ok) throw new BadRequestException(result.problems.join('; '));
    return result.value;
  }

  async list(tenantId: string, folder: string | null) {
    const where = folder
      ? and(eq(mediaAssets.tenantId, tenantId), eq(mediaAssets.folder, folder))
      : eq(mediaAssets.tenantId, tenantId);
    return this.db.select().from(mediaAssets).where(where).orderBy(desc(mediaAssets.id));
  }

  /** Records an image that the upload service has already stored. */
  async create(tenantId: string, actor: string, ip: string | null, asset: unknown, meta: unknown) {
    const a: NewAsset = this.checked(validateNewAsset(asset));
    const m: MediaMeta = this.checked(validateMediaMeta(meta));
    return this.db.transaction(async (tx) => {
      const [clash] = await tx
        .select({ id: mediaAssets.id })
        .from(mediaAssets)
        .where(and(eq(mediaAssets.tenantId, tenantId), eq(mediaAssets.url, a.url)))
        .limit(1);
      if (clash) throw new ConflictException('This image is already in the library');
      const [row] = await tx
        .insert(mediaAssets)
        .values({
          tenantId,
          url: a.url,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
          sha256: a.sha256,
          alt: m.alt,
          title: m.title ?? fallbackTitle(a.url),
          folder: m.folder,
          decorative: m.decorative,
          createdBy: actor,
          updatedBy: actor,
        })
        .returning();
      await this.audit.record(actor, 'media.upload', ip, tx, { before: {}, after: { url: row.url, folder: row.folder } }, tenantId);
      return row;
    });
  }

  async update(tenantId: string, actor: string, ip: string | null, id: number, raw: unknown) {
    const m: MediaMeta = this.checked(validateMediaMeta(raw));
    return this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(mediaAssets)
        .where(and(eq(mediaAssets.id, id), eq(mediaAssets.tenantId, tenantId)))
        .limit(1)
        .for('update');
      if (!current) throw new NotFoundException('Image not found');
      const [row] = await tx
        .update(mediaAssets)
        .set({ alt: m.alt, title: m.title ?? fallbackTitle(current.url), folder: m.folder, decorative: m.decorative, updatedBy: actor, updatedAt: new Date() })
        .where(eq(mediaAssets.id, id))
        .returning();
      await this.audit.record(
        actor,
        'media.update',
        ip,
        tx,
        { before: { alt: current.alt, folder: current.folder }, after: { alt: row.alt, folder: row.folder } },
        tenantId,
      );
      return row;
    });
  }

  /** Removes the library record. Pages keep working: they hold the address, and the stored file stays in storage. */
  async remove(tenantId: string, actor: string, ip: string | null, id: number) {
    return this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(mediaAssets)
        .where(and(eq(mediaAssets.id, id), eq(mediaAssets.tenantId, tenantId)))
        .limit(1)
        .for('update');
      if (!current) throw new NotFoundException('Image not found');
      await tx.delete(mediaAssets).where(eq(mediaAssets.id, id));
      await this.audit.record(actor, 'media.delete', ip, tx, { before: { url: current.url, title: current.title }, after: {} }, tenantId);
      return { removed: true };
    });
  }
}
