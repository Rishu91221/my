import { Inject, Injectable } from '@nestjs/common';
import { desc } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { auditEvents } from '../db/schema';
import type { AuditValues } from './audit-values.rules';
import { DEFAULT_TENANT_ID } from './tenant.rules';

@Injectable()
export class AuditService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Write the audit row first. Callers must not perform the action if this throws (fail-closed). */
  /** Pass tenantId from the request wherever it is known. Callers that do not pass it are written to the default tenant until they are migrated. */
  async record(
    actor: string | null,
    action: string,
    ip: string | null,
    executor: Db = this.db,
    values?: AuditValues,
    tenantId: string = DEFAULT_TENANT_ID,
  ): Promise<void> {
    await executor.insert(auditEvents).values({
      tenantId,
      actorUsername: actor,
      action,
      ipAddress: ip,
      before: values ? values.before : null,
      after: values ? values.after : null,
    });
  }

  async recent(limit: number) {
    return this.db.select().from(auditEvents).orderBy(desc(auditEvents.id)).limit(limit);
  }
}
