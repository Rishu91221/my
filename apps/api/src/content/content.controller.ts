import { Controller, Get, Inject, NotFoundException, Param, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { and, eq } from 'drizzle-orm';
import { CacheService } from '../infra/cache/cache.service';
import { cacheKey } from '../infra/cache/cache.rules';
import { DB, Db } from '../db/db.module';
import { contentEntries } from '../db/schema';
import { PublicTenantService } from '../common/public-tenant.service';
import { DEFAULT_LOCALE, localizedKey, normalizeLocale } from './locale.rules';

/** Keys the public site may read. Mirrors the admin's editable set. */
export const PUBLIC_CONTENT_KEYS = new Set([
  'homepage', 'slider', 'announcement', 'services', 'caseStudies',
  'pricing', 'testimonials', 'faqs', 'team',
]);

/** Public content is cached for a minute. A publish shows on the site within that minute. */
export const CONTENT_CACHE_TTL_SEC = 60;

@Controller('content')
export class ContentController {
  constructor(@Inject(DB) private readonly db: Db, private readonly cache: CacheService, private readonly tenants: PublicTenantService) {}

  /**
   * Returns the translation for ?locale=, or the default-language content when that translation
   * does not exist. `locale` in the response says which one was served.
   */
  @Get(':key')
  async get(@Param('key') key: string, @Query('locale') locale: string | undefined, @Req() req: Request) {
    if (!PUBLIC_CONTENT_KEYS.has(key)) throw new NotFoundException('Unknown content key');
    const tenant = await this.tenants.resolve(req);
    const wanted = normalizeLocale(locale);
    // The tenant is part of the key: two sites must never be served each other's cached content.
    const cached = await this.cache.get(cacheKey('content', [tenant, key, wanted]));
    if (cached) return JSON.parse(cached);

    let result: { content: unknown; locale: string } | null = null;
    if (wanted !== DEFAULT_LOCALE) {
      const [localized] = await this.db.select().from(contentEntries).where(and(eq(contentEntries.key, localizedKey(key, wanted)), eq(contentEntries.tenantId, tenant))).limit(1);
      if (localized) result = { content: localized.data, locale: wanted };
    }
    if (!result) {
      const [row] = await this.db.select().from(contentEntries).where(and(eq(contentEntries.key, key), eq(contentEntries.tenantId, tenant))).limit(1);
      result = { content: row?.data ?? null, locale: DEFAULT_LOCALE };
    }
    await this.cache.set(cacheKey('content', [tenant, key, wanted]), JSON.stringify(result), CONTENT_CACHE_TTL_SEC);
    return result;
  }
}
