'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { portalApi } from '@/lib/portal-api';
import { errorMessage, formatDate, formatInr } from '@/lib/admin-api';

type Payment = { id: number; kind: string; amountMinor: number; createdAt: string };
type Invoice = { id: number; number: string; status: string; totalMinor: number; paidMinor: number; balanceMinor: number; dueAt: string | null; payments: Payment[] };

export default function PortalInvoicesPage() {
  const [rows, setRows] = useState<Invoice[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    portalApi<Invoice[]>('/portal/invoices').then(setRows).catch((err) => setError(errorMessage(err)));
  }, []);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <h1 className="text-3xl font-bold text-primary">Invoices</h1>
      {error && <p role="alert" className="text-brand-danger">{error}</p>}
      {rows.length === 0 && !error && <p className="text-secondary">No invoices yet.</p>}
      {rows.map((i) => (
        <Card key={i.id} className="space-y-3 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-lg font-semibold text-primary">{i.number}</p>
              <p className="text-xs text-secondary">Due {formatDate(i.dueAt)}</p>
            </div>
            <Badge>{i.status === 'void' ? 'Void' : i.balanceMinor > 0 ? 'Balance due' : 'Paid'}</Badge>
          </div>
          <p className="text-sm text-secondary">Total {formatInr(i.totalMinor)} · paid {formatInr(i.paidMinor)} · balance <span className="text-primary">{formatInr(i.balanceMinor)}</span></p>
          {i.payments.length > 0 && (
            <ul className="space-y-1 border-t border-subtle pt-3 text-sm">
              {i.payments.map((p) => (
                <li key={p.id} className="flex justify-between text-secondary">
                  <span>{formatDate(p.createdAt)} · {p.kind === 'refund' ? 'Refund' : 'Payment'}</span>
                  <span>{p.kind === 'refund' ? '−' : ''}{formatInr(p.amountMinor)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}
    </main>
  );
}
