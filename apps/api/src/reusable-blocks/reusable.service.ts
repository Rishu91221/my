import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { reusableBlocks } from '../db/schema';
import { Result, ReusableInput, validateReusable } from './reusable.rules';

@Injectable()
export class ReusableService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  private checked(result: Result<ReusableInput>): ReusableInput {
    if (!result.ok) throw new BadRequestException(result.problems.join('; '));
    return result.value;
  }

  async list(tenantId: string) {
    return this.db.select().from(reusableBlocks).where(eq(reusableBlocks.tenantId, tenantId)).orderBy(asc(reusableBlocks.name));
  }

  async get(tenantId: string, id: number) {
    const [row] = await this.db
      .select()
      .from(reusableBlocks)
      .where(and(eq(reusableBlocks.id, id), eq(reusableBlocks.tenantId, tenantId)))
      .limit(1);
    if (!row) throw new NotFoundException('Block not found');
    return row;
  }

  async create(tenantId: string, actor: string, ip: string | null, raw: unknown) {
    const input = this.checked(validateReusable(raw));
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(reusableBlocks)
        .values({ tenantId, ...input, createdBy: actor, updatedBy: actor })
        .returning();
      await this.audit.record(actor, 'reusable.create', ip, tx, { before: {}, after: { name: row.name } }, tenantId);
      return row;
    });
  }

  async update(tenantId: string, actor: string, ip: string | null, id: number, raw: unknown) {
    const input = this.checked(validateReusable(raw));
    return this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(reusableBlocks)
        .where(and(eq(reusableBlocks.id, id), eq(reusableBlocks.tenantId, tenantId)))
        .limit(1)
        .for('update');
      if (!current) throw new NotFoundException('Block not found');
      const [row] = await tx
        .update(reusableBlocks)
        .set({ ...input, updatedBy: actor, updatedAt: new Date() })
        .where(eq(reusableBlocks.id, id))
        .returning();
      await this.audit.record(actor, 'reusable.update', ip, tx, { before: { name: current.name }, after: { name: row.name } }, tenantId);
      return row;
    });
  }

  /** Pages that inserted this block keep their own copy, so deleting the library entry changes no page. */
  async remove(tenantId: string, actor: string, ip: string | null, id: number) {
    return this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(reusableBlocks)
        .where(and(eq(reusableBlocks.id, id), eq(reusableBlocks.tenantId, tenantId)))
        .limit(1)
        .for('update');
      if (!current) throw new NotFoundException('Block not found');
      await tx.delete(reusableBlocks).where(eq(reusableBlocks.id, id));
      await this.audit.record(actor, 'reusable.delete', ip, tx, { before: { name: current.name }, after: {} }, tenantId);
      return { removed: true };
    });
  }
}
