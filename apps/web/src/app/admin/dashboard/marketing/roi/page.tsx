'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { adminApi, errorMessage } from '@/lib/admin-api';

const CHANNELS = ['email', 'sms', 'whatsapp'] as const;
type Channel = (typeof CHANNELS)[number];
type Row = { channel: string; revenueMinor: number; spendMinor: number; netMinor: number; roiPct: number | null };

const currentMonth = () => new Date().toISOString().slice(0, 7);
const yearStart = () => `${new Date().getUTCFullYear()}-01`;
const money = (minor: number) => (minor / 100).toLocaleString(undefined, { style: 'currency', currency: 'USD' });

export default function ChannelRoiPage() {
  const [channel, setChannel] = useState<Channel>('email');
  const [period, setPeriod] = useState(currentMonth());
  const [spend, setSpend] = useState('');
  const [from, setFrom] = useState(yearStart());
  const [to, setTo] = useState(currentMonth());
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setRows(await adminApi<Row[]>(`/admin/marketing/roi?from=${from}&to=${to}`));
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [from, to]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    const s = Number(spend);
    if (!Number.isFinite(s) || s < 0) {
      setError('Spend must be an amount of 0 or more');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminApi('/admin/marketing/channel-performance', { method: 'PUT', body: { channel, period, spendMinor: Math.round(s * 100) } });
      setNotice('Spend saved');
      setSpend('');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <h1 className="text-3xl font-semibold text-primary">Return on spend by channel</h1>
      <p className="text-secondary">
        Spend is entered by hand. Revenue comes from accepted quotes, credited to the channel of the contact&apos;s first lead. Quotes for contacts with no linked lead show as unattributed. ROI is (revenue minus spend) divided by spend.
      </p>

      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
      {notice && <p role="status" className="text-sm text-primary">{notice}</p>}

      <Card className="space-y-3 p-4">
        <h2 className="font-semibold text-primary">Record spend for a month</h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-secondary">Channel
            <select aria-label="Channel" value={channel} onChange={(e) => setChannel(e.target.value as Channel)} className="mt-1 block h-9 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary">
              {CHANNELS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="text-xs text-secondary">Month
            <input type="month" aria-label="Month" value={period} onChange={(e) => setPeriod(e.target.value)} className="mt-1 block h-9 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
          </label>
          <label className="text-xs text-secondary">Spend
            <input type="number" min={0} step="0.01" aria-label="Spend" value={spend} onChange={(e) => setSpend(e.target.value)} className="mt-1 block h-9 w-32 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
          </label>
          <Button onClick={save} disabled={busy || spend === ''}>Save spend</Button>
        </div>
      </Card>

      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-end gap-2">
          <h2 className="mr-auto font-semibold text-primary">ROI between months</h2>
          <label className="text-xs text-secondary">From
            <input type="month" aria-label="From month" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 block h-9 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
          </label>
          <label className="text-xs text-secondary">To
            <input type="month" aria-label="To month" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 block h-9 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
          </label>
        </div>
        {rows.length === 0 ? (
          <p className="text-sm text-secondary">No spend or accepted quotes in this range.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="text-secondary">
              <tr><th className="py-2">Channel</th><th>Spend</th><th>Revenue</th><th>Net</th><th>ROI</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.channel} className="border-t border-subtle">
                  <td className="py-2 text-primary">{r.channel}</td>
                  <td>{money(r.spendMinor)}</td>
                  <td>{money(r.revenueMinor)}</td>
                  <td>{money(r.netMinor)}</td>
                  <td>{r.roiPct === null ? 'No spend' : `${r.roiPct}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </main>
  );
}
