'use client';

import { Fragment, useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronDown, ChevronUp, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage } from '@/lib/admin-api';
import { ExecutiveInsights } from '@/components/executive/ExecutiveInsights';

type WidgetId = 'alerts' | 'objectives' | 'kpis';
type Layout = { order: WidgetId[]; hidden: WidgetId[] };
type Alert = { id: string; severity: 'critical' | 'warning' | 'info'; title: string; detail: string };
type Metric =
  | 'collectedThisMonthMinor' | 'forecastMinor' | 'winRatePct' | 'leadConversionPct'
  | 'slaBreachRatePct' | 'csatAverage' | 'overdueProjects' | 'overdueReceivablesMinor';
type Objective = {
  id: number; title: string; metric: Metric; target: number; periodEnd: string;
  current: number | null; status: 'met' | 'in_progress' | 'missed' | 'no_data'; progressPct: number;
};
type Kpis = Record<string, number | null | undefined>;

const WIDGET_LABELS: Record<WidgetId, string> = { alerts: 'Alerts', objectives: 'Objectives', kpis: 'Key figures' };

const METRICS: { value: Metric; label: string; money: boolean; lowerIsBetter: boolean }[] = [
  { value: 'collectedThisMonthMinor', label: 'Collected this month (₹)', money: true, lowerIsBetter: false },
  { value: 'forecastMinor', label: 'Pipeline forecast (₹)', money: true, lowerIsBetter: false },
  { value: 'winRatePct', label: 'Win rate (%)', money: false, lowerIsBetter: false },
  { value: 'leadConversionPct', label: 'Lead conversion (%)', money: false, lowerIsBetter: false },
  { value: 'slaBreachRatePct', label: 'SLA breach rate (%)', money: false, lowerIsBetter: true },
  { value: 'csatAverage', label: 'Customer satisfaction (1 to 5)', money: false, lowerIsBetter: false },
  { value: 'overdueProjects', label: 'Overdue projects', money: false, lowerIsBetter: true },
  { value: 'overdueReceivablesMinor', label: 'Overdue receivables (₹)', money: true, lowerIsBetter: true },
];
const metricInfo = (m: Metric) => METRICS.find((x) => x.value === m)!;

const inr = (minor: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(minor / 100);

function formatMetric(metric: Metric, value: number | null | undefined): string {
  if (value === null || value === undefined) return 'No data';
  const info = metricInfo(metric);
  if (info.money) return inr(value);
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

const SEVERITY_CLASS: Record<Alert['severity'], string> = {
  critical: 'text-brand-danger',
  warning: 'text-primary',
  info: 'text-secondary',
};

const STATUS_LABEL: Record<Objective['status'], string> = {
  met: 'Met',
  in_progress: 'In progress',
  missed: 'Missed',
  no_data: 'No data yet',
};

export default function ExecutivePage() {
  const [layout, setLayout] = useState<Layout | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [objectives, setObjectives] = useState<Objective[]>([]);
  const [kpis, setKpis] = useState<Kpis>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [customising, setCustomising] = useState(false);
  const [form, setForm] = useState({ title: '', metric: 'winRatePct' as Metric, target: '', periodEnd: '' });

  const load = useCallback(async () => {
    try {
      const [l, a, o, ov] = await Promise.all([
        adminApi<Layout>('/admin/executive/layout'),
        adminApi<Alert[]>('/admin/executive/alerts'),
        adminApi<Objective[]>('/admin/executive/objectives'),
        adminApi<{ kpis: Kpis }>('/admin/analytics/overview'),
      ]);
      setLayout(l);
      setAlerts(a);
      setObjectives(o);
      setKpis(ov.kpis);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveLayout(next: Layout) {
    setBusy(true);
    setError(null);
    try {
      const saved = await adminApi<Layout>('/admin/executive/layout', { method: 'PUT', body: next });
      setLayout(saved);
      setNotice('Dashboard layout saved for your account');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function move(id: WidgetId, delta: number) {
    if (!layout) return;
    const i = layout.order.indexOf(id);
    const j = i + delta;
    if (j < 0 || j >= layout.order.length) return;
    const order = [...layout.order];
    [order[i], order[j]] = [order[j], order[i]];
    void saveLayout({ ...layout, order });
  }

  function toggle(id: WidgetId) {
    if (!layout) return;
    const hidden = layout.hidden.includes(id) ? layout.hidden.filter((x) => x !== id) : [...layout.hidden, id];
    void saveLayout({ ...layout, hidden });
  }

  async function createObjective(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const info = metricInfo(form.metric);
      const target = Number(form.target) * (info.money ? 100 : 1);
      await adminApi('/admin/executive/objectives', {
        method: 'POST',
        body: { title: form.title, metric: form.metric, target, periodEnd: form.periodEnd },
      });
      setForm({ title: '', metric: form.metric, target: '', periodEnd: '' });
      setNotice('Objective added');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function archiveObjective(id: number) {
    setBusy(true);
    setError(null);
    try {
      await adminApi(`/admin/executive/objectives/${id}/archive`, { method: 'POST' });
      setNotice('Objective archived');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const visible = layout ? layout.order.filter((id) => !layout.hidden.includes(id)) : [];

  function renderWidget(id: WidgetId) {
    if (id === 'alerts') {
      return (
        <section aria-labelledby="alerts-heading" className="space-y-3">
          <h2 id="alerts-heading" className="text-lg font-semibold text-primary">Alerts</h2>
          {alerts.length === 0 && <p className="text-sm text-secondary">Nothing needs attention right now.</p>}
          <ul className="space-y-2">
            {alerts.map((a) => (
              <li key={a.id}>
                <Card className="p-4">
                  <p className={`font-medium ${SEVERITY_CLASS[a.severity]}`}>
                    {a.title} <span className="ml-2 text-xs uppercase tracking-wide text-secondary">{a.severity}</span>
                  </p>
                  <p className="text-sm text-secondary">{a.detail}</p>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      );
    }

    if (id === 'kpis') {
      const tiles: Metric[] = ['collectedThisMonthMinor', 'forecastMinor', 'winRatePct', 'leadConversionPct', 'slaBreachRatePct', 'csatAverage', 'overdueProjects', 'overdueReceivablesMinor'];
      return (
        <section aria-labelledby="kpi-heading" className="space-y-3">
          <h2 id="kpi-heading" className="text-lg font-semibold text-primary">Key figures</h2>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {tiles.map((m) => (
              <Card key={m} className="p-4">
                <dt className="text-xs text-secondary">{metricInfo(m).label}</dt>
                <dd className="mt-1 text-xl font-semibold text-primary">{formatMetric(m, kpis[m] as number | null | undefined)}</dd>
              </Card>
            ))}
          </dl>
        </section>
      );
    }

    return (
      <section aria-labelledby="objectives-heading" className="space-y-4">
        <h2 id="objectives-heading" className="text-lg font-semibold text-primary">Strategic objectives</h2>
        {objectives.length === 0 && <p className="text-sm text-secondary">No objectives yet. Add one below.</p>}
        <ul className="space-y-3">
          {objectives.map((o) => (
            <li key={o.id}>
              <Card className="space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-primary">{o.title}</p>
                    <p className="text-xs text-secondary">
                      {metricInfo(o.metric).label} · {metricInfo(o.metric).lowerIsBetter ? 'stay at or under' : 'reach'} {formatMetric(o.metric, o.target)} by{' '}
                      {new Date(o.periodEnd).toLocaleDateString('en-IN')}
                    </p>
                  </div>
                  <Badge>{STATUS_LABEL[o.status]}</Badge>
                </div>
                <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={o.progressPct} aria-label={`Progress for ${o.title}`} className="h-2 w-full overflow-hidden rounded-full bg-surface">
                  <div className="h-2 rounded-full bg-primary" style={{ width: `${o.progressPct}%` }} />
                </div>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-secondary">Now: {formatMetric(o.metric, o.current)}</p>
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => archiveObjective(o.id)}>Archive</Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>

        <form onSubmit={createObjective} className="grid gap-3 md:grid-cols-5" aria-label="Add an objective">
          <Input aria-label="Objective title" placeholder="Objective, e.g. Lift win rate" maxLength={120} required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <select aria-label="Metric" className="h-10 rounded-lg border border-subtle bg-base/70 px-2 text-sm text-primary" value={form.metric} onChange={(e) => setForm({ ...form, metric: e.target.value as Metric })}>
            {METRICS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
          <Input aria-label="Target" type="number" min={0} step="any" placeholder="Target" required value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} />
          <Input aria-label="Period end" type="date" required value={form.periodEnd} onChange={(e) => setForm({ ...form, periodEnd: e.target.value })} />
          <Button type="submit" size="sm" disabled={busy}>Add objective</Button>
        </form>
      </section>
    );
  }

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-8 flex max-w-7xl flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft size={16} /> Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-primary">Executive</h1>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setCustomising((v) => !v)} aria-expanded={customising}>
          {customising ? 'Done' : 'Customise layout'}
        </Button>
      </header>

      <div className="mx-auto max-w-7xl space-y-8">
        {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-primary">{notice}</p>}

        {!layout ? (
          <Loader2 className="animate-spin text-secondary" aria-label="Loading executive dashboard" />
        ) : (
          <>
            <ExecutiveInsights />

            {customising && (
              <Card className="space-y-3 p-4" aria-label="Layout settings">
                <p className="text-sm text-secondary">Choose what shows and in what order. Only you see these settings.</p>
                <ul className="space-y-2">
                  {layout.order.map((id, index) => {
                    const hidden = layout.hidden.includes(id);
                    return (
                      <li key={id} className="flex items-center justify-between gap-3">
                        <span className={hidden ? 'text-secondary line-through' : 'text-primary'}>{WIDGET_LABELS[id]}</span>
                        <div className="flex gap-1">
                          <Button size="sm" variant="ghost" aria-label={`Move ${WIDGET_LABELS[id]} up`} disabled={busy || index === 0} onClick={() => move(id, -1)}><ChevronUp size={16} /></Button>
                          <Button size="sm" variant="ghost" aria-label={`Move ${WIDGET_LABELS[id]} down`} disabled={busy || index === layout.order.length - 1} onClick={() => move(id, 1)}><ChevronDown size={16} /></Button>
                          <Button size="sm" variant="ghost" aria-label={hidden ? `Show ${WIDGET_LABELS[id]}` : `Hide ${WIDGET_LABELS[id]}`} disabled={busy} onClick={() => toggle(id)}>
                            {hidden ? <EyeOff size={16} /> : <Eye size={16} />}
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}
            {visible.map((id) => <Fragment key={id}>{renderWidget(id)}</Fragment>)}
            {visible.length === 0 && <p className="text-sm text-secondary">Every section is hidden. Use Customise layout to show one.</p>}
          </>
        )}
      </div>
    </main>
  );
}
