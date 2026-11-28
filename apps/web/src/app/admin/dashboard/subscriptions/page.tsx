'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Sub = { id: number; contactId: number; planName: string; amountMinor: number; interval: 'month' | 'year'; status: 'active' | 'cancelled'; currentPeriodEnd: string };

const money = (minor: number) => (minor / 100).toLocaleString(undefined, { style: 'currency', currency: 'USD' });

export default function SubscriptionsPage() {
  const [subs, setSubs] = useState<Sub[]>([]);
  const [contactId, setContactId] = useState('');
  const [planName, setPlanName] = useState('');
  const [amount, setAmount] = useState('');
  const [interval, setInterval] = useState<'month' | 'year'>('month');
  const [periodEnd, setPeriodEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setSubs(await adminApi<Sub[]>('/admin/subscriptions'));
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(fn: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      setNotice(success);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <h1 className="text-3xl font-semibold text-primary">Subscriptions</h1>
      <p className="text-secondary">Recurring plans for contacts. Recording a renewal moves the billing period on by one interval and moves the contact to grow.</p>

      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
      {notice && <p role="status" className="text-sm text-primary">{notice}</p>}

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold text-primary">New subscription</h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-secondary">Contact ID
            <input inputMode="numeric" aria-label="Contact ID" value={contactId} onChange={(e) => setContactId(e.target.value)} className="mt-1 block h-9 w-28 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
          </label>
          <label className="text-xs text-secondary">Plan
            <input aria-label="Plan name" value={planName} onChange={(e) => setPlanName(e.target.value)} className="mt-1 block h-9 w-48 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
          </label>
          <label className="text-xs text-secondary">Amount
            <input type="number" min={0} step="0.01" aria-label="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 block h-9 w-28 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
          </label>
          <label className="text-xs text-secondary">Every
            <select aria-label="Interval" value={interval} onChange={(e) => setInterval(e.target.value as 'month' | 'year')} className="mt-1 block h-9 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary">
              <option value="month">month</option>
              <option value="year">year</option>
            </select>
          </label>
          <label className="text-xs text-secondary">Current period ends
            <input type="date" aria-label="Current period end" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className="mt-1 block h-9 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
          </label>
          <Button onClick={() => run(() => adminApi('/admin/subscriptions', { method: 'POST', body: { contactId: Number(contactId), planName, amountMinor: Math.round(Number(amount) * 100), interval, currentPeriodEnd: periodEnd } }), 'Subscription created').then(() => { setContactId(''); setPlanName(''); setAmount(''); setPeriodEnd(''); })} disabled={busy || contactId === '' || planName.trim() === '' || amount === '' || periodEnd === ''}>Create</Button>
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold text-primary">All subscriptions</h2>
        {subs.length === 0 ? (
          <p className="text-sm text-secondary">No subscriptions yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-secondary">
              <tr><th className="py-2">Plan</th><th>Contact</th><th>Amount</th><th>Period ends</th><th>Status</th><th /></tr>
            </thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.id} className="border-t border-subtle">
                  <td className="py-2 text-primary">{s.planName}</td>
                  <td>{s.contactId}</td>
                  <td>{money(s.amountMinor)} / {s.interval}</td>
                  <td>{s.currentPeriodEnd}</td>
                  <td>{s.status}</td>
                  <td className="space-x-2 text-right">
                    {s.status === 'active' && <Button onClick={() => run(() => adminApi(`/admin/subscriptions/${s.id}/renew`, { method: 'POST' }), 'Renewal recorded')} disabled={busy}>Record renewal</Button>}
                    {s.status === 'active' && <Button onClick={() => run(() => adminApi(`/admin/subscriptions/${s.id}/cancel`, { method: 'POST' }), 'Subscription cancelled')} disabled={busy}>Cancel</Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </main>
  );
}
