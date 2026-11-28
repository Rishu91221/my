import { parseRedisUrl } from '../infra/cache/cache.rules';
import { RedisClient } from '../infra/redis/redis.client';
import { BudgetWatch, MemorySampleStore, SAMPLE_CAP, type SampleStore } from './budget-watch';
import type { RouteClass } from './latency-budget.rules';

/**
 * Shared through Redis: every instance pushes into the same lists, counts the same requests and claims the
 * same alert. A Redis error for one operation falls back to memory for that operation, so the watch keeps
 * running and never blocks a request.
 */
export class RedisSampleStore implements SampleStore {
  private readonly memory = new MemorySampleStore();

  constructor(private readonly redis: RedisClient) {}

  private key(cls: RouteClass): string {
    return `budget:samples:${cls}`;
  }

  async push(cls: RouteClass, ms: number): Promise<void> {
    try {
      await this.redis.send(['LPUSH', this.key(cls), ms]);
      await this.redis.send(['LTRIM', this.key(cls), 0, SAMPLE_CAP - 1]);
    } catch {
      await this.memory.push(cls, ms);
    }
  }

  async read(cls: RouteClass): Promise<number[]> {
    try {
      const value = await this.redis.send(['LRANGE', this.key(cls), 0, -1]);
      return Array.isArray(value) ? value.map((v) => Number(v)).filter((n) => Number.isFinite(n)) : [];
    } catch {
      return this.memory.read(cls);
    }
  }

  async tick(): Promise<number> {
    try {
      const value = await this.redis.send(['INCR', 'budget:ticks']);
      return Number(value);
    } catch {
      return this.memory.tick();
    }
  }

  async claimAlert(cls: RouteClass, cooldownMs: number, now: number): Promise<boolean> {
    try {
      const value = await this.redis.send(['SET', `budget:alert:${cls}`, String(now), 'PX', cooldownMs, 'NX']);
      return value === 'OK';
    } catch {
      return this.memory.claimAlert(cls, cooldownMs, now);
    }
  }
}

export function createBudgetWatch(): BudgetWatch {
  const url = process.env.REDIS_URL;
  if (!url) return new BudgetWatch(new MemorySampleStore());
  return new BudgetWatch(new RedisSampleStore(new RedisClient(parseRedisUrl(url))));
}

/** One watcher per process, shared by the interceptor. Shared across instances when REDIS_URL is set. */
export const budgetWatch = createBudgetWatch();
