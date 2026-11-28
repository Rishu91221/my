import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { RateLimitService } from '../common/rate-limit.service';
import { emailHash, encryptField } from '../common/crypto';
import { verifyTurnstile } from '../leads/turnstile';
import { newsletterSchema, NEWSLETTER_MAX_PER_WINDOW, NEWSLETTER_WINDOW_MS } from './newsletter.schema';
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { Condition } from '../common/conditions';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { DB, Db } from '../db/db.module';
import { campaigns, consents, contacts, leads, pageVisits } from '../db/schema';
import { canMarket, Channel, ConsentRecord, inSegment, trackingUrl, verifyUnsubscribeToken } from './marketing.rules';
import { landingPageResults } from './landing-pages.rules';
import { visitRecord } from './visits.rules';

@Injectable()
export class MarketingService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
    @Inject(ConfigToken) private readonly env: Env,
    private readonly rateLimit: RateLimitService,
  ) {}

  async createCampaign(
    input: { name: string; channel: Channel; audience: Condition[]; utm: { source: string; medium: string; campaign: string } },
    actor: string,
    ip: string | null,
  ) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(campaigns)
        .values({
          name: input.name,
          channel: input.channel,
          audience: input.audience,
          utmSource: input.utm.source,
          utmMedium: input.utm.medium,
          utmCampaign: input.utm.campaign,
          createdBy: actor,
        })
        .returning();
      await this.audit.record(actor, `campaign.create:${row.id}`, ip, tx);
      return row;
    });
  }

  listCampaigns() {
    return this.db.select().from(campaigns).orderBy(desc(campaigns.id));
  }

  /** Visits, enquiries and conversions per landing page and campaign (blueprint section 15). Read-only. */
  async landingPageResults(tenantId: string) {
    const [visitRows, leadRows, campaignRows] = await Promise.all([
      this.db
        .select({ path: pageVisits.path, utmCampaign: pageVisits.utmCampaign, visits: sql<number>`count(*)::int` })
        .from(pageVisits)
        .where(eq(pageVisits.tenantId, tenantId))
        .groupBy(pageVisits.path, pageVisits.utmCampaign),
      this.db
        .select({ source: leads.source, utmCampaign: leads.utmCampaign, status: leads.status })
        .from(leads)
        .where(and(eq(leads.tenantId, tenantId), isNotNull(leads.utmCampaign))),
      this.db
        .select({ utmCampaign: campaigns.utmCampaign, name: campaigns.name, landingPath: campaigns.landingPath })
        .from(campaigns)
        .where(eq(campaigns.tenantId, tenantId)),
    ]);
    return landingPageResults(leadRows, visitRows, campaignRows);
  }

  /** Stores one visit. The path has already been validated by the controller. Only the UTM source and campaign are kept. */
  async recordVisit(tenantId: string, path: string, utmSource: unknown, utmCampaign: unknown): Promise<void> {
    await this.db.insert(pageVisits).values({ tenantId, ...visitRecord(path, utmSource, utmCampaign) });
  }

  /** Attaches a campaign to a landing path, or detaches it with null. Written with its audit event. */
  async attachLandingPath(tenantId: string, actor: string, ip: string, id: number, landingPath: string | null) {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(campaigns)
        .set({ landingPath })
        .where(and(eq(campaigns.id, id), eq(campaigns.tenantId, tenantId)))
        .returning({ id: campaigns.id, landingPath: campaigns.landingPath });
      if (!row) throw new NotFoundException('Campaign not found');
      await this.audit.record(actor, `campaign.landing_path:${id}:${landingPath ?? 'none'}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /** Append-only. Withdrawal is a new row, so the consent history is kept. */
  async recordConsent(
    contactId: number,
    channel: Channel,
    purpose: 'marketing' | 'transactional',
    status: 'granted' | 'withdrawn',
    source: string,
    actor: string,
    ip: string | null,
  ) {
    return this.db.transaction(async (tx) => {
      const [contact] = await tx.select({ id: contacts.id }).from(contacts).where(eq(contacts.id, contactId)).limit(1);
      if (!contact) throw new NotFoundException('Contact not found');
      const [row] = await tx.insert(consents).values({ contactId, channel, purpose, status, source }).returning();
      await this.audit.record(actor, `consent.${status}:${contactId}:${channel}:${purpose}`, ip, tx);
      return row;
    });
  }

  /**
   * Public newsletter signup. Creates the contact if the address is new, then records one
   * marketing consent for email. The response is the same whether or not the address was already
   * subscribed, so the form cannot be used to find out who is on the list.
   */
  async subscribe(body: unknown, ip: string): Promise<{ success: true }> {
    const parsed = newsletterSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid input');
    const input = parsed.data;

    if (!(await this.rateLimit.hit(`newsletter:${ip}`, NEWSLETTER_MAX_PER_WINDOW, NEWSLETTER_WINDOW_MS))) {
      throw new HttpException('Too many requests. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!(await verifyTurnstile(input.turnstileToken, this.env.TURNSTILE_SECRET_KEY, ip))) {
      throw new ForbiddenException('Security check failed');
    }

    const hash = emailHash(input.email);
    const key = this.env.AES_SECRET_KEY;
    const contactId = await this.db.transaction(async (tx) => {
      const [existing] = await tx.select({ id: contacts.id }).from(contacts).where(eq(contacts.emailHash, hash)).limit(1);
      if (existing) return existing.id;
      const [created] = await tx
        .insert(contacts)
        .values({ name: input.name ?? 'Subscriber', email: encryptField(input.email, key), emailHash: hash })
        .returning({ id: contacts.id });
      return created.id;
    });

    const history = await this.db
      .select({ channel: consents.channel, purpose: consents.purpose, status: consents.status, recordedAt: consents.recordedAt })
      .from(consents)
      .where(eq(consents.contactId, contactId));
    const alreadyOn = canMarket(
      history.map((h) => ({ channel: h.channel as Channel, purpose: h.purpose as 'marketing' | 'transactional', status: h.status as 'granted' | 'withdrawn', recordedAt: h.recordedAt })),
      'email',
    ).ok;
    if (!alreadyOn) {
      await this.recordConsent(contactId, 'email', 'marketing', 'granted', 'form:newsletter', 'public:newsletter', ip);
    }
    return { success: true };
  }

  /** Public one-click unsubscribe. The signed token proves the link came from us for this contact and channel. */
  async unsubscribe(contactId: number, channel: Channel, token: string, ip: string | null) {
    if (!verifyUnsubscribeToken(this.env.AES_SECRET_KEY, contactId, channel, token)) {
      throw new BadRequestException('This unsubscribe link is not valid');
    }
    await this.recordConsent(contactId, channel, 'marketing', 'withdrawn', 'link', 'public:unsubscribe', ip);
  }

  /** Contacts a campaign may reach now: marketing consent granted and inside the audience. Ids and counts only. */
  async recipients(campaignId: number): Promise<{ eligible: number[]; excluded: { noConsent: number; outsideAudience: number } }> {
    const [campaign] = await this.db.select().from(campaigns).where(eq(campaigns.id, campaignId)).limit(1);
    if (!campaign) throw new NotFoundException('Campaign not found');
    if (campaign.status === 'paused') throw new BadRequestException('Campaign is paused');

    const people = await this.db.select().from(contacts);
    const rows = await this.db
      .select()
      .from(consents)
      .where(and(eq(consents.channel, campaign.channel), eq(consents.purpose, 'marketing')));
    const byContact = new Map<number, ConsentRecord[]>();
    for (const c of rows) {
      const list = byContact.get(c.contactId) ?? [];
      list.push({ channel: c.channel as Channel, purpose: 'marketing', status: c.status as 'granted' | 'withdrawn', recordedAt: c.recordedAt });
      byContact.set(c.contactId, list);
    }

    const eligible: number[] = [];
    let noConsent = 0;
    let outsideAudience = 0;
    for (const p of people) {
      if (!canMarket(byContact.get(p.id) ?? [], campaign.channel as Channel).ok) {
        noConsent += 1;
      } else if (!inSegment(p, campaign.audience as Condition[])) {
        outsideAudience += 1;
      } else {
        eligible.push(p.id);
      }
    }
    return { eligible, excluded: { noConsent, outsideAudience } };
  }

  linkFor(base: string, campaign: { utmSource: string; utmMedium: string; utmCampaign: string }): string {
    return trackingUrl(base, { source: campaign.utmSource, medium: campaign.utmMedium, campaign: campaign.utmCampaign });
  }
}
