import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { tenantDomains } from '../db/schema';
import { normalizeHost } from './host.rules';
import { isValidTenantId } from './tenant.rules';

type HeaderBag = Record<string, string | string[] | undefined>;

/**
 * Tenant for a public request, read from the host. The web app forwards the visitor's host as x-forwarded-host
 * because its own server calls reach the API from an internal address. Without that header, the Host header is used.
 * An unknown or malformed host is a 404. It never falls back to the default tenant.
 */
@Injectable()
export class PublicTenantService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async resolve(req: { headers: HeaderBag }): Promise<string> {
    const forwarded = req.headers['x-forwarded-host'];
    const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded ?? req.headers.host;
    const host = normalizeHost(Array.isArray(raw) ? raw[0] : raw);
    if (!host) throw new NotFoundException('Site not found');
    const [row] = await this.db
      .select({ tenantId: tenantDomains.tenantId })
      .from(tenantDomains)
      .where(eq(tenantDomains.host, host))
      .limit(1);
    if (!row || !isValidTenantId(row.tenantId)) throw new NotFoundException('Site not found');
    return row.tenantId;
  }
}
