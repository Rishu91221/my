'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Analytics = {
  windowDays: number;
  total: number;
  byCategory: Record<string, number>;
  byStatus: Record<string, number>;
  sla: { breached: number; atRisk: number; onTrack: number };
  avgFirstResponseHours: number | null;
  avgResolutionHours: number | null;
  csatAverage: number | null;
  csatResponses: number;
  feedbackRequests: { bug: number; feature: number };
};

const WINDOWS = [7, 30, 90] as const;
const hours = (n: number | null) => (n === null ? '—' : `${n} h`);

export default function SupportAnalyticsPage() {
  const [days, setDays] = useState<(typeof WINDOWS)[number]>(30);
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async (windowDays: number) => {
    setError('');
    try {
      setData(await adminApi<Analytics>(`/admin/support/analytics?days=${windowDays}`));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load(days);
  }, [days, load]);

  return (
    <div className="container-page py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/dashboard/support" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Support
          </Link>
          <h1 className="mt-2 text-3xl font-semibold text-primary">Support analytics</h1>
          <p className="text-secondary">Volume, response times, service levels and satisfaction for tickets opened in the window.</p>
        </div>
        <div role="group" aria-label="Time window" className="flex gap-2">
          {WINDOWS.map((w) => (
            <button key={w} type="button" onClick={() => setDays(w)} aria-pressed={days === w}
              className={`rounded-xl px-4 py-2 text-sm font-medium ${days === w ? 'bg-brand text-white' : 'border border-subtle bg-surface text-primary'}`}>
              {w} days
            </button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="text-red-700">{error}</p>}
      {!data && !error && <p className="text-secondary" aria-live="polite">Loading…</p>}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card><p className="text-sm text-secondary">Tickets opened</p><p className="text-3xl font-semibold text-primary">{data.total}</p></Card>
            <Card><p className="text-sm text-secondary">Avg first response</p><p className="text-3xl font-semibold text-primary">{hours(data.avgFirstResponseHours)}</p></Card>
            <Card><p className="text-sm text-secondary">Avg resolution</p><p className="text-3xl font-semibold text-primary">{hours(data.avgResolutionHours)}</p></Card>
            <Card><p className="text-sm text-secondary">Satisfaction</p><p className="text-3xl font-semibold text-primary">{data.csatAverage === null ? '—' : `${data.csatAverage} / 5`}</p><p className="text-xs text-secondary">{data.csatResponses} responses</p></Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <h2 className="text-lg font-semibold text-primary">Open tickets by SLA</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-secondary">Breached</dt><dd className="text-red-600">{data.sla.breached}</dd></div>
                <div className="flex justify-between"><dt className="text-secondary">At risk (under 4 h)</dt><dd className="text-amber-600">{data.sla.atRisk}</dd></div>
                <div className="flex justify-between"><dt className="text-secondary">On track</dt><dd className="text-primary">{data.sla.onTrack}</dd></div>
              </dl>
            </Card>
            <Card>
              <h2 className="text-lg font-semibold text-primary">By category</h2>
              <dl className="mt-3 space-y-2 text-sm">
                {Object.entries(data.byCategory).map(([k, v]) => (
                  <div key={k} className="flex justify-between"><dt className="capitalize text-secondary">{k}</dt><dd className="text-primary">{v}</dd></div>
                ))}
              </dl>
            </Card>
            <Card>
              <h2 className="text-lg font-semibold text-primary">By status</h2>
              <dl className="mt-3 space-y-2 text-sm">
                {Object.entries(data.byStatus).map(([k, v]) => (
                  <div key={k} className="flex justify-between"><dt className="capitalize text-secondary">{k}</dt><dd className="text-primary">{v}</dd></div>
                ))}
              </dl>
            </Card>
          </div>

          <p className="text-sm text-secondary">
            Bug reports: {data.feedbackRequests.bug}. Feature requests: {data.feedbackRequests.feature}. These come from the public feedback form.
          </p>
        </>
      )}
    </div>
  );
}
