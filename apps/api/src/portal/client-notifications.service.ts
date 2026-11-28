import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { notifications } from '../db/schema';
import { DEFAULT_TENANT_ID } from '../common/tenant.rules';
import { clientRecipient } from './client-notifications.rules';

@Injectable()
export class ClientNotificationsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  private scope(contactId: number) {
    return and(eq(notifications.recipient, clientRecipient(contactId)), eq(notifications.tenantId, DEFAULT_TENANT_ID));
  }

  /** Newest first. Only this company's notifications are returned. */
  list(contactId: number, limit = 50) {
    return this.db
      .select({ id: notifications.id, title: notifications.title, body: notifications.body, readAt: notifications.readAt, createdAt: notifications.createdAt })
      .from(notifications)
      .where(this.scope(contactId))
      .orderBy(desc(notifications.id))
      .limit(Math.min(Math.max(limit, 1), 200));
  }

  /** Marks one notification read. The first read time is kept if it was already read. */
  async markRead(contactId: number, id: number) {
    const [row] = await this.db
      .update(notifications)
      .set({ readAt: sql`coalesce(${notifications.readAt}, now())` })
      .where(and(eq(notifications.id, id), this.scope(contactId)))
      .returning({ id: notifications.id, readAt: notifications.readAt });
    if (!row) throw new NotFoundException('Notification not found');
    return row;
  }

  /** Marks every unread notification for this company read. Returns how many changed. */
  async markAllRead(contactId: number): Promise<{ updated: number }> {
    const rows = await this.db
      .update(notifications)
      .set({ readAt: sql`now()` })
      .where(and(this.scope(contactId), isNull(notifications.readAt)))
      .returning({ id: notifications.id });
    return { updated: rows.length };
  }
}
