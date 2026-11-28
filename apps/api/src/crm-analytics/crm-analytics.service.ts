import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { companies, contacts, leads, opportunities, quotes } from '../db/schema';
import { ConfigToken } from '../config.token';
import { Env } from '../config';
import { referralReport } from '../marketing/referral.rules';
import { forecast, lostAnalysis, OpportunityRow, proposalStatus, segments, toMinor } from './crm-analytics.rules';
import { utmBreakdown } from './utm-report.rules';

@Injectable()
export class CrmAnalyticsService {
  constructor(@Inject(DB) private readonly db: Db, @Inject(ConfigToken) private readonly env: Env) {}

  /** Every opportunity with its company's industry, scoped to the tenant. Read-only. */
  private async rows(tenantId: string): Promise<OpportunityRow[]> {
    const data = await this.db
      .select({
        stage: opportunities.stage,
        valueMinor: opportunities.valueMinor,
        currency: opportunities.currency,
        owner: opportunities.owner,
        lostReason: opportunities.lostReason,
        industry: companies.industry,
      })
      .from(opportunities)
      .leftJoin(
        companies,
        and(eq(companies.id, opportunities.companyId), eq(companies.tenantId, opportunities.tenantId)),
      )
      .where(eq(opportunities.tenantId, tenantId));
    return data.map((r) => ({ ...r, valueMinor: toMinor(r.valueMinor) }));
  }

  async forecast(tenantId: string) {
    return forecast(await this.rows(tenantId));
  }

  async lost(tenantId: string) {
    return lostAnalysis(await this.rows(tenantId));
  }

  /** Leads grouped by the UTM source and campaign they arrived with (blueprint section 6, CRM reporting). Tenant-scoped. */
  async utm(tenantId: string) {
    const rows = await this.db
      .select({ source: leads.utmSource, campaign: leads.utmCampaign, status: leads.status, score: leads.score })
      .from(leads)
      .where(eq(leads.tenantId, tenantId));
    return utmBreakdown(rows);
  }

  /** Every contact with their referral code and the number of leads that arrived with it. Tenant-scoped. */
  async referrals(tenantId: string) {
    const people = await this.db
      .select({ id: contacts.id, name: contacts.name })
      .from(contacts)
      .where(eq(contacts.tenantId, tenantId))
      .limit(500);
    const codes = await this.db.select({ code: leads.referralCode }).from(leads).where(eq(leads.tenantId, tenantId));
    return referralReport(people, this.env.AES_SECRET_KEY, codes.map((c) => c.code));
  }

  async segments(tenantId: string) {
    return segments(await this.rows(tenantId));
  }

  async proposals(tenantId: string) {
    const open = await this.db
      .select({ id: opportunities.id })
      .from(opportunities)
      .where(and(eq(opportunities.tenantId, tenantId), inArray(opportunities.stage, ['new', 'qualified', 'proposal', 'negotiation'])));
    const openIds = new Set(open.map((o) => o.id));
    const all = await this.db
      .select({ opportunityId: quotes.opportunityId, status: quotes.status })
      .from(quotes)
      .where(eq(quotes.tenantId, tenantId));
    return proposalStatus(all, openIds);
  }

  /** The figures the CRM report screen needs, loaded in one pass over the opportunities. */
  async report(tenantId: string) {
    const rows = await this.rows(tenantId);
    return {
      forecast: forecast(rows),
      lost: lostAnalysis(rows),
      segments: segments(rows),
    };
  }
}
