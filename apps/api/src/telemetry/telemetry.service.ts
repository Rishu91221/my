import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { webVitals } from '../db/schema';
import { LatencyStore } from './latency.store';
import { budgetStatus, rate, Rating, Vital, VitalInput, VITALS } from './telemetry.rules';

const DAY_MS = 86_400_000;
/** Raw vitals are kept for this long, then pruned. Aggregates are not kept. */
export const VITALS_RETENTION_DAYS = 90;

@Injectable()
export class TelemetryService {
  constructor(@Inject(DB) private readonly db: Db, private readonly latency: LatencyStore) {}

  async recordVital(v: VitalInput): Promise<void> {
    await this.db.insert(webVitals).values({ metric: v.metric, value: v.value, rating: rate(v.metric, v.value), path: v.path });
  }

  /** p75 per metric over the window, which is the figure Google and the blueprint both use. */
  async summary(windowDays: number, now: Date = new Date()) {
    const since = new Date(now.getTime() - windowDays * DAY_MS);
    const result = await this.db.execute<{ metric: string; samples: number; p75: number | null; good: number }>(sql`
      select metric,
             count(*)::int as samples,
             percentile_cont(0.75) within group (order by value) as p75,
             count(*) filter (where rating = 'good')::int as good
      from web_vitals
      where created_at >= ${since}
      group by metric`);
    const byMetric = new Map(result.rows.map((r) => [r.metric, r] as const));

    const vitals = VITALS.map((metric: Vital) => {
      const row = byMetric.get(metric);
      const p75 = row?.p75 === null || row?.p75 === undefined ? null : Math.round(row.p75 * 10_000) / 10_000;
      return {
        metric,
        samples: row?.samples ?? 0,
        p75,
        goodShare: row && row.samples > 0 ? Math.round((row.good / row.samples) * 1000) / 10 : null,
        rating: p75 === null ? null : (rate(metric, p75) as Rating),
        budget: budgetStatus(metric, p75),
      };
    });

    return {
      windowDays,
      from: since.toISOString(),
      to: now.toISOString(),
      vitals,
      api: this.latency.summary(),
      notes: [
        'Web vitals are field data from real visitors, so the figures depend on traffic.',
        'API timings are kept in each running process and reset when it restarts.',
      ],
    };
  }

  /** Deletes raw vitals older than the retention window. Returns the number of rows removed. */
  async pruneVitals(now: Date = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - VITALS_RETENTION_DAYS * DAY_MS);
    const deleted = await this.db.execute<{ id: number }>(sql`delete from web_vitals where created_at < ${cutoff} returning id`);
    return deleted.rows.length;
  }
}
