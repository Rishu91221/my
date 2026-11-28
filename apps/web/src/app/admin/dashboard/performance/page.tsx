'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Rating = 'good' | 'needs-improvement' | 'poor' | null;
type VitalRow = {
  metric: 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';
  samples: number;
  p75: number | null;
  goodShare: number | null;
  rating: Rating;
  budget: 'within' | 'over' | null;
};
type ApiRow = { route: string; samples: number; p50: number | null; p75: number | null; p95: number | null };
type Summary = { windowDays: number; from: string; to: string; vitals: VitalRow[]; api: ApiRow[]; notes: string[] };

const WINDOWS = [7, 30, 90] as const;
const UNITS: Record<VitalRow['metric'], string> = { LCP: 'ms', INP: 'ms', CLS: '', FCP: 'ms', TTFB: 'ms' };
const LABELS: Record<VitalRow['metric'], string> = {
  LCP: 'Largest contentful paint',
  INP: 'Interaction to next paint',
  CLS: 'Cumulative layout shift',
  FCP: 'First contentful paint',
  TTFB: 'Time to first byte',
};
const RATING_TONE: Record<Exclude<Rating, null>, string> = {
  good: 'text-emerald-600 dark:text-emerald-400',
  'needs-improvement': 'text-amber-600 dark:text-amber-400',
  poor: 'text-red-600 dark:text-red-400',
};

const fmt = (metric: VitalRow['metric'], value: number | null) => {
  if (value === null) return '—';
  return metric === 'CLS' ? value.toFixed(3) : `${Math.round(value)} ${UNITS[metric]}`;
};

export default function PerformancePage() {
  const [days, setDays] = useState<(typeof WINDOWS)[number]>(7);
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async (windowDays: number) => {
    setError('');
    try {
      setData(await adminApi<Summary>(`/admin/telemetry/summary?days=${windowDays}`));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load(days);
  }, [days, load]);

  return (
    <div className="container-page py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-semibold text-primary">Performance</h1>
          <p className="text-secondary">Real-visitor Core Web Vitals and API response times against the blueprint targets.</p>
        </div>
        <div role="group" aria-label="Time window" className="flex gap-2">
          {WINDOWS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setDays(w)}
              aria-pressed={days === w}
              className={`rounded-xl px-4 py-2 text-sm font-medium ${days === w ? 'bg-brand text-white' : 'border border-subtle bg-surface text-primary'}`}
            >
              {w} days
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-700">{error}</p>}
      {!data && !error && <p className="text-secondary" aria-live="polite">Loading performance figures…</p>}

      {data && (
        <>
          <section aria-labelledby="vitals-heading" className="space-y-4">
            <h2 id="vitals-heading" className="text-xl font-semibold text-primary">Web vitals (p75)</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {data.vitals.map((v) => (
                <Card key={v.metric} className="space-y-2">
                  <p className="text-sm text-secondary">{LABELS[v.metric]}</p>
                  <p className="text-2xl font-semibold text-primary">{fmt(v.metric, v.p75)}</p>
                  <div className="flex flex-wrap gap-2">
                    {v.rating && <Badge className={RATING_TONE[v.rating]}>{v.rating.replace('-', ' ')}</Badge>}
                    {v.budget && (
                      <Badge className={v.budget === 'within' ? 'text-emerald-600' : 'text-red-600'}>
                        {v.budget === 'within' ? 'within budget' : 'over budget'}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-secondary">
                    {v.samples} samples{v.goodShare !== null ? `, ${v.goodShare}% good` : ''}
                  </p>
                </Card>
              ))}
            </div>
            {data.vitals.every((v) => v.samples === 0) && (
              <p className="text-secondary">No visitor data yet for this window. Figures appear once visitors load public pages.</p>
            )}
          </section>

          <section aria-labelledby="api-heading" className="space-y-4">
            <h2 id="api-heading" className="text-xl font-semibold text-primary">API response times</h2>
            {data.api.length === 0 ? (
              <p className="text-secondary">No API requests recorded in this process yet.</p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-subtle">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Response times per API route, slowest first</caption>
                  <thead className="bg-surface text-secondary">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-medium">Route</th>
                      <th scope="col" className="px-4 py-3 font-medium">Requests</th>
                      <th scope="col" className="px-4 py-3 font-medium">p50</th>
                      <th scope="col" className="px-4 py-3 font-medium">p75</th>
                      <th scope="col" className="px-4 py-3 font-medium">p95</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.api.map((r) => (
                      <tr key={r.route} className="border-t border-subtle">
                        <td className="px-4 py-3 font-mono text-xs text-primary">{r.route}</td>
                        <td className="px-4 py-3">{r.samples}</td>
                        <td className="px-4 py-3">{r.p50 ?? '—'} ms</td>
                        <td className="px-4 py-3">{r.p75 ?? '—'} ms</td>
                        <td className="px-4 py-3">{r.p95 ?? '—'} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <ul className="space-y-1 text-xs text-secondary">
            {data.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
