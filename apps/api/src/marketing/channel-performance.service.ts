import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, lte } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { channelPerformance, leads, quotes } from '../db/schema';
import { channelReturns, firstChannelByContact, monthRangeEnd, revenueByChannel, sumByChannel, validateChannelSpend, ChannelSpend } from './marketing.rules';

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Spend per channel per month is entered by hand (there is no ad-platform feed). Revenue is not entered: it comes
 * from accepted quotes, attributed to the channel of the contact's first lead (blueprint section 15).
 */
@Injectable()
export class ChannelPerformanceService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  async upsert(tenantId: string, input: unknown, actor: string, ip: string | null) {
    const v = validateChannelSpend(input);
    if (!v.ok) throw new BadRequestException(v.error);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(channelPerformance)
        .values({ tenantId, channel: v.value.channel, period: v.value.period, spendMinor: v.value.spendMinor, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: [channelPerformance.tenantId, channelPerformance.channel, channelPerformance.period],
          set: { spendMinor: v.value.spendMinor, updatedAt: new Date() },
        })
        .returning();
      await this.audit.record(actor, `Channel ${v.value.channel} ${v.value.period}: spend ${v.value.spendMinor}`, ip, tx, undefined, tenantId);
      return row;
    });
  }

  /** ROI per channel for the months from `from` to `to`. Spend is summed from entries; revenue from accepted quotes decided in that range. */
  async roi(tenantId: string, from: string, to: string) {
    if (!MONTH.test(from) || !MONTH.test(to) || from > to) throw new BadRequestException('Give a from and to month as YYYY-MM, with from not after to');
    const start = new Date(`${from}-01T00:00:00Z`);
    const end = monthRangeEnd(to);

    const spendRows = await this.db
      .select({ channel: channelPerformance.channel, spendMinor: channelPerformance.spendMinor })
      .from(channelPerformance)
      .where(and(eq(channelPerformance.tenantId, tenantId), gte(channelPerformance.period, from), lte(channelPerformance.period, to)));

    const accepted = await this.db
      .select({ contactId: quotes.contactId, totalMinor: quotes.totalMinor })
      .from(quotes)
      .where(and(eq(quotes.tenantId, tenantId), eq(quotes.status, 'accepted'), gte(quotes.decidedAt, start), lte(quotes.decidedAt, end)));

    const contactIds = [...new Set(accepted.map((q) => q.contactId))];
    const leadRows = contactIds.length === 0
      ? []
      : await this.db
          .select({ contactId: leads.contactId, utmSource: leads.utmSource, createdAt: leads.createdAt })
          .from(leads)
          .where(and(eq(leads.tenantId, tenantId), inArray(leads.contactId, contactIds)));
    const channelOf = firstChannelByContact(leadRows);

    const revenue = revenueByChannel(accepted.map((q) => ({ channel: channelOf.get(q.contactId) ?? null, totalMinor: q.totalMinor })));
    const spend = sumByChannel(spendRows.map((r) => ({ channel: r.channel, spendMinor: r.spendMinor, revenueMinor: 0 })));

    const merged = new Map<string, ChannelSpend>();
    for (const s of spend) merged.set(s.channel, { ...s });
    for (const r of revenue) {
      const cur = merged.get(r.channel) ?? { channel: r.channel, spendMinor: 0, revenueMinor: 0 };
      cur.revenueMinor += r.revenueMinor;
      merged.set(r.channel, cur);
    }
    return channelReturns([...merged.values()]);
  }
}
