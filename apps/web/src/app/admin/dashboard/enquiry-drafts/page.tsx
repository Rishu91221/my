'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { adminApi, errorMessage } from '@/lib/admin-api';

const LABELS: Record<string, string> = {
  pending: 'Saved, reminder not yet due',
  reminded: 'Reminded, awaiting the visitor',
  withdrawn: 'Withdrawn by the visitor (content erased)',
  expired: 'Expired (content erased)',
  submitted: 'Submitted as an enquiry',
};

/** Counts of saved enquiries by state. Visitor details are encrypted and never shown on this screen. */
export default function EnquiryDraftsAdmin() {
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    adminApi<Record<string, number>>('/admin/enquiry-drafts/counts').then(setCounts).catch((e) => setError(errorMessage(e)));
  }, []);

  return (
    <main className="container-page space-y-8 py-12">
      <div>
        <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
        </Link>
        <h1 className="mt-2 text-h2">Saved enquiries</h1>
        <p className="text-secondary">
          Visitors who chose to save an enquiry get one reminder after a day. Withdrawn and expired enquiries are erased.
        </p>
      </div>
      {error && <p role="alert" className="text-brand-danger">{error}</p>}
      <Card className="p-6">
        {!counts ? <p className="text-secondary">Loading…</p> : Object.keys(counts).length === 0 ? (
          <p className="text-secondary">No saved enquiries yet.</p>
        ) : (
          <ul className="divide-y divide-subtle">
            {Object.entries(counts).map(([status, n]) => (
              <li key={status} className="flex items-center justify-between py-3">
                <span className="text-secondary">{LABELS[status] ?? status}</span>
                <span className="font-semibold text-primary">{n}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}
