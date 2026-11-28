import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { clientUsers, companies, contacts } from '../db/schema';
import { DEFAULT_TENANT_ID } from '../common/tenant.rules';
import { ClientGrantsService } from './client-grants.service';
import { normalizePhone, validateGstin, validatePhone } from './company-profile.rules';

const profileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().max(500).nullish(),
  gstin: z.string().trim().max(15).nullish(),
  phone: z.string().trim().max(20).nullish(),
});

@Injectable()
export class ClientCompanyService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService, private readonly grants: ClientGrantsService) {}

  private async companyIdFor(contactId: number): Promise<number | null> {
    const [row] = await this.db.select({ companyId: contacts.companyId }).from(contacts).where(eq(contacts.id, contactId)).limit(1);
    return row?.companyId ?? null;
  }

  private async roleOf(clientId: number): Promise<{ role: string; tenantId: string } | null> {
    const [row] = await this.db
      .select({ role: clientUsers.role, tenantId: clientUsers.tenantId })
      .from(clientUsers)
      .where(eq(clientUsers.id, clientId))
      .limit(1);
    return row ?? null;
  }

  /** Members of the signed-in client's company, with role and last sign-in. Email is not shown to other members. */
  async team(client: { id: number; contactId: number }) {
    const companyId = await this.companyIdFor(client.contactId);
    if (!companyId) return { linked: false as const, members: [] };
    const rows = await this.db
      .select({
        id: clientUsers.id,
        role: clientUsers.role,
        lastLoginAt: clientUsers.lastLoginAt,
        name: contacts.name,
      })
      .from(clientUsers)
      .innerJoin(contacts, eq(clientUsers.contactId, contacts.id))
      .where(eq(contacts.companyId, companyId))
      .orderBy(asc(contacts.name));
    return {
      linked: true as const,
      members: rows.map((r) => ({ id: r.id, name: r.name, role: r.role, lastLoginAt: r.lastLoginAt, isYou: r.id === client.id })),
    };
  }

  /** The signed-in client's company. `canEdit` tells the screen whether to show the form. The server checks again on save. */
  async get(client: { id: number; contactId: number }) {
    const who = (await this.roleOf(client.id)) ?? { role: 'viewer', tenantId: DEFAULT_TENANT_ID };
    const canEdit = await this.grants.can(who.role, 'commercial', who.tenantId);
    const companyId = await this.companyIdFor(client.contactId);
    if (!companyId) return { linked: false as const, canEdit };
    const [row] = await this.db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
    if (!row) return { linked: false as const, canEdit };
    return {
      linked: true as const,
      canEdit,
      name: row.name,
      address: row.address ?? '',
      gstin: row.gstin ?? '',
      phone: row.phone ?? '',
      industry: row.industry ?? null,
      domain: row.domain ?? null,
    };
  }

  async update(client: { id: number; contactId: number; email: string }, ip: string, body: unknown) {
    const parsed = profileSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid input');
    const input = parsed.data;
    const gstin = input.gstin ? input.gstin.toUpperCase() : null;
    const gstinProblem = validateGstin(gstin);
    if (gstinProblem) throw new BadRequestException(gstinProblem);
    const phoneProblem = validatePhone(input.phone);
    if (phoneProblem) throw new BadRequestException(phoneProblem);

    const companyId = await this.companyIdFor(client.contactId);
    if (!companyId) throw new NotFoundException('No company is linked to your account. Please contact Nova Horizon.');

    const [row] = await this.db
      .update(companies)
      .set({
        name: input.name,
        address: input.address ? input.address : null,
        gstin,
        phone: normalizePhone(input.phone ?? null),
      })
      .where(eq(companies.id, companyId))
      .returning({ id: companies.id, name: companies.name, address: companies.address, gstin: companies.gstin, phone: companies.phone });
    await this.audit.record(`client:${client.email}`, `client.company:update:${companyId}`, ip);
    return { linked: true as const, canEdit: true, name: row.name, address: row.address ?? '', gstin: row.gstin ?? '', phone: row.phone ?? '' };
  }
}
