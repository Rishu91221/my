'use client';

import { useEffect } from 'react';

/**
 * Reports Core Web Vitals from real visitors (blueprint section 30). Measures with the browser's own
 * PerformanceObserver, so there is no third-party script. Sends once per page view, when the page is
 * hidden, through sendBeacon, so it never delays navigation.
 *
 * Admin and client portal pages are never reported. Only the path is sent; the server strips queries.
 */

type Metric = 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';
type Reading = { metric: Metric; value: number };

const ENDPOINT = '/api/v1/public/vitals';
const PRIVATE_PREFIXES = ['/admin', '/portal'];

export function WebVitals() {
  useEffect(() => {
    if (typeof window === 'undefined' || typeof PerformanceObserver === 'undefined') return;
    if (PRIVATE_PREFIXES.some((p) => window.location.pathname.startsWith(p))) return;

    const values: Partial<Record<Metric, number>> = {};
    let cls = 0;
    let worstInteraction = 0;
    const observers: PerformanceObserver[] = [];
    let sent = false;

    const observe = (type: string, options: Record<string, unknown>, onEntries: (entries: PerformanceEntry[]) => void) => {
      try {
        const po = new PerformanceObserver((list) => onEntries(list.getEntries()));
        po.observe({ type, buffered: true, ...options } as PerformanceObserverInit);
        observers.push(po);
      } catch {
        // This browser does not support the entry type. Skip it; the other metrics still report.
      }
    };

    observe('largest-contentful-paint', {}, (entries) => {
      const last = entries[entries.length - 1];
      if (last) values.LCP = last.startTime;
    });

    observe('layout-shift', {}, (entries) => {
      for (const e of entries as Array<PerformanceEntry & { value?: number; hadRecentInput?: boolean }>) {
        if (!e.hadRecentInput && typeof e.value === 'number') cls += e.value;
      }
      values.CLS = cls;
    });

    // INP is approximated by the slowest interaction seen on the page. The browser's p98 needs many
    // interactions to be meaningful, so this is conservative for pages with only a few.
    observe('event', { durationThreshold: 40 }, (entries) => {
      for (const e of entries as Array<PerformanceEntry & { interactionId?: number }>) {
        if (e.interactionId && e.duration > worstInteraction) worstInteraction = e.duration;
      }
      if (worstInteraction > 0) values.INP = worstInteraction;
    });

    observe('paint', {}, (entries) => {
      const fcp = entries.find((e) => e.name === 'first-contentful-paint');
      if (fcp) values.FCP = fcp.startTime;
    });

    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (nav && nav.responseStart > 0) values.TTFB = nav.responseStart;

    const send = () => {
      if (sent) return;
      sent = true;
      observers.forEach((o) => o.disconnect());
      const path = window.location.pathname;
      const readings: Reading[] = (Object.keys(values) as Metric[])
        .map((metric) => ({ metric, value: values[metric] as number }))
        .filter((r) => Number.isFinite(r.value) && r.value >= 0)
        .map((r) => ({ metric: r.metric, value: r.metric === 'CLS' ? Math.round(r.value * 10_000) / 10_000 : Math.round(r.value) }));
      for (const r of readings) post({ ...r, path });
    };

    const onHide = () => {
      if (document.visibilityState === 'hidden') send();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', send);

    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', send);
      observers.forEach((o) => o.disconnect());
    };
  }, []);

  return null;
}

function post(body: Reading & { path: string }) {
  try {
    const payload = JSON.stringify(body);
    if (navigator.sendBeacon) {
      navigator.sendBeacon(ENDPOINT, new Blob([payload], { type: 'application/json' }));
    } else {
      void fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload, keepalive: true });
    }
  } catch {
    // Telemetry must never break the page.
  }
}
