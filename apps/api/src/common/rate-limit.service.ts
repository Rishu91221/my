import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { rateLimits } from '../db/schema';

/**
 * Fixed-window counter stored in Postgres, so limits hold across every instance.
 * Returns false once `max` hits are recorded within `windowMs`.
 */
@Injectable()
export class RateLimitService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async hit(key: string, max: number, windowMs: number): Promise<boolean> {
    const now = Date.now();
    const [row] = await this.db
      .insert(rateLimits)
      .values({ key, attempts: 1, windowStart: now })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: {
          attempts: sql`CASE WHEN ${now} - ${rateLimits.windowStart} > ${windowMs} THEN 1 ELSE ${rateLimits.attempts} + 1 END`,
          windowStart: sql`CASE WHEN ${now} - ${rateLimits.windowStart} > ${windowMs} THEN ${now} ELSE ${rateLimits.windowStart} END`,
        },
      })
      .returning({ attempts: rateLimits.attempts });
    return row.attempts <= max;
  }

  async reset(key: string): Promise<void> {
    await this.db.delete(rateLimits).where(eq(rateLimits.key, key));
  }
}
