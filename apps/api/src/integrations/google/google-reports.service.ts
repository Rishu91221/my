import { BadGatewayException, BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { GoogleAuthService } from './google-auth.service';
import { buildRunReportBody, GA_METRICS, GaRow, parseRunReport } from './google-analytics.rules';
import { istDateRange } from './google-dates.rules';
import { buildSearchAnalyticsBody, GscRow, parseSearchAnalytics } from './search-console.rules';

const GA_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
const GSC_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
const TIMEOUT_MS = 10_000;

/** Reads reports from Google Analytics 4 and Search Console for the admin screens. Read-only. */
@Injectable()
export class GoogleReportsService {
  constructor(private readonly auth: GoogleAuthService) {}

  /** Daily sessions, active users and page views for the GA4 property in GA4_PROPERTY_ID. */
  async trafficByDay(days: number, now: Date = new Date()): Promise<GaRow[]> {
    const property = process.env.GA4_PROPERTY_ID;
    if (!property || !/^\d+$/.test(property)) throw new ServiceUnavailableException('Google Analytics is not configured');
    const range = istDateRange(days, now);
    const body = buildRunReportBody({ ...range, dimensions: ['date'], metrics: ['sessions', 'activeUsers', 'screenPageViews'], limit: 366 });
    if (!body.ok) throw new BadRequestException(body.error);
    const json = await this.post(
      `https://analyticsdata.googleapis.com/v1beta/properties/${property}:runReport`,
      GA_SCOPE,
      body.value,
    );
    const rows = parseRunReport(json, 1, 3);
    if (!rows.ok) throw new BadGatewayException(rows.error);
    return rows.value;
  }

  /** Top queries or pages from Search Console for the configured site (GSC_SITE_URL). */
  async searchPerformance(days: number, dimension: 'query' | 'page', now: Date = new Date()): Promise<GscRow[]> {
    const site = process.env.GSC_SITE_URL;
    if (!site) throw new ServiceUnavailableException('Search Console is not configured');
    const range = istDateRange(days, now);
    const body = buildSearchAnalyticsBody({ ...range, dimensions: [dimension], rowLimit: 100 }, now);
    if (!body.ok) throw new BadRequestException(body.error);
    const json = await this.post(
      `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`,
      GSC_SCOPE,
      body.value,
    );
    const rows = parseSearchAnalytics(json, 1);
    if (!rows.ok) throw new BadGatewayException(rows.error);
    return rows.value;
  }

  private async post(url: string, scope: string, body: Record<string, unknown>): Promise<unknown> {
    const token = await this.auth.accessToken(scope);
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new BadGatewayException('Could not reach Google');
    }
    if (!res.ok) throw new BadGatewayException(`Google returned HTTP ${res.status}`);
    return res.json();
  }
}

export { GA_METRICS };
