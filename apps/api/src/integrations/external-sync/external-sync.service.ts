import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNull, like } from 'drizzle-orm';
import { AuditService } from '../../common/audit.service';
import { decryptField } from '../../common/crypto';
import { ConfigToken } from '../../config.token';
import type { Env } from '../../config';
import { DB, Db } from '../../db/db.module';
import { companies, contacts, integrationEvents, milestones, oauthConnections, opportunities, projects, projectTasks } from '../../db/schema';
import { OAuthService } from '../oauth/oauth.service';
import type { ProviderId } from '../oauth/oauth.rules';
import { collabConnector, CollabConnector } from './collab.connectors';
import { crmConnector, CrmConnector } from './crm.connectors';
import {
  CollabItem,
  DEAL_STAGES,
  entitiesFor,
  isCrm,
  isDealStage,
  isRecordSyncState,
  isSyncProvider,
  nextSyncState,
  optionalSettings,
  payloadHash,
  PROVIDER_NAMES,
  RecordSyncState,
  requiredSettings,
  sanitizeError,
  shouldPush,
  SYNC_BATCH,
  SYNC_PROVIDERS,
  SYNC_RECORD_PREFIX,
  SyncEntity,
  SyncProvider,
  syncIds,
  targetKind,
  usesOAuth,
  validateTarget,
} from './external-sync.rules';

type SendContext = { token: string; now: Date; contactExternalId: string | null };

/** One local record, ready to compare with its stored state and, when due, to send. */
type Prepared = {
  localId: number;
  hash: string;
  error?: string;
  contactLocalId?: number;
  send?: (existingId: string | null, ctx: SendContext) => Promise<string>;
};

export type ProviderRun = { lastRunAt: string; pushed: number; failed: number; lastError: string | null };

export type ProviderStatus = {
  provider: SyncProvider;
  name: string;
  kind: 'crm' | 'collaboration';
  missingSettings: string[];
  optionalNotSet: string[];
  connected: boolean;
  targetKind: string | null;
  target: string | null;
  ready: boolean;
  counts: { synced: number; retry: number; failed: number };
  lastSyncAt: string | null;
  lastRun: ProviderRun | null;
};

const isSet = (key: string) => {
  const v = process.env[key];
  return typeof v === 'string' && v.trim().length > 0;
};

const isoDay = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

/**
 * Pushes contacts and deals to the connected CRM, and tasks and milestones to the chosen collaboration board
 * (blueprint section 21). Runs one small batch per entity on each worker tick, and on demand from the admin page.
 *
 * Each record has one row in integration_events holding its state: a hash of what was last sent, the vendor's id,
 * attempts, the next retry time and the last error. A record is sent again only when it changed or its retry time
 * has passed. A cursor per entity walks the local table in id order, so every record is visited in turn.
 * Tokens come from OAuthService (encrypted at rest) and are never logged. Errors are cleaned before storage.
 */
@Injectable()
export class ExternalSyncService {
  private readonly busy = new Set<SyncProvider>();

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ConfigToken) private readonly env: Env,
    private readonly oauth: OAuthService,
    private readonly audit: AuditService,
  ) {}

  // ---- storage helpers -----------------------------------------------------------------------------

  private async readPayload(tenantId: string, id: string): Promise<Record<string, unknown> | null> {
    const [row] = await this.db.select({ payload: integrationEvents.payload }).from(integrationEvents).where(and(eq(integrationEvents.tenantId, tenantId), eq(integrationEvents.id, id))).limit(1);
    return row && row.payload !== null && typeof row.payload === 'object' ? (row.payload as Record<string, unknown>) : null;
  }

  private async writeRow(db: Db, tenantId: string, id: string, provider: SyncProvider, type: string, payload: Record<string, unknown>, now: Date, processError: string | null = null, processedAt: Date | null = null) {
    await db
      .insert(integrationEvents)
      .values({ tenantId, id, provider, type, payload, receivedAt: now, processedAt, processError })
      .onConflictDoUpdate({ target: integrationEvents.id, set: { payload, processedAt, processError } });
  }

  private async readCursor(tenantId: string, p: SyncProvider, e: SyncEntity): Promise<number> {
    const payload = await this.readPayload(tenantId, syncIds.cursor(p, e));
    const after = payload?.after;
    return typeof after === 'number' && Number.isInteger(after) && after >= 0 ? after : 0;
  }

  private async readTarget(tenantId: string, p: SyncProvider): Promise<string | null> {
    const payload = await this.readPayload(tenantId, syncIds.config(p));
    return typeof payload?.target === 'string' && payload.target.length > 0 ? payload.target : null;
  }

  private async oauthActive(tenantId: string, p: SyncProvider): Promise<boolean> {
    const [row] = await this.db
      .select({ revokedAt: oauthConnections.revokedAt, accessTokenEnc: oauthConnections.accessTokenEnc })
      .from(oauthConnections)
      .where(and(eq(oauthConnections.tenantId, tenantId), eq(oauthConnections.provider, p)))
      .limit(1);
    return !!row && row.revokedAt === null && row.accessTokenEnc !== null;
  }

  /** Whether a provider can sync now: settings present, account connected, and a target chosen where one is needed. */
  private async readiness(tenantId: string, p: SyncProvider): Promise<{ ready: boolean; missing: string[]; connected: boolean; target: string | null }> {
    const missing = requiredSettings(p).filter((k) => !isSet(k));
    const target = await this.readTarget(tenantId, p);
    const connected = usesOAuth(p) ? await this.oauthActive(tenantId, p) : missing.length === 0;
    const needsTarget = targetKind(p) !== null;
    return { ready: missing.length === 0 && connected && (!needsTarget || target !== null), missing, connected, target };
  }

  // ---- status and settings -------------------------------------------------------------------------

  async status(tenantId: string): Promise<ProviderStatus[]> {
    const out: ProviderStatus[] = [];
    for (const p of SYNC_PROVIDERS) {
      const r = await this.readiness(tenantId, p);
      const records = await this.db
        .select({ payload: integrationEvents.payload })
        .from(integrationEvents)
        .where(and(eq(integrationEvents.tenantId, tenantId), like(integrationEvents.id, `${SYNC_RECORD_PREFIX}${p}:%`), inArray(integrationEvents.type, entitiesFor(p))));
      const counts = { synced: 0, retry: 0, failed: 0 };
      let lastSync: string | null = null;
      for (const row of records) {
        if (!isRecordSyncState(row.payload)) continue;
        const s = row.payload as RecordSyncState;
        counts[s.state === 'synced' ? 'synced' : s.state === 'retry' ? 'retry' : 'failed'] += 1;
        if (s.syncedAt && (lastSync === null || s.syncedAt > lastSync)) lastSync = s.syncedAt;
      }
      const run = await this.readPayload(tenantId, syncIds.run(p));
      out.push({
        provider: p,
        name: PROVIDER_NAMES[p],
        kind: isCrm(p) ? 'crm' : 'collaboration',
        missingSettings: r.missing,
        optionalNotSet: optionalSettings(p).filter((k) => !isSet(k)),
        connected: r.connected,
        targetKind: targetKind(p),
        target: r.target,
        ready: r.ready,
        counts,
        lastSyncAt: lastSync,
        lastRun: run && typeof run.lastRunAt === 'string' ? (run as unknown as ProviderRun) : null,
      });
    }
    return out;
  }

  /**
   * Sets where a collaboration tool writes. Changing it resets that provider's sync state, so records are created
   * again in the new place rather than updated in the old one.
   */
  async setTarget(tenantId: string, provider: string, value: string, actor: string, ip: string, now = new Date()): Promise<{ provider: SyncProvider; target: string }> {
    if (!isSyncProvider(provider)) throw new BadRequestException('Unknown provider');
    const checked = validateTarget(provider, value);
    if (!checked.ok) throw new BadRequestException(checked.error);
    const p = provider;
    await this.db.transaction(async (tx) => {
      await tx
        .delete(integrationEvents)
        .where(and(eq(integrationEvents.tenantId, tenantId), like(integrationEvents.id, `${SYNC_RECORD_PREFIX}${p}:%`), inArray(integrationEvents.type, [...entitiesFor(p), 'cursor'])));
      await this.writeRow(tx, tenantId, syncIds.config(p), p, 'config', { target: checked.value }, now);
      await this.audit.record(actor, `Set ${PROVIDER_NAMES[p]} sync target and reset its sync state`, ip, tx, undefined, tenantId);
    });
    return { provider: p, target: checked.value };
  }

  // ---- running -------------------------------------------------------------------------------------

  /** Runs one batch per entity now. Refused while a run for this provider is already in progress. */
  async runNow(tenantId: string, provider: string, now = new Date()): Promise<ProviderRun & { skipped: number }> {
    if (!isSyncProvider(provider)) throw new BadRequestException('Unknown provider');
    const r = await this.readiness(tenantId, provider);
    if (!r.ready) {
      const reason = r.missing.length > 0 ? `Missing settings: ${r.missing.join(', ')}` : !r.connected ? 'Connect the account first' : 'Choose a target first';
      throw new BadRequestException(reason);
    }
    if (this.busy.has(provider)) throw new ConflictException('A sync for this provider is already running');
    return this.runProvider(tenantId, provider, now);
  }

  /** Called from the worker tick. Never throws, so one failing provider cannot stop the others. */
  async syncDue(tenantId = 'default', now = new Date()): Promise<void> {
    for (const p of SYNC_PROVIDERS) {
      if (this.busy.has(p)) continue;
      try {
        const r = await this.readiness(tenantId, p);
        if (!r.ready) continue;
        await this.runProvider(tenantId, p, now);
      } catch (e) {
        console.error(`external sync ${p} failed:`, e instanceof Error ? sanitizeError(e.message) : 'unknown error');
      }
    }
  }

  private async runProvider(tenantId: string, p: SyncProvider, now: Date): Promise<ProviderRun & { skipped: number }> {
    this.busy.add(p);
    const summary = { pushed: 0, failed: 0, skipped: 0, lastError: null as string | null };
    try {
      const token = usesOAuth(p) ? await this.oauth.accessToken(p as ProviderId, now) : '';
      if (token === null) throw new Error('The account is not connected, or its sign-in has expired');
      const crm = isCrm(p) ? crmConnector(p) : undefined;
      const collab = !isCrm(p) ? collabConnector(p) : undefined;
      const target = (await this.readTarget(tenantId, p)) ?? '';

      for (const e of entitiesFor(p)) {
        await this.runEntity(tenantId, p, e, { token, now, crm, collab, target, summary });
      }
      await this.writeRow(this.db, tenantId, syncIds.run(p), p, 'run', { lastRunAt: now.toISOString(), pushed: summary.pushed, failed: summary.failed, lastError: summary.lastError }, now);
      return { lastRunAt: now.toISOString(), pushed: summary.pushed, failed: summary.failed, lastError: summary.lastError, skipped: summary.skipped };
    } catch (e) {
      const message = sanitizeError(e instanceof Error ? e.message : 'sync failed');
      await this.writeRow(this.db, tenantId, syncIds.run(p), p, 'run', { lastRunAt: now.toISOString(), pushed: summary.pushed, failed: summary.failed, lastError: message }, now);
      return { lastRunAt: now.toISOString(), pushed: summary.pushed, failed: summary.failed, lastError: message, skipped: summary.skipped };
    } finally {
      this.busy.delete(p);
    }
  }

  private async runEntity(
    tenantId: string,
    p: SyncProvider,
    e: SyncEntity,
    ctx: { token: string; now: Date; crm?: CrmConnector; collab?: CollabConnector; target: string; summary: { pushed: number; failed: number; skipped: number; lastError: string | null } },
  ): Promise<void> {
    const after = await this.readCursor(tenantId, p, e);
    const { prepared, lastId, fetched } = await this.prepare(tenantId, e, after, ctx);

    // Stored state for this batch, in one query.
    const ids = prepared.map((x) => syncIds.record(p, e, x.localId));
    const stored = ids.length
      ? await this.db.select({ id: integrationEvents.id, payload: integrationEvents.payload }).from(integrationEvents).where(and(eq(integrationEvents.tenantId, tenantId), inArray(integrationEvents.id, ids)))
      : [];
    const prev = new Map<string, RecordSyncState>();
    for (const row of stored) if (isRecordSyncState(row.payload)) prev.set(row.id, row.payload as RecordSyncState);

    // For deals, the contact's vendor id. A deal waits until its contact has been synced.
    const contactIds = prepared.map((x) => x.contactLocalId).filter((x): x is number => typeof x === 'number');
    const contactState = new Map<number, RecordSyncState>();
    if (contactIds.length) {
      const rows = await this.db
        .select({ id: integrationEvents.id, payload: integrationEvents.payload })
        .from(integrationEvents)
        .where(and(eq(integrationEvents.tenantId, tenantId), inArray(integrationEvents.id, contactIds.map((id) => syncIds.record(p, 'contact', id)))));
      for (const row of rows) {
        const localId = Number(row.id.split(':').pop());
        if (isRecordSyncState(row.payload)) contactState.set(localId, row.payload as RecordSyncState);
      }
    }

    for (const item of prepared) {
      const id = syncIds.record(p, e, item.localId);
      const old = prev.get(id) ?? null;

      if (item.error !== undefined) {
        const hash = payloadHash({ unreadable: item.localId });
        const failed = nextSyncState(old, hash, { ok: false, error: item.error }, ctx.now);
        if (shouldPush(old, hash, ctx.now)) {
          await this.writeRow(this.db, tenantId, id, p, e, { ...failed }, ctx.now, failed.lastError, failed.syncedAt ? new Date(failed.syncedAt) : null);
          ctx.summary.failed += 1;
          ctx.summary.lastError = failed.lastError;
        }
        continue;
      }

      const hash = item.hash;
      if (!shouldPush(old, hash, ctx.now)) continue;

      let contactExternalId: string | null = null;
      if (item.contactLocalId !== undefined) {
        const cs = contactState.get(item.contactLocalId);
        if (!cs || !cs.externalId) {
          ctx.summary.skipped += 1;
          continue;
        }
        contactExternalId = cs.externalId;
      }

      try {
        const vendorId = await item.send!(old?.externalId ?? null, { token: ctx.token, now: ctx.now, contactExternalId });
        const next = nextSyncState(old, hash, { ok: true, externalId: vendorId }, ctx.now);
        await this.writeRow(this.db, tenantId, id, p, e, { ...next }, ctx.now, null, new Date(next.syncedAt!));
        ctx.summary.pushed += 1;
      } catch (err) {
        const message = sanitizeError(err instanceof Error ? err.message : 'push failed');
        const next = nextSyncState(old, hash, { ok: false, error: message }, ctx.now);
        await this.writeRow(this.db, tenantId, id, p, e, { ...next }, ctx.now, message, next.syncedAt ? new Date(next.syncedAt) : null);
        ctx.summary.failed += 1;
        ctx.summary.lastError = message;
      }
    }

    // Move the cursor on. Past the end of the table, it wraps to the start, so every record is revisited.
    const nextAfter = fetched < SYNC_BATCH ? 0 : lastId;
    await this.writeRow(this.db, tenantId, syncIds.cursor(p, e), p, 'cursor', { after: nextAfter }, ctx.now);
  }

  /** Reads the next batch of local records, and turns each into a prepared item with its hash and send function. */
  private async prepare(
    tenantId: string,
    e: SyncEntity,
    after: number,
    ctx: { crm?: CrmConnector; collab?: CollabConnector; target: string },
  ): Promise<{ prepared: Prepared[]; lastId: number; fetched: number }> {
    const key = this.env.AES_SECRET_KEY;
    const prepared: Prepared[] = [];

    if (e === 'contact') {
      const rows = await this.db
        .select({ id: contacts.id, name: contacts.name, emailEnc: contacts.email, phoneEnc: contacts.phone, companyName: companies.name })
        .from(contacts)
        .leftJoin(companies, and(eq(companies.id, contacts.companyId), eq(companies.tenantId, tenantId)))
        .where(and(eq(contacts.tenantId, tenantId), gt(contacts.id, after)))
        .orderBy(asc(contacts.id))
        .limit(SYNC_BATCH);
      for (const r of rows) {
        try {
          const payload = {
            name: r.name,
            email: decryptField(r.emailEnc, key),
            phone: r.phoneEnc ? decryptField(r.phoneEnc, key) : null,
            companyName: r.companyName ?? null,
          };
          prepared.push({
            localId: r.id,
            hash: payloadHash(payload),
            send: (existing, sc) => ctx.crm!.upsertContact(payload, existing, sc.token),
          });
        } catch {
          prepared.push({ localId: r.id, hash: '', error: 'The contact could not be read for sync' });
        }
      }
      return { prepared, lastId: rows.at(-1)?.id ?? after, fetched: rows.length };
    }

    if (e === 'deal') {
      const rows = await this.db
        .select({
          id: opportunities.id,
          title: opportunities.title,
          stage: opportunities.stage,
          valueMinor: opportunities.valueMinor,
          currency: opportunities.currency,
          closedAt: opportunities.closedAt,
          contactId: opportunities.contactId,
        })
        .from(opportunities)
        .where(and(eq(opportunities.tenantId, tenantId), gt(opportunities.id, after)))
        .orderBy(asc(opportunities.id))
        .limit(SYNC_BATCH);
      for (const r of rows) {
        if (!isDealStage(r.stage)) {
          prepared.push({ localId: r.id, hash: '', error: `Unknown deal stage: ${r.stage}`, contactLocalId: r.contactId });
          continue;
        }
        const payload = {
          title: r.title,
          stage: r.stage,
          amountMinor: r.valueMinor,
          currency: r.currency,
          closedAt: r.closedAt ? r.closedAt.toISOString() : null,
          contactId: r.contactId,
        };
        prepared.push({
          localId: r.id,
          hash: payloadHash(payload),
          contactLocalId: r.contactId,
          send: (existing, sc) =>
            ctx.crm!.upsertDeal(
              { title: r.title, stage: r.stage as (typeof DEAL_STAGES)[number], amountMinor: r.valueMinor, currency: r.currency, closedAt: r.closedAt, contactExternalId: sc.contactExternalId },
              existing,
              sc.token,
              sc.now,
            ),
        });
      }
      return { prepared, lastId: rows.at(-1)?.id ?? after, fetched: rows.length };
    }

    if (e === 'task') {
      const rows = await this.db
        .select({
          id: projectTasks.id,
          title: projectTasks.title,
          status: projectTasks.status,
          priority: projectTasks.priority,
          dueDate: projectTasks.dueDate,
          projectName: projects.name,
          milestoneTitle: milestones.title,
        })
        .from(projectTasks)
        .innerJoin(projects, and(eq(projects.id, projectTasks.projectId), eq(projects.tenantId, tenantId)))
        .leftJoin(milestones, and(eq(milestones.id, projectTasks.milestoneId), eq(milestones.tenantId, tenantId)))
        .where(and(eq(projectTasks.tenantId, tenantId), gt(projectTasks.id, after), isNull(projects.archivedAt)))
        .orderBy(asc(projectTasks.id))
        .limit(SYNC_BATCH);
      for (const r of rows) {
        const item: CollabItem = {
          kind: 'task',
          localId: r.id,
          title: r.title,
          status: r.status,
          priority: r.priority,
          dueDate: r.dueDate ?? null,
          projectName: r.projectName,
          milestoneTitle: r.milestoneTitle ?? null,
        };
        prepared.push({
          localId: r.id,
          hash: payloadHash({ ...item }),
          send: (existing, sc) => ctx.collab!.upsertItem(item, existing, sc.token, ctx.target),
        });
      }
      return { prepared, lastId: rows.at(-1)?.id ?? after, fetched: rows.length };
    }

    // milestone
    const rows = await this.db
      .select({ id: milestones.id, title: milestones.title, status: milestones.status, dueDate: milestones.dueDate, projectName: projects.name })
      .from(milestones)
      .innerJoin(projects, and(eq(projects.id, milestones.projectId), eq(projects.tenantId, tenantId)))
      .where(and(eq(milestones.tenantId, tenantId), gt(milestones.id, after), isNull(projects.archivedAt)))
      .orderBy(asc(milestones.id))
      .limit(SYNC_BATCH);
    for (const r of rows) {
      const item: CollabItem = {
        kind: 'milestone',
        localId: r.id,
        title: r.title,
        status: r.status,
        dueDate: isoDay(r.dueDate),
        projectName: r.projectName,
      };
      prepared.push({
        localId: r.id,
        hash: payloadHash({ ...item }),
        send: (existing, sc) => ctx.collab!.upsertItem(item, existing, sc.token, ctx.target),
      });
    }
    return { prepared, lastId: rows.at(-1)?.id ?? after, fetched: rows.length };
  }
}
