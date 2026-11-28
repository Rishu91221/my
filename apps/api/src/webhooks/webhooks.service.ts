import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, lte } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { decryptField, encryptField } from '../common/crypto';
import { ConfigToken } from '../config.token';
import type { Env } from '../config';
import { DB, Db } from '../db/db.module';
import { webhookDeliveries, webhookEndpoints } from '../db/schema';
import {
  deliveryOutcome, endpointSubscribes, isSuccessStatus, newSecret, signBody, validateEndpointUrl, WebhookEvent,
} from './webhook.rules';

const BATCH = 20;
const TIMEOUT_MS = 8_000;
const MAX_PAYLOAD_BYTES = 64 * 1024;

@Injectable()
export class WebhooksService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ConfigToken) private readonly env: Env,
    private readonly audit: AuditService,
  ) {}

  /** Creates an endpoint. The signing secret is returned once here and never again. */
  async create(actor: string, ip: string, input: { url: string; events: WebhookEvent[]; description?: string }) {
    const checked = validateEndpointUrl(input.url);
    if (!checked.ok) throw new BadRequestException(checked.error);
    const secret = newSecret();
    const [row] = await this.db.transaction(async (tx) => {
      const inserted = await tx
        .insert(webhookEndpoints)
        .values({
          url: checked.value,
          description: input.description ?? null,
          events: [...new Set(input.events)],
          secretEnc: encryptField(secret, this.env.AES_SECRET_KEY),
          enabled: true,
          createdBy: actor,
        })
        .returning();
      await this.audit.record(actor, `Created webhook endpoint ${inserted[0].id}`, ip, tx);
      return inserted;
    });
    return { id: row.id, url: row.url, description: row.description, events: row.events, enabled: row.enabled, secret };
  }

  async list() {
    const rows = await this.db.select().from(webhookEndpoints).orderBy(desc(webhookEndpoints.id)).limit(100);
    return rows.map((r) => ({
      id: r.id,
      url: r.url,
      description: r.description,
      events: r.events,
      enabled: r.enabled,
      createdBy: r.createdBy,
      createdAt: r.createdAt,
    }));
  }

  async setEnabled(actor: string, ip: string, id: number, enabled: boolean) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(webhookEndpoints)
        .set({ enabled })
        .where(eq(webhookEndpoints.id, id))
        .returning({ id: webhookEndpoints.id, enabled: webhookEndpoints.enabled });
      if (!row) throw new NotFoundException('Webhook endpoint not found');
      await this.audit.record(actor, `${enabled ? 'Enabled' : 'Disabled'} webhook endpoint ${id}`, ip, tx);
      return row;
    });
  }

  /**
   * Queues one delivery per enabled endpoint that subscribes to the event. The event id is built from
   * the event name and a caller key, so enqueuing the same event twice queues nothing new.
   */
  async enqueue(event: WebhookEvent, key: string, data: Record<string, unknown>, now = new Date()): Promise<number> {
    const payload = { event, createdAt: now.toISOString(), data };
    if (Buffer.byteLength(JSON.stringify(payload), 'utf8') > MAX_PAYLOAD_BYTES) {
      throw new BadRequestException('Webhook payload is too large');
    }
    const endpoints = await this.db.select().from(webhookEndpoints).where(eq(webhookEndpoints.enabled, true));
    const targets = endpoints.filter((e) => endpointSubscribes(e.events as string[], event));
    if (targets.length === 0) return 0;
    const eventId = `${event}:${key}`;
    await this.db
      .insert(webhookDeliveries)
      .values(targets.map((e) => ({ endpointId: e.id, eventId, event, payload, status: 'queued', nextAttemptAt: now })))
      .onConflictDoNothing();
    return targets.length;
  }

  /** Sends queued deliveries that are due. Rows are claimed with skip-locked, so instances never send one twice. */
  async deliverDue(now = new Date()): Promise<{ delivered: number; retrying: number; failed: number; suppressed: number }> {
    const claimed = await this.db.transaction(async (tx) => {
      const due = await tx
        .select()
        .from(webhookDeliveries)
        .where(and(eq(webhookDeliveries.status, 'queued'), lte(webhookDeliveries.nextAttemptAt, now)))
        .orderBy(asc(webhookDeliveries.id))
        .limit(BATCH)
        .for('update', { skipLocked: true });
      for (const r of due) {
        await tx.update(webhookDeliveries).set({ status: 'sending' }).where(eq(webhookDeliveries.id, r.id));
      }
      return due;
    });

    const tally = { delivered: 0, retrying: 0, failed: 0, suppressed: 0 };
    for (const row of claimed) {
      const [endpoint] = await this.db.select().from(webhookEndpoints).where(eq(webhookEndpoints.id, row.endpointId)).limit(1);
      if (!endpoint || !endpoint.enabled) {
        await this.db
          .update(webhookDeliveries)
          .set({ status: 'suppressed', lastError: 'Endpoint is disabled or removed' })
          .where(eq(webhookDeliveries.id, row.id));
        tally.suppressed += 1;
        continue;
      }

      const body = JSON.stringify({ id: row.eventId, ...(row.payload as Record<string, unknown>) });
      const timestamp = Math.floor(now.getTime() / 1000);
      const secret = decryptField(endpoint.secretEnc, this.env.AES_SECRET_KEY);
      const result = await this.post(endpoint.url, body, row.event, row.eventId, signBody(secret, timestamp, body));
      const attempts = row.attempts + 1;
      const outcome = deliveryOutcome(attempts, result.ok);

      if (outcome.status === 'delivered') {
        await this.db
          .update(webhookDeliveries)
          .set({ status: 'delivered', attempts, lastStatusCode: result.statusCode, lastError: null, deliveredAt: new Date() })
          .where(eq(webhookDeliveries.id, row.id));
        tally.delivered += 1;
      } else if (outcome.status === 'failed') {
        await this.db
          .update(webhookDeliveries)
          .set({ status: 'failed', attempts, lastStatusCode: result.statusCode, lastError: result.error })
          .where(eq(webhookDeliveries.id, row.id));
        tally.failed += 1;
      } else {
        await this.db
          .update(webhookDeliveries)
          .set({
            status: 'queued',
            attempts,
            lastStatusCode: result.statusCode,
            lastError: result.error,
            nextAttemptAt: new Date(now.getTime() + outcome.delayMs),
          })
          .where(eq(webhookDeliveries.id, row.id));
        tally.retrying += 1;
      }
    }
    return tally;
  }

  async recentDeliveries(limit: number) {
    const safe = Math.min(Math.max(Math.trunc(limit) || 50, 1), 200);
    return this.db
      .select({
        id: webhookDeliveries.id,
        endpointId: webhookDeliveries.endpointId,
        eventId: webhookDeliveries.eventId,
        event: webhookDeliveries.event,
        status: webhookDeliveries.status,
        attempts: webhookDeliveries.attempts,
        lastStatusCode: webhookDeliveries.lastStatusCode,
        lastError: webhookDeliveries.lastError,
        createdAt: webhookDeliveries.createdAt,
        deliveredAt: webhookDeliveries.deliveredAt,
      })
      .from(webhookDeliveries)
      .orderBy(desc(webhookDeliveries.id))
      .limit(safe);
  }

  /**
   * One HTTP POST. Redirects are not followed and the request has a hard timeout.
   * The body sent is exactly the string that was signed.
   */
  private async post(url: string, body: string, event: string, deliveryId: string, signature: string) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'NovaHorizon-Webhooks/1.0',
          'X-Nova-Event': event,
          'X-Nova-Delivery': deliveryId,
          'X-Nova-Signature': signature,
        },
        body,
      });
      const ok = isSuccessStatus(res.status);
      return { ok, statusCode: res.status, error: ok ? null : `HTTP ${res.status}` };
    } catch (e) {
      return { ok: false, statusCode: null, error: e instanceof Error ? e.message.slice(0, 300) : 'Request failed' };
    }
  }
}
