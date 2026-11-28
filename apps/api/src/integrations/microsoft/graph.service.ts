import { BadGatewayException, BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Interval } from '../common.rules';
import { buildTokenForm, calendarViewUrl, parseCalendarView, parseGraphToken, tokenUrl } from './graph.rules';

type Cached = { accessToken: string; expiresAtSec: number };
const TIMEOUT_MS = 10_000;

/**
 * Reads Microsoft 365 busy time through Graph with an app-only token. Configuration: M365_TENANT_ID,
 * M365_CLIENT_ID and M365_CLIENT_SECRET. The app needs Calendars.Read application permission.
 */
@Injectable()
export class GraphService {
  private cache: Cached | null = null;

  private config() {
    const tenant = process.env.M365_TENANT_ID;
    const clientId = process.env.M365_CLIENT_ID;
    const secret = process.env.M365_CLIENT_SECRET;
    if (!tenant || !clientId || !secret) throw new ServiceUnavailableException('Microsoft 365 is not configured');
    return { tenant, clientId, secret };
  }

  private async token(now: Date): Promise<string> {
    const nowSec = Math.floor(now.getTime() / 1000);
    if (this.cache && this.cache.expiresAtSec - nowSec > 60) return this.cache.accessToken;
    const cfg = this.config();
    const url = tokenUrl(cfg.tenant);
    if (!url.ok) throw new ServiceUnavailableException(url.error);
    let res: Response;
    try {
      res = await fetch(url.value, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: buildTokenForm(cfg.clientId, cfg.secret),
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new BadGatewayException('Could not reach Microsoft to get a token');
    }
    if (!res.ok) throw new BadGatewayException(`Microsoft refused the token request (HTTP ${res.status})`);
    try {
      this.cache = parseGraphToken(await res.json(), nowSec);
    } catch (e) {
      throw new BadGatewayException(e instanceof Error ? e.message : 'Bad token response');
    }
    return this.cache.accessToken;
  }

  async busy(userId: string, start: Date, end: Date, now: Date = new Date()): Promise<Interval[]> {
    const url = calendarViewUrl(userId, start, end);
    if (!url.ok) throw new BadRequestException(url.error);
    const token = await this.token(now);
    let res: Response;
    try {
      res = await fetch(url.value, {
        headers: { Authorization: `Bearer ${token}`, Prefer: 'outlook.timezone="UTC"' },
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new BadGatewayException('Could not reach Microsoft Graph');
    }
    if (!res.ok) throw new BadGatewayException(`Microsoft Graph returned HTTP ${res.status}`);
    const parsed = parseCalendarView(await res.json());
    if (!parsed.ok) throw new BadGatewayException(parsed.error);
    return parsed.value;
  }
}
