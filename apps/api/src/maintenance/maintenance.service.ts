import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { contacts, maintenanceContracts, projects } from '../db/schema';
import { todayIso } from '../workforce/dates';
import { ContractInput, isExpiringSoon, validateContract } from './maintenance.rules';

@Injectable()
export class MaintenanceService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  list() {
    return this.db.select().from(maintenanceContracts).orderBy(desc(maintenanceContracts.id));
  }

  async create(input: ContractInput & { contactId: number; projectId?: number }, actor: string, ip: string | null) {
    const check = validateContract(input);
    if (!check.ok) throw new BadRequestException(check.error);
    const [c] = await this.db.select({ id: contacts.id }).from(contacts).where(eq(contacts.id, input.contactId)).limit(1);
    if (!c) throw new NotFoundException('Contact not found');
    if (input.projectId) {
      const [p] = await this.db.select({ id: projects.id }).from(projects).where(eq(projects.id, input.projectId)).limit(1);
      if (!p) throw new NotFoundException('Project not found');
    }
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(maintenanceContracts)
        .values({
          contactId: input.contactId,
          projectId: input.projectId ?? null,
          name: input.name.trim(),
          tier: input.tier,
          startDate: input.startDate,
          endDate: input.endDate,
          monthlyFeeMinor: input.monthlyFeeMinor,
          hoursPerMonth: input.hoursPerMonth,
          createdBy: actor,
        })
        .returning();
      await this.audit.record(actor, `maintenance.create:${row.id}`, ip, tx);
      return row;
    });
  }

  async cancel(id: number, actor: string, ip: string | null) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(maintenanceContracts).where(eq(maintenanceContracts.id, id)).limit(1).for('update');
      if (!row) throw new NotFoundException('Contract not found');
      if (row.status === 'cancelled') throw new ConflictException('Contract is already cancelled');
      const [updated] = await tx.update(maintenanceContracts).set({ status: 'cancelled' }).where(eq(maintenanceContracts.id, id)).returning();
      await this.audit.record(actor, `maintenance.cancel:${id}`, ip, tx);
      return updated;
    });
  }

  /** Active contracts that end within the next `withinDays` days. */
  async expiring(withinDays: number) {
    const rows = await this.db.select().from(maintenanceContracts).where(eq(maintenanceContracts.status, 'active'));
    const today = todayIso();
    return rows.filter((r) => isExpiringSoon(r.endDate, today, withinDays));
  }
}
