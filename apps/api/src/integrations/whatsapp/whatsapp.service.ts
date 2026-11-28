import { BadGatewayException, BadRequestException, ForbiddenException, Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { and, eq, isNotNull } from 'drizzle-orm';
import { decryptField } from '../../common/crypto';
import { ConfigToken } from '../../config.token';
import type { Env } from '../../config';
import { DB, Db } from '../../db/db.module';
import { activities, consents, contacts, integrationEvents } from '../../db/schema';
import { canMarket, ConsentRecord } from '../../marketing/marketing.rules';
import { buildTemplateBody, InboundMessage, normalisePhone, parseInbound, phoneDigits, verifyChallenge, verifyMetaSignature, WA_GRAPH } from './whatsapp.rules';

type Purpose = 'marketing' | 'transactional';
/** Scanning stops here, so one inbound message cannot make a request walk the whole contact list. */
const CONTACT_SCAN_LIMIT = 10_000;

@Injectable()
export class WhatsAppService {
  constructor(@Inject(DB) private readonly db: Db, @Inject(ConfigToken) private readonly env: Env) {}

  private config() {
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    const token = process.env.WHATSAPP_ACCESS_TOKEN;
    if (!phoneId || !token) throw new ServiceUnavailableException('WhatsApp is not configured');
    return { phoneId, token };
  }

  /**
   * Sends an approved template to a contact. Marketing messages need recorded WhatsApp marketing consent,
   * checked here at send time. Transactional messages (order or project updates) do not.
   */
  async sendTemplate(contactId: number, template: string, language: string, params: string[], purpose: Purpose): Promise<string> {
    const cfg = this.config();
    const [contact] = await this.db.select().from(contacts).where(eq(contacts.id, contactId)).limit(1);
    if (!contact) throw new BadRequestException('Contact not found');
    if (!contact.phone) throw new BadRequestException('Contact has no phone number');
    const phone = normalisePhone(decryptField(contact.phone, this.env.AES_SECRET_KEY));
    if (!phone.ok) throw new BadRequestException(phone.error);

    if (purpose === 'marketing') {
      const rows = await this.db
        .select()
        .from(consents)
        .where(and(eq(consents.contactId, contactId), eq(consents.channel, 'whatsapp')));
      const check = canMarket(
        rows.map((r) => ({
          channel: 'whatsapp' as const,
          purpose: r.purpose as ConsentRecord['purpose'],
          status: r.status === 'granted' ? ('granted' as const) : ('withdrawn' as const),
          recordedAt: r.recordedAt,
        })),
        'whatsapp',
      );
      if (!check.ok) throw new ForbiddenException(check.reason ?? 'No WhatsApp consent');
    }

    const body = buildTemplateBody(phone.value, template, language, params);
    if (!body.ok) throw new BadRequestException(body.error);
    let res: Response;
    try {
      res = await fetch(`${WA_GRAPH}/${encodeURIComponent(cfg.phoneId)}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body.value),
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new BadGatewayException('Could not reach WhatsApp');
    }
    if (!res.ok) throw new BadGatewayException(`WhatsApp returned HTTP ${res.status}`);
    const json = (await res.json()) as { messages?: Array<{ id?: unknown }> };
    const id = json.messages?.[0]?.id;
    if (typeof id !== 'string') throw new BadGatewayException('WhatsApp did not return a message id');
    return id;
  }

  verifyHandshake(query: Record<string, unknown>): string {
    const token = process.env.WHATSAPP_VERIFY_TOKEN;
    if (!token) throw new ServiceUnavailableException('WhatsApp webhook is not configured');
    const challenge = verifyChallenge(query, token);
    if (!challenge.ok) throw new ForbiddenException(challenge.error);
    return challenge.value;
  }

  /** Checks the signature, stores each message once, then records it on the matching contact. */
  async receive(raw: Buffer, signature: string | undefined, json: unknown): Promise<{ stored: number; attached: number }> {
    const secret = process.env.WHATSAPP_APP_SECRET;
    if (!secret) throw new ServiceUnavailableException('WhatsApp webhook is not configured');
    if (!verifyMetaSignature(raw, signature, secret)) throw new ForbiddenException('Signature does not match');
    const parsed = parseInbound(json);
    if (!parsed.ok) throw new BadRequestException(parsed.error);
    let stored = 0;
    let attached = 0;
    for (const m of parsed.value) {
      const key = `whatsapp:${m.messageId}`;
      const rows = await this.db
        .insert(integrationEvents)
        .values({ id: key, provider: 'whatsapp', type: 'message.inbound', payload: m })
        .onConflictDoNothing()
        .returning({ id: integrationEvents.id });
      if (rows.length === 0) continue;
      stored += 1;
      const contactId = await this.findContactByPhone(m.from);
      if (contactId === null) {
        await this.markProcessed(key, 'No contact has this phone number');
        continue;
      }
      await this.db.insert(activities).values({
        contactId,
        kind: 'note',
        body: `WhatsApp message${m.timestamp ? ` (${new Date(Number(m.timestamp) * 1000).toISOString()})` : ''}: ${m.text ?? '[non-text message]'}`,
        actor: 'whatsapp',
      });
      await this.markProcessed(key, null);
      attached += 1;
    }
    return { stored, attached };
  }

  /**
   * Finds the contact whose stored number matches the sender. Phone numbers are encrypted, so each candidate
   * is decrypted in memory. Unreadable values are skipped rather than failing the whole message.
   */
  async findContactByPhone(from: string): Promise<number | null> {
    const wanted = phoneDigits(from);
    if (wanted.length < 8) return null;
    const rows = await this.db
      .select({ id: contacts.id, phone: contacts.phone })
      .from(contacts)
      .where(isNotNull(contacts.phone))
      .limit(CONTACT_SCAN_LIMIT);
    for (const r of rows) {
      if (!r.phone) continue;
      try {
        if (phoneDigits(decryptField(r.phone, this.env.AES_SECRET_KEY)) === wanted) return r.id;
      } catch {
        // skip a value that cannot be read
      }
    }
    return null;
  }

  private async markProcessed(key: string, error: string | null) {
    await this.db.update(integrationEvents).set({ processedAt: new Date(), processError: error }).where(eq(integrationEvents.id, key));
  }
}

export type { InboundMessage };
