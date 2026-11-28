'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { adminApi, errorMessage, formatInr } from '@/lib/admin-api';
import { segmentBy, type Dimension, type DealRow } from '@/lib/crm-analysis';

const DIMENSIONS: { value: Dimension; label: string }[] = [
  { value: 'source', label: 'Lead source' },
  { value: 'band', label: 'Deal value' },
  { value: 'stage', label: 'Stage' },
  { value: 'owner', label: 'Owner' },
];

export default function CustomerSegmentsPage() {
  const [deals, setDeals] = useState<DealRow[] | null>(null);
  const [error, setError] = useState('');
  const [dimension, setDimension] = useState<Dimension>('source');
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    adminApi<DealRow[]>('/admin/crm/opportunities')
      .then(setDeals)
      .catch((err) => setError(errorMessage(err)));
  }, []);

  const segments = useMemo(() => (deals ? segmentBy(deals, dimension) : []), [deals, dimension]);
  const selected = segments.find((s) => s.label === open) ?? null;

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="mb-8">
        <Link href="/admin/dashboard/crm" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
          <ArrowLeft size={16} aria-hidden /> CRM
        </Link>
        <h1 className="mt-2 text-3xl font-bold text-primary">Customer segments</h1>
        <p className="text-secondary">Groups of customers by lead source, deal value, stage or owner. Based on the 500 most recently updated deals.</p>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <label htmlFor="seg-dim" className="text-sm font-medium text-primary">Group by</label>
        <select
          id="seg-dim"
          value={dimension}
          onChange={(e) => {
            setDimension(e.target.value as Dimension);
            setOpen(null);
          }}
          className="h-10 rounded-lg border border-subtle bg-base/70 px-3 text-primary"
        >
          {DIMENSIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
        </select>
      </div>

      {error && <p role="alert" className="mb-4 text-brand-danger">{error}</p>}
      {!deals && !error && <p className="text-secondary">Loading deals…</p>}
      {deals && segments.length === 0 && <p className="text-secondary">No deals to segment yet.</p>}

      <div className="grid gap-8 lg:grid-cols-2">
        <ul className="space-y-3">
          {segments.map((s) => (
            <li key={s.label}>
              <button type="button" aria-pressed={open === s.label} onClick={() => setOpen(s.label)} className="w-full text-left">
                <Card className={`flex items-center justify-between gap-4 p-4 ${open === s.label ? 'border-brand' : ''}`}>
                  <div>
                    <p className="font-medium text-primary">{s.label}</p>
                    <p className="text-sm text-secondary">{s.contactIds.length} customers · {formatInr(s.valueMinor)}</p>
                  </div>
                  <p className="text-2xl font-bold text-primary">{s.count}</p>
                </Card>
              </button>
            </li>
          ))}
        </ul>

        {selected && (
          <section aria-labelledby="members-h" className="space-y-3">
            <h2 id="members-h" className="text-xl font-semibold text-primary">{selected.label}</h2>
            <p className="text-sm text-secondary">Open a customer to see their deals and activity.</p>
            <ul className="space-y-2">
              {selected.contactIds.map((cid) => (
                <li key={cid}>
                  <Link href={`/admin/dashboard/crm/contacts/${cid}`} className="block rounded-xl border border-subtle p-3 text-primary hover:border-brand/50">
                    Customer #{cid}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
