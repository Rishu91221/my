import { percentile } from './telemetry.rules';

/**
 * Rolling API response times per route, kept in this process. Each route keeps its most recent samples
 * only, so memory stays flat. Figures reset on restart and are per instance, which is stated in the admin
 * summary. Routes are keyed by their template (for example /v1/admin/cms/:key), never by the raw URL.
 */
export class LatencyStore {
  static readonly CAP_PER_ROUTE = 500;
  static readonly MAX_ROUTES = 200;

  private readonly samples = new Map<string, number[]>();

  record(route: string, ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) return;
    // Bounded: once the map is full, new routes share one 'other' bucket, so the map cannot grow without limit.
    const key = !this.samples.has(route) && this.samples.size >= LatencyStore.MAX_ROUTES ? 'other' : route;
    let list = this.samples.get(key);
    if (!list) {
      list = [];
      this.samples.set(key, list);
    }
    list.push(ms);
    if (list.length > LatencyStore.CAP_PER_ROUTE) list.splice(0, list.length - LatencyStore.CAP_PER_ROUTE);
  }

  summary() {
    return [...this.samples.entries()]
      .map(([route, list]) => ({
        route,
        samples: list.length,
        p50: round(percentile(list, 0.5)),
        p75: round(percentile(list, 0.75)),
        p95: round(percentile(list, 0.95)),
      }))
      .sort((a, b) => (b.p95 ?? 0) - (a.p95 ?? 0));
  }
}

const round = (n: number | null) => (n === null ? null : Math.round(n));
