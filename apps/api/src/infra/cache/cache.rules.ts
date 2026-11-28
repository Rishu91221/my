/** Cache rules: keys, lifetimes and the Redis connection string. Pure. */

export const DEFAULT_TTL_SEC = 60;
export const MAX_TTL_SEC = 86_400;

/** Namespaced, lower-case key. Parts are restricted to safe characters so a key cannot be used to reach another namespace. */
export function cacheKey(namespace: string, parts: string[]): string {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9._-]/g, '-').slice(0, 80);
  if (!/^[a-z]{2,20}$/.test(namespace)) throw new Error('Cache namespace is not valid');
  return [namespace, ...parts.map(clean)].join(':');
}

/** Keeps a lifetime between 1 second and one day. A missing or bad value gets the default. */
export function clampTtl(ttlSec: number | undefined): number {
  if (ttlSec === undefined || !Number.isFinite(ttlSec)) return DEFAULT_TTL_SEC;
  return Math.min(MAX_TTL_SEC, Math.max(1, Math.trunc(ttlSec)));
}

export type RedisConfig = { host: string; port: number; password: string | null; db: number; tls: boolean };

/** Reads redis:// and rediss:// addresses. Anything else is refused, so a typo cannot silently disable the cache. */
export function parseRedisUrl(raw: string): RedisConfig {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('REDIS_URL is not a valid address');
  }
  if (url.protocol !== 'redis:' && url.protocol !== 'rediss:') throw new Error('REDIS_URL must start with redis:// or rediss://');
  const db = url.pathname && url.pathname !== '/' ? Number(url.pathname.slice(1)) : 0;
  if (!Number.isInteger(db) || db < 0 || db > 15) throw new Error('REDIS_URL database must be 0 to 15');
  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 6379,
    password: url.password ? decodeURIComponent(url.password) : null,
    db,
    tls: url.protocol === 'rediss:',
  };
}
