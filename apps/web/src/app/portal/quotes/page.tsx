'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { portalApi } from '@/lib/portal-api';
import { errorMessage, formatDate, formatInr } from '@/lib/admin-api';

type Item = { id: number; description: string; quantity: number; unitPriceMinor: number; amountMinor: number };
type Quote = { id: number; number: string; status: 'sent' | 'accepted' | 'rejected'; totalMinor: number; subtotalMinor: number; discountMinor: number; taxMinor: number; validUntil: string | null; items: Item[]; notes: string | null };

export default function PortalQuotesPage() {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [declining, setDeclining] = useState<{ id: number; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setQuotes(await portalApi<Quote[]>('/portal/quotes'));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(path: string, body: unknown, success: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await portalApi(path, { method: 'POST', body });
      setNotice(success);
      setDeclining(null);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <h1 className="text-3xl font-bold text-primary">Quotes</h1>
      {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-primary">{notice}</p>}
      {quotes.length === 0 && <p className="text-secondary">No quotes yet.</p>}

      {quotes.map((q) => (
        <Card key={q.id} className="space-y-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-lg font-semibold text-primary">{q.number}</p>
              {q.validUntil && <p className="text-xs text-secondary">Valid until {formatDate(q.validUntil)}</p>}
            </div>
            <Badge>{q.status === 'sent' ? 'Awaiting your decision' : q.status}</Badge>
          </div>

          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-secondary">
              <tr><th className="py-2">Item</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Amount</th></tr>
            </thead>
            <tbody>
              {q.items.map((i) => (
                <tr key={i.id} className="border-t border-subtle">
                  <td className="py-2 text-primary">{i.description}</td>
                  <td className="py-2 text-right text-secondary">{i.quantity}</td>
                  <td className="py-2 text-right text-primary">{formatInr(i.amountMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="space-y-1 text-right text-sm text-secondary">
            <p>Subtotal {formatInr(q.subtotalMinor)}</p>
            {q.discountMinor > 0 && <p>Discount −{formatInr(q.discountMinor)}</p>}
            <p>Tax {formatInr(q.taxMinor)}</p>
            <p className="text-base font-semibold text-primary">Total {formatInr(q.totalMinor)}</p>
          </div>
          {q.notes && <p className="text-sm text-secondary">{q.notes}</p>}

          {q.status === 'sent' && declining?.id !== q.id && (
            <div className="flex gap-2">
              <Button disabled={busy} onClick={() => act(`/portal/quotes/${q.id}/accept`, {}, 'Thank you. We will be in touch to start.')}>Accept quote</Button>
              <Button variant="ghost" disabled={busy} onClick={() => setDeclining({ id: q.id, reason: '' })}>Decline</Button>
            </div>
          )}
          {declining?.id === q.id && (
            <div className="space-y-2">
              <Textarea aria-label="Reason for declining (optional)" placeholder="Anything we should change? (optional)" maxLength={500} value={declining.reason} onChange={(e) => setDeclining({ ...declining, reason: e.target.value })} />
              <div className="flex gap-2">
                <Button variant="danger" disabled={busy} onClick={() => act(`/portal/quotes/${q.id}/reject`, { reason: declining.reason || undefined }, 'We have recorded your decision.')}>Confirm decline</Button>
                <Button variant="ghost" onClick={() => setDeclining(null)}>Cancel</Button>
              </div>
            </div>
          )}
        </Card>
      ))}
    </main>
  );
}
