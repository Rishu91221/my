/**
 * Request metrics in the Prometheus text format (blueprint section 23: metrics, performance monitoring). Pure rules: no
 * I/O, so the exposition text can be checked directly in tests. Route labels are normalised so that a URL with an id in it
 * does not create a new time series for every id.
 */
import { timingSafeEqual } from 'crypto';

export const LATENCY_BUCKETS = [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];

/** 200 becomes "2xx". Keeps the label set small. */
export function statusClass(code: number): string {
  return `${Math.floor(code / 100)}xx`;
}

/** "/v1/leads/42?x=1" becomes "/v1/leads/:id". Digits become :id, the query is dropped, and odd characters are removed. */
export function routeLabel(path: string): string {
  const noQuery = path.split('?')[0];
  const cleaned = noQuery
    .replace(/[^A-Za-z0-9/_:.-]/g, '')
    .split('/')
    .map((seg) => (/^\d+$/.test(seg) ? ':id' : seg))
    .join('/');
  const trimmed = cleaned.length > 1 ? cleaned.replace(/\/+$/, '') : cleaned;
  return trimmed.slice(0, 120) || '/';
}

/** Compares the bearer token in constant time, so a failed guess does not reveal how much of it was right. */
export function tokenMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

type Series = { buckets: number[]; sum: number; count: number };

function escapeLabel(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

export class MetricsRegistry {
  private readonly requests = new Map<string, number>();
  private readonly durations = new Map<string, Series>();
  private readonly startedAt = Date.now();

  record(method: string, route: string, status: number, seconds: number): void {
    const m = method.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 10) || 'UNKNOWN';
    const labels = { method: m, route, status: statusClass(status) };
    const key = `${m}|${route}|${labels.status}`;
    this.requests.set(key, (this.requests.get(key) ?? 0) + 1);

    const dKey = `${m}|${route}`;
    let s = this.durations.get(dKey);
    if (!s) {
      s = { buckets: LATENCY_BUCKETS.map(() => 0), sum: 0, count: 0 };
      this.durations.set(dKey, s);
    }
    LATENCY_BUCKETS.forEach((le, i) => {
      if (seconds <= le) s!.buckets[i] += 1;
    });
    s.sum += seconds;
    s.count += 1;
  }

  render(now: number = Date.now()): string {
    const out: string[] = [];
    out.push('# HELP nova_http_requests_total Requests handled, by method, route and status class.');
    out.push('# TYPE nova_http_requests_total counter');
    for (const [key, value] of this.requests) {
      const [method, route, status] = key.split('|');
      out.push(`nova_http_requests_total{method="${escapeLabel(method)}",route="${escapeLabel(route)}",status="${status}"} ${value}`);
    }
    out.push('# HELP nova_http_request_duration_seconds Request duration, by method and route.');
    out.push('# TYPE nova_http_request_duration_seconds histogram');
    for (const [key, s] of this.durations) {
      const [method, route] = key.split('|');
      const base = `method="${escapeLabel(method)}",route="${escapeLabel(route)}"`;
      LATENCY_BUCKETS.forEach((le, i) => {
        out.push(`nova_http_request_duration_seconds_bucket{${base},le="${le}"} ${s.buckets[i]}`);
      });
      out.push(`nova_http_request_duration_seconds_bucket{${base},le="+Inf"} ${s.count}`);
      out.push(`nova_http_request_duration_seconds_sum{${base}} ${s.sum.toFixed(6)}`);
      out.push(`nova_http_request_duration_seconds_count{${base}} ${s.count}`);
    }
    out.push('# HELP nova_process_uptime_seconds Seconds since this process started.');
    out.push('# TYPE nova_process_uptime_seconds gauge');
    out.push(`nova_process_uptime_seconds ${((now - this.startedAt) / 1000).toFixed(3)}`);
    out.push('# HELP nova_process_resident_memory_bytes Resident memory of this process.');
    out.push('# TYPE nova_process_resident_memory_bytes gauge');
    out.push(`nova_process_resident_memory_bytes ${process.memoryUsage().rss}`);
    return out.join('\n') + '\n';
  }
}
