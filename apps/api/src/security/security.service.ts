import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, ilike, inArray, lt, lte, ne } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { auditEvents, sessions } from '../db/schema';
import { toCsv } from '../analytics/metrics';
import { cleanSearch, deviceLabel } from './session-rules';
import { LOGIN_ACTIONS, clampLoginLimit } from './login-activity.rules';

export type AuditFilter = { tenantId: string; q?: string; actor?: string; action?: string; from?: string; to?: string; before?: number; limit?: number };

@Injectable()
export class SecurityService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  /** The signed-in admin's own live sessions. Other admins' sessions are never shown here. */
  async listSessions(tenantId: string, username: string, currentSid: string, now: Date = new Date()) {
    const rows = await this.db
      .select()
      .from(sessions)
      .where(and(eq(sessions.tenantId, tenantId), eq(sessions.username, username), gte(sessions.expiresAt, now)))
      .orderBy(desc(sessions.lastSeenAt))
      .limit(50);
    return rows.map((s) => ({
      id: s.id,
      current: s.id === currentSid,
      device: deviceLabel(s.userAgent),
      ip: s.ip,
      createdAt: s.createdAt,
      lastSeenAt: s.lastSeenAt,
      expiresAt: s.expiresAt,
    }));
  }

  /** Revokes one of the admin's own sessions. The current session must be ended with logout instead. */
  async revokeSession(tenantId: string, actor: string, ip: string, currentSid: string, sid: string) {
    if (sid === currentSid) throw new BadRequestException('To end this session, sign out instead');
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .delete(sessions)
        .where(and(eq(sessions.tenantId, tenantId), eq(sessions.id, sid), eq(sessions.username, actor)))
        .returning({ id: sessions.id });
      if (!row) throw new NotFoundException('Session not found');
      await this.audit.record(actor, `Revoked session ${sid.slice(0, 8)}`, ip, tx);
      return { ok: true };
    });
  }

  /** Ends every other session the admin has. Callers must check a 2FA code first. */
  async signOutOthers(tenantId: string, actor: string, ip: string, currentSid: string) {
    return this.db.transaction(async (tx) => {
      const removed = await tx
        .delete(sessions)
        .where(and(eq(sessions.tenantId, tenantId), eq(sessions.username, actor), ne(sessions.id, currentSid)))
        .returning({ id: sessions.id });
      await this.audit.record(actor, `Signed out ${removed.length} other session(s)`, ip, tx);
      return { signedOut: removed.length };
    });
  }

  /** Audit search, newest first. Pass `before` (an event id) to load the next page. */
  async searchAudit(f: AuditFilter) {
    const limit = Math.min(Math.max(f.limit ?? 50, 1), 200);
    const conditions = [eq(auditEvents.tenantId, f.tenantId)];
    const q = cleanSearch(f.q);
    if (q) conditions.push(ilike(auditEvents.action, `%${q}%`));
    const actor = cleanSearch(f.actor);
    if (actor) conditions.push(ilike(auditEvents.actorUsername, `%${actor}%`));
    const action = cleanSearch(f.action);
    if (action) conditions.push(ilike(auditEvents.action, `%${action}%`));
    if (f.from) conditions.push(gte(auditEvents.createdAt, new Date(`${f.from}T00:00:00+05:30`)));
    if (f.to) conditions.push(lte(auditEvents.createdAt, new Date(`${f.to}T23:59:59.999+05:30`)));
    if (f.before) conditions.push(lt(auditEvents.id, f.before));

    const rows = await this.db
      .select()
      .from(auditEvents)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(auditEvents.id))
      .limit(limit + 1);
    const hasMore = rows.length > limit;
    const events = hasMore ? rows.slice(0, limit) : rows;
    return { events, nextBefore: hasMore ? events[events.length - 1].id : null };
  }

  /** Login, failed login and logout events for this tenant, newest first. Optionally one username. */
  async loginActivity(tenantId: string, opts: { username?: string; limit?: unknown } = {}) {
    const conditions = [eq(auditEvents.tenantId, tenantId), inArray(auditEvents.action, [...LOGIN_ACTIONS])];
    const username = cleanSearch(opts.username);
    if (username) conditions.push(eq(auditEvents.actorUsername, username));
    const rows = await this.db
      .select({
        id: auditEvents.id,
        createdAt: auditEvents.createdAt,
        actorUsername: auditEvents.actorUsername,
        action: auditEvents.action,
        ipAddress: auditEvents.ipAddress,
      })
      .from(auditEvents)
      .where(and(...conditions))
      .orderBy(desc(auditEvents.id))
      .limit(clampLoginLimit(opts.limit));
    return rows;
  }

  /** Audit export for the same filters, capped at 5,000 rows. */
  async auditCsv(f: AuditFilter, now: Date = new Date()) {
    const pages: Awaited<ReturnType<SecurityService['searchAudit']>>['events'] = [];
    let before: number | undefined = f.before;
    while (pages.length < 5000) {
      const page = await this.searchAudit({ ...f, before, limit: 200 });
      pages.push(...page.events);
      if (!page.nextBefore) break;
      before = page.nextBefore;
    }
    const stamp = now.toISOString().slice(0, 10);
    return {
      filename: `nova-audit-${stamp}.csv`,
      csv: toCsv(
        ['time', 'actor', 'action', 'ip'],
        pages.map((e) => [e.createdAt.toISOString(), e.actorUsername ?? '', e.action, e.ipAddress ?? '']),
      ),
    };
  }
}
