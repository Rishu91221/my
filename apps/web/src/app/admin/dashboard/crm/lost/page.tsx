'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { adminApi, errorMessage, formatInr } from '@/lib/admin-api';
import { summarizeLost, type DealRow } from '@/lib/crm-analysis';

export default function LostDealsPage() {
  const [deals, setDeals] = useState<DealRow[] | null>(null);
  const [error, setError] = useState('');

  const load = () => {
    setError('');
    adminApi<DealRow[]>('/admin/crm/opportunities?stage=lost')
      .then(setDeals)
      .catch((err) => setError(errorMessage(err)));
  };

  useEffect(load, []);

  const summary = useMemo(() => (deals ? summarizeLost(deals) : null), [deals]);

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/dashboard/crm" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft size={16} aria-hidden /> CRM
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-primary">Lost deals</h1>
          <p className="text-secondary">Why deals were lost, and what they were worth. Reasons are recorded when a deal is marked lost.</p>
        </div>
        <Button variant="secondary" onClick={load}><RefreshCw size={16} aria-hidden /> Refresh</Button>
      </div>

      {error && <p role="alert" className="mb-4 text-brand-danger">{error}</p>}
      {!deals && !error && <p className="text-secondary">Loading lost deals…</p>}

      {summary && (
        <>
          <div className="mb-8 grid gap-4 sm:grid-cols-2">
            <Card className="p-5"><p className="text-sm text-secondary">Lost deals</p><p className="text-3xl font-bold text-primary">{summary.count}</p></Card>
            <Card className="p-5"><p className="text-sm text-secondary">Value lost</p><p className="text-3xl font-bold text-primary">{formatInr(summary.valueMinor)}</p></Card>
          </div>

          {summary.count === 0 ? (
            <p className="text-secondary">No lost deals yet.</p>
          ) : (
            <div className="grid gap-8 lg:grid-cols-2">
              <section aria-labelledby="reasons-h" className="space-y-3">
                <h2 id="reasons-h" className="text-xl font-semibold text-primary">Reasons</h2>
                {summary.reasons.map((r) => (
                  <Card key={r.reason} className="flex items-center justify-between gap-4 p-4">
                    <div>
                      <p className="font-medium text-primary">{r.reason}</p>
                      <p className="text-sm text-secondary">{formatInr(r.valueMinor)}</p>
                    </div>
                    <p className="text-2xl font-bold text-primary">{r.count}</p>
                  </Card>
                ))}
              </section>

              <section aria-labelledby="deals-h" className="space-y-3">
                <h2 id="deals-h" className="text-xl font-semibold text-primary">Deals</h2>
                {deals!.map((d) => (
                  <Card key={d.id} className="space-y-1 p-4">
                    <p className="font-medium text-primary">{d.title}</p>
                    <p className="text-sm text-secondary">
                      {formatInr(d.valueMinor)} · {d.lostReason?.trim() || 'No reason recorded'}
                    </p>
                    <Link href={`/admin/dashboard/crm/contacts/${d.contactId}`} className="text-sm text-brand underline">View customer</Link>
                  </Card>
                ))}
              </section>
            </div>
          )}
        </>
      )}
    </main>
  );
}
