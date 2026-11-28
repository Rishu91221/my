import { BadRequestException, Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { desc, eq, sql } from 'drizzle-orm';
import { AdminGuard } from '../auth/admin.guard';
import { DB, Db } from '../db/db.module';
import { linkChecks, redirects } from '../db/schema';
import { auditPage, safeSitePath } from './structured-data.rules';

export const MAX_AUDIT_PAGES = 20;
const FETCH_TIMEOUT_MS = 5_000;


@Controller('admin/seo-report')
@UseGuards(AdminGuard)
export class SeoReportController {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** Redirect and broken-link figures, plus the audit of the pages listed in ?paths=. */
  @Get()
  async report(@Query('paths') pathsParam = '') {
    const paths = pathsParam.split(',').map((p) => p.trim()).filter(Boolean);
    if (paths.length > MAX_AUDIT_PAGES) throw new BadRequestException(`Audit at most ${MAX_AUDIT_PAGES} pages at once`);
    const bad = paths.find((p) => safeSitePath(p) === null);
    if (bad !== undefined) throw new BadRequestException('Paths must be plain site paths starting with /');

    const [redirectCounts] = await this.db
      .select({
        active: sql<number>`count(*) filter (where ${redirects.active})::int`,
        total: sql<number>`count(*)::int`,
      })
      .from(redirects);
    const broken = await this.db
      .select({ path: linkChecks.path, statusCode: linkChecks.statusCode, error: linkChecks.error, checkedAt: linkChecks.checkedAt })
      .from(linkChecks)
      .where(eq(linkChecks.ok, false))
      .orderBy(desc(linkChecks.checkedAt))
      .limit(50);

    const site = await this.probeSite();
    const audits = site.reachable ? await Promise.all(paths.map((p) => this.auditOne(p))) : [];
    return { siteConfigured: site.configured, siteReachable: site.reachable, siteProbe: site.detail, redirects: redirectCounts, brokenLinks: broken, audits };
  }

  /**
   * Checks whether this server can reach the public site at all. When it cannot, the page audits are skipped and
   * the screen says why, instead of listing a failure for every page. Reachability is decided by the network this
   * server runs on, so the detail names the cause to check (DNS, firewall, TLS, or the site being down).
   */
  private async probeSite(): Promise<{ configured: boolean; reachable: boolean; detail: string }> {
    const base = (process.env.PUBLIC_SITE_URL ?? '').replace(/\/$/, '');
    if (!base) return { configured: false, reachable: false, detail: 'PUBLIC_SITE_URL is not set on this server' };
    try {
      const res = await fetch(`${base}/`, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (res.status >= 500) return { configured: true, reachable: false, detail: `the site answered HTTP ${res.status}` };
      return { configured: true, reachable: true, detail: `the site answered HTTP ${res.status}` };
    } catch (err) {
      const cause = err instanceof Error && err.name === 'TimeoutError' ? 'the request timed out' : 'the request could not connect';
      return { configured: true, reachable: false, detail: `${cause}; check DNS, firewall and TLS from this server` };
    }
  }

  private async auditOne(path: string) {
    const base = (process.env.PUBLIC_SITE_URL ?? '').replace(/\/$/, '');
    if (!base) return { path, error: 'PUBLIC_SITE_URL is not set' };
    try {
      const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), redirect: 'manual' });
      if (!res.ok) return { path, status: res.status, problems: [`page returned HTTP ${res.status}`] };
      const html = await res.text();
      return { path, status: res.status, ...auditPage(html) };
    } catch {
      return { path, error: 'page could not be fetched' };
    }
  }
}
