import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { analyticsReports, leads, supportTickets } from '../db/schema';
import { bucketFormat, Group, Metric, percentChange, previousPeriod, validateReport } from './reports.rules';

@Injectable()
export class ReportsService {
  constructor(@Inject(DB) private readonly db: Db, private readonly audit: AuditService) {}

  async create(input: unknown, actor: string, ip: string | null) {
    const v = validateReport(input);
    if (!v.ok) throw new BadRequestException(v.error);
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(analyticsReports)
        .values({ name: v.value.name, definition: v.value, createdBy: actor })
        .returning();
      await this.audit.record(actor, `report.create:${row.id}`, ip, tx);
      return row;
    });
  }

  list() {
    return this.db.select().from(analyticsReports).orderBy(desc(analyticsReports.id)).limit(200);
  }

  /** Counts per bucket for the saved range, plus the previous equal-length period when compare is on. */
  async run(id: number) {
    const [row] = await this.db.select().from(analyticsReports).where(eq(analyticsReports.id, id)).limit(1);
    if (!row) throw new NotFoundException('Report not found');
    const v = validateReport(row.definition);
    if (!v.ok) throw new ConflictException('This saved report no longer passes validation');
    const def = v.value;

    const buckets = await this.series(def.metric, def.group, def.from, def.to);
    const total = buckets.reduce((s, b) => s + b.count, 0);
    let comparison: { from: string; to: string; total: number; changePercent: number | null } | null = null;
    if (def.compare) {
      const prev = previousPeriod(def.from, def.to);
      const prevBuckets = await this.series(def.metric, def.group, prev.from, prev.to);
      const prevTotal = prevBuckets.reduce((s, b) => s + b.count, 0);
      comparison = { from: prev.from, to: prev.to, total: prevTotal, changePercent: percentChange(total, prevTotal) };
    }
    return { id, name: def.name, metric: def.metric, group: def.group, from: def.from, to: def.to, buckets, total, comparison };
  }

  /** Grouping and the metric column come from validated, whitelisted values only. Dates are bound parameters. */
  private async series(metric: Metric, group: Group, from: string, to: string): Promise<{ bucket: string; count: number }[]> {
    const table = metric === 'leads_created' ? leads : supportTickets;
    const col =
      metric === 'leads_created' ? leads.createdAt : metric === 'tickets_opened' ? supportTickets.createdAt : supportTickets.resolvedAt;
    const trunc = sql.raw(`'${group}'`);
    const fmt = sql.raw(`'${bucketFormat(group)}'`);
    const rows = await this.db
      .select({ bucket: sql<string>`to_char(date_trunc(${trunc}, ${col}), ${fmt})`, count: sql<number>`count(*)::int` })
      .from(table)
      .where(and(gte(col, new Date(`${from}T00:00:00Z`)), lte(col, new Date(`${to}T23:59:59.999Z`))))
      .groupBy(sql`1`)
      .orderBy(sql`1`);
    return rows.map((r) => ({ bucket: r.bucket, count: Number(r.count) }));
  }
}
