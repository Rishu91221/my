import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { RedisClient } from '../redis/redis.client';
import { clampTtl, parseRedisUrl } from './cache.rules';

/**
 * Read-through cache for public reads. With REDIS_URL set, values live in Redis and are shared by every
 * instance. Without it, values live in memory for this process only. A Redis failure is treated as a miss,
 * so the page still renders from the database.
 */
@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly redis: RedisClient | null;
  private readonly memory = new Map<string, { value: string; expiresAt: number }>();

  constructor() {
    const url = process.env.REDIS_URL;
    this.redis = url ? new RedisClient(parseRedisUrl(url)) : null;
  }

  async get(key: string): Promise<string | null> {
    if (this.redis) {
      try {
        const v = await this.redis.send(['GET', key]);
        return typeof v === 'string' ? v : null;
      } catch {
        return null;
      }
    }
    const hit = this.memory.get(key);
    if (!hit) return null;
    if (hit.expiresAt <= Date.now()) {
      this.memory.delete(key);
      return null;
    }
    return hit.value;
  }

  async set(key: string, value: string, ttlSec?: number): Promise<void> {
    const ttl = clampTtl(ttlSec);
    if (this.redis) {
      try {
        await this.redis.send(['SET', key, value, 'EX', ttl]);
      } catch {
        // A failed write only means the next read goes to the database.
      }
      return;
    }
    if (this.memory.size > 5_000) this.memory.clear();
    this.memory.set(key, { value, expiresAt: Date.now() + ttl * 1000 });
  }

  onModuleDestroy(): void {
    this.redis?.close();
  }
}
