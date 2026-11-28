'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Metric = 'leads_created' | 'tickets_opened' | 'tickets_resolved';
type Group = 'day' | 'month';

type SavedReport = {
  id: number;
  name: string;
  definition: { metric: Metric; group: Group; from: string; to: string; compare: boolean };
};

type RunResult = {
  id: number;
  name: string;
  metric: Metric;
  group: Group;
  from: string;
  to: string;
  buckets: { bucket: string; count: number }[];
  total: number;
  comparison: { from: string; to: string; total: number; changePercent: number | null } | null;
};

type Form = { name: string; metric: Metric; group: Group; from: string; to: string; compare: boolean };

const METRIC_LABEL: Record<Metric, string> = {
  leads_created: 'Leads created',
  tickets_opened: 'Tickets opened',
  tickets_resolved: 'Tickets resolved',
};

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (n: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return isoDay(d);
};

const emptyForm = (): Form => ({
  name: '',
  metric: 'leads_created',
  group: 'day',
  from: daysAgo(29),
  to: isoDay(new Date()),
  compare: true,
});

const selectClass = 'h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary focus:outline-none focus:ring-2 focus:ring-brand/40';

export default function ReportsPage() {
  const [reports, setReports] = useState<SavedReport[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState<Form>(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setReports(await adminApi<SavedReport[]>('/admin/reports'));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runReport = async (id: number) => {
    setActiveId(id);
    setRunning(true);
    setRunError('');
    setResult(null);
    try {
      setResult(await adminApi<RunResult>(`/admin/reports/${id}/run`));
    } catch (err) {
      setRunError(errorMessage(err));
    } finally {
      setRunning(false);
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (form.name.trim().length < 2) {
      setFormError('Give the report a name of at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      const created = await adminApi<SavedReport>('/admin/reports', { method: 'POST', body: { ...form, name: form.name.trim() } });
      setForm(emptyForm());
      await load();
      await runReport(created.id);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const maxCount = result ? Math.max(1, ...result.buckets.map((b) => b.count)) : 1;

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-primary">Custom reports</h1>
          <p className="text-secondary">Saved counts over a date range, grouped by day or month, with an optional comparison to the equal-length period before.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={load} aria-label="Refresh reports">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="space-y-8">
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-primary mb-4">New report</h2>
            <form onSubmit={save} className="grid gap-4" noValidate>
              <Input aria-label="Report name" placeholder="Report name" maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <div className="grid grid-cols-2 gap-4">
                <select aria-label="Metric" className={selectClass} value={form.metric} onChange={(e) => setForm({ ...form, metric: e.target.value as Metric })}>
                  {(Object.keys(METRIC_LABEL) as Metric[]).map((m) => (
                    <option key={m} value={m}>{METRIC_LABEL[m]}</option>
                  ))}
                </select>
                <select aria-label="Group by" className={selectClass} value={form.group} onChange={(e) => setForm({ ...form, group: e.target.value as Group })}>
                  <option value="day">By day (up to 366 days)</option>
                  <option value="month">By month (up to 2 years)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <label className="grid gap-1 text-sm text-secondary">
                  From
                  <Input type="date" aria-label="From date" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} />
                </label>
                <label className="grid gap-1 text-sm text-secondary">
                  To
                  <Input type="date" aria-label="To date" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} />
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm text-primary">
                <input type="checkbox" checked={form.compare} onChange={(e) => setForm({ ...form, compare: e.target.checked })} />
                Compare with the period before
              </label>
              {formError && <p role="alert" className="text-sm text-brand-danger">{formError}</p>}
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save and run
              </Button>
            </form>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-primary mb-4">Saved reports</h2>
            {loadError && <p role="alert" className="text-sm text-brand-danger">{loadError}</p>}
            {!reports && !loadError && <p className="text-secondary">Loading…</p>}
            {reports && reports.length === 0 && <p className="text-secondary">No reports yet. Save one to see it here.</p>}
            <ul className="divide-y divide-subtle">
              {reports?.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => runReport(r.id)}
                    className={`w-full text-left py-3 px-2 rounded-lg hover:bg-surface ${activeId === r.id ? 'bg-surface' : ''}`}
                  >
                    <span className="block font-medium text-primary">{r.name}</span>
                    <span className="block text-xs text-secondary">
                      {METRIC_LABEL[r.definition.metric]} · {r.definition.from} to {r.definition.to} · {r.definition.group === 'day' ? 'daily' : 'monthly'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <Card className="p-6 min-h-[320px]">
          {!activeId && <p className="text-secondary">Choose a saved report to see its results.</p>}
          {running && <p className="flex items-center gap-2 text-secondary"><Loader2 className="h-4 w-4 animate-spin" /> Running…</p>}
          {runError && <p role="alert" className="text-sm text-brand-danger">{runError}</p>}
          {result && !running && (
            <div>
              <h2 className="text-lg font-semibold text-primary">{result.name}</h2>
              <p className="text-sm text-secondary mb-6">
                {METRIC_LABEL[result.metric]} from {result.from} to {result.to}
              </p>

              <div className="grid grid-cols-2 gap-4 mb-6">
                <div className="rounded-xl border border-subtle p-4">
                  <p className="text-xs uppercase tracking-wide text-secondary">Total</p>
                  <p className="mt-1 text-2xl font-bold text-primary">{result.total}</p>
                </div>
                {result.comparison && (
                  <div className="rounded-xl border border-subtle p-4">
                    <p className="text-xs uppercase tracking-wide text-secondary">Previous period</p>
                    <p className="mt-1 text-2xl font-bold text-primary">{result.comparison.total}</p>
                    <p className="text-xs text-secondary">
                      {result.comparison.changePercent === null
                        ? 'No change figure (previous period is zero)'
                        : `${result.comparison.changePercent > 0 ? '+' : ''}${result.comparison.changePercent}% change`}
                    </p>
                  </div>
                )}
              </div>

              {result.buckets.length === 0 ? (
                <p className="text-secondary">No activity in this range.</p>
              ) : (
                <>
                  <ul className="space-y-2" aria-label="Results by period">
                    {result.buckets.map((b) => (
                      <li key={b.bucket} className="grid grid-cols-[7rem_1fr_3rem] items-center gap-3 text-sm">
                        <span className="text-secondary">{b.bucket}</span>
                        <span className="h-3 rounded-full bg-surface overflow-hidden">
                          <span className="block h-full rounded-full bg-brand-gradient" style={{ width: `${(b.count / maxCount) * 100}%` }} />
                        </span>
                        <span className="text-right font-medium text-primary">{b.count}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-xs text-secondary">Empty periods are not shown. Only periods with activity appear above.</p>
                </>
              )}
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}
