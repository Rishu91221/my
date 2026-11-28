import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { proposalTemplates } from '../db/schema';
import { TEMPLATE_BODY_MAX, TEMPLATE_NAME_MAX, validateTemplate } from './proposal.rules';

const templateSchema = z.object({
  name: z.string().trim().min(1).max(TEMPLATE_NAME_MAX),
  body: z.string().min(1).max(TEMPLATE_BODY_MAX),
});

function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === '23505' || err?.cause?.code === '23505';
}

@Injectable()
export class ProposalTemplatesService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  list() {
    return this.db.select().from(proposalTemplates).orderBy(desc(proposalTemplates.active), asc(proposalTemplates.name));
  }

  private parse(body: unknown): { name: string; body: string } {
    const parsed = templateSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid template');
    const problem = validateTemplate(parsed.data.name, parsed.data.body);
    if (problem) throw new BadRequestException(problem);
    return { name: parsed.data.name.trim(), body: parsed.data.body.trim() };
  }

  async create(actor: string, ip: string, body: unknown) {
    const input = this.parse(body);
    try {
      const [row] = await this.db
        .insert(proposalTemplates)
        .values({ ...input, createdBy: actor })
        .returning();
      await this.audit.record(actor, `proposal.template:create:${row.id}`, ip);
      return row;
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('A template with this name already exists');
      throw e;
    }
  }

  async update(id: number, actor: string, ip: string, body: unknown) {
    const input = this.parse(body);
    const [existing] = await this.db.select().from(proposalTemplates).where(eq(proposalTemplates.id, id)).limit(1);
    if (!existing) throw new NotFoundException('Template not found');
    try {
      const [row] = await this.db
        .update(proposalTemplates)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(proposalTemplates.id, id))
        .returning();
      await this.audit.record(actor, `proposal.template:update:${id}`, ip);
      return row;
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('A template with this name already exists');
      throw e;
    }
  }

  async deactivate(id: number, actor: string, ip: string) {
    const [row] = await this.db
      .update(proposalTemplates)
      .set({ active: false, updatedAt: new Date() })
      .where(eq(proposalTemplates.id, id))
      .returning();
    if (!row) throw new NotFoundException('Template not found');
    await this.audit.record(actor, `proposal.template:deactivate:${id}`, ip);
    return row;
  }
}
