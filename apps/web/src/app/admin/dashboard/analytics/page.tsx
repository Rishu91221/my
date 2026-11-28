'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ColumnChart } from '@/components/charts/ColumnChart';
import { adminApi, downloadCsv, errorMessage, formatDate, formatInr } from '@/lib/admin-api';

type Overview = {
  generatedAt: string;
  kpis: {
    collectedThisMonthMinor: number;
    collectedLastMonthMinor: number;
    revenueChangePct: number | null;
    overdueReceivablesMinor: number;
    forecastMinor: number;
    winRatePct: number | null;
    leadConversionPct: number | null;
    slaBreachRatePct: number | null;
    csatAverage: number | null;
    overdueProjects: number;
  };
  revenue: { month: string; collectedMinor: number; refundedMinor: number; netMinor: number }[];
  invoiceAging: { bucket: string; count: number; outstandingMinor: number }[];
  leadFunnel: { total: number; converted: number; conversionPct: number | null; byStatus: { status: string; count: number }[] };
  pipeline: { stages: { stage: string; count: number; valueMinor: number; probability: number }[]; winRatePct: number | null; wonLast90Days: { count: number; valueMinor: number } };
  projects: { byStatus: { status: string; count: number }[]; overdue: number; awaitingApproval: number };
  support: {
    opened30Days: number;
    breached30Days: number;
    breachRatePct: number | null;
    csatAverage: number | null;
    csatResponses90Days: number;
    openByStatus: Record<string, number>;
    perWeek: { week: string; opened: number }[];
  };
  teamHours: { week: string; hours: number; people: number }[];
};

const AGING_LABEL: Record<string, string> = { not_due: 'Not yet due', '1_30': '1 to 30 days late', '31_60': '31 to 60 days late', '61_90': '61 to 90 days late', '90_plus': 'Over 90 days late' };
const STAGE_LABEL: Record<string, string> = { new: 'New', qualified: 'Qualified', proposal: 'Proposal', negotiation: 'Negotiation', won: 'Won', lost: 'Lost' };
const REPORTS: { key: 'revenue' | 'invoices' | 'pipeline' | 'tickets'; label: string }[] = [
  { key: 'revenue', label: 'Revenue by month' },
  { key: 'invoices', label: 'Open invoices' },
  { key: 'pipeline', label: 'Pipeline deals' },
  { key: 'tickets', label: 'Support tickets' },
];

const pct = (v: number | null) => (v === null ? '—' : `${v}%`);

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-5">
      <p className="text-xs uppercase tracking-wide text-secondary">{label}</p>
      <p className="mt-2 text-2xl font-bold text-primary">{value}</p>
      {hint && <p className="mt-1 text-xs text-secondary">{hint}</p>}
    </Card>
  );
}

/** A horizontal bar row. Width is relative to the largest value in the set, so the shape reads at a glance. */
function Bars({ rows, format }: { rows: { label: string; value: number; sub?: string }[]; format: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[7rem_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-secondary">{r.label}</span>
          <span className="h-3 overflow-hidden rounded-full bg-surface" aria-hidden="true">
            <span className="block h-full rounded-full bg-brand" style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="text-right text-primary">{format(r.value)}{r.sub ? <span className="text-xs text-secondary"> {r.sub}</span> : null}</span>
        </li>
      ))}
    </ul>
  );
}

export default function AnalyticsPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await adminApi<Overview>('/admin/analytics/overview'));
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function exportReport(name: string) {
    setExporting(name);
    setError('');
    try {
      const r = await adminApi<{ filename: string; csv: string }>(`/admin/analytics/report?name=${name}`);
      downloadCsv(r.filename, r.csv);
    } catch (err) {
      setError(errorMessage(err));
    }
    setExporting('');
  }

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-8 flex max-w-7xl flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft size={16} /> Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-primary">Executive overview</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {REPORTS.map((r) => (
            <Button key={r.key} variant="secondary" size="sm" disabled={exporting !== ''} onClick={() => exportReport(r.key)}>
              {exporting === r.key ? <Loader2 size={14} className="animate-spin" /> : null} {r.label} CSV
            </Button>
          ))}
          <Button variant="ghost" size="sm" onClick={load} disabled={loading} aria-label="Refresh"><RefreshCw size={16} /></Button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-8">
        {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}

        {loading && !data ? (
          <Loader2 className="mx-auto animate-spin text-secondary" aria-label="Loading overview" />
        ) : data ? (
          <>
            <p className="text-xs text-secondary">Updated {formatDate(data.generatedAt)}. Money is shown in rupees.</p>

            <section aria-labelledby="kpi-heading" className="space-y-3">
              <h2 id="kpi-heading" className="sr-only">Key numbers</h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                <Kpi label="Collected this month" value={formatInr(data.kpis.collectedThisMonthMinor)} hint={data.kpis.revenueChangePct === null ? 'No revenue last month to compare' : `${data.kpis.revenueChangePct > 0 ? '+' : ''}${data.kpis.revenueChangePct}% vs last month`} />
                <Kpi label="Overdue receivables" value={formatInr(data.kpis.overdueReceivablesMinor)} hint="Open invoices past their due date" />
                <Kpi label="Weighted forecast" value={formatInr(data.kpis.forecastMinor)} hint={`Win rate ${pct(data.kpis.winRatePct)}`} />
                <Kpi label="Lead conversion" value={pct(data.kpis.leadConversionPct)} hint={`${data.leadFunnel.converted} of ${data.leadFunnel.total} leads`} />
                <Kpi label="SLA breach rate" value={pct(data.kpis.slaBreachRatePct)} hint={`Last 30 days · CSAT ${data.kpis.csatAverage ?? '—'} of 5`} />
              </div>
            </section>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="space-y-4">
                <h2 className="text-lg font-semibold text-primary">Revenue, last 12 months</h2>
                <ColumnChart title="Net revenue by month, last 12 months" data={data.revenue.map((r) => ({ label: r.month, value: Math.max(0, r.netMinor) }))} format={(v) => formatInr(v)} />
              </Card>

              <Card className="space-y-4">
                <h2 className="text-lg font-semibold text-primary">Receivables aging</h2>
                <Bars rows={data.invoiceAging.map((b) => ({ label: AGING_LABEL[b.bucket] ?? b.bucket, value: b.outstandingMinor, sub: `(${b.count})` }))} format={(v) => formatInr(v)} />
              </Card>

              <Card className="space-y-4">
                <h2 className="text-lg font-semibold text-primary">Pipeline by stage</h2>
                <Bars rows={data.pipeline.stages.map((s) => ({ label: STAGE_LABEL[s.stage] ?? s.stage, value: s.valueMinor, sub: `(${s.count})` }))} format={(v) => formatInr(v)} />
                <p className="text-xs text-secondary">Won in the last 90 days: {data.pipeline.wonLast90Days.count} deals, {formatInr(data.pipeline.wonLast90Days.valueMinor)}.</p>
              </Card>

              <Card className="space-y-4">
                <h2 className="text-lg font-semibold text-primary">Lead funnel</h2>
                <Bars rows={data.leadFunnel.byStatus.map((s) => ({ label: s.status, value: s.count }))} format={(v) => String(v)} />
              </Card>

              <Card className="space-y-4">
                <h2 className="text-lg font-semibold text-primary">Support volume, last 8 weeks</h2>
                <Bars rows={data.support.perWeek.map((w) => ({ label: formatDate(w.week), value: w.opened }))} format={(v) => String(v)} />
                <p className="text-xs text-secondary">
                  Open now: {data.support.openByStatus.open ?? 0} new, {data.support.openByStatus.pending ?? 0} waiting on the customer.
                  {data.support.csatResponses90Days > 0 ? ` ${data.support.csatResponses90Days} survey answers in 90 days.` : ''}
                </p>
              </Card>

              <Card className="space-y-4">
                <h2 className="text-lg font-semibold text-primary">Team hours, last 8 weeks</h2>
                <ColumnChart title="Team hours per week, last 8 weeks" data={data.teamHours.map((w) => ({ label: formatDate(w.week), value: w.hours }))} format={(v) => `${v} h`} />
              </Card>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <Card className="space-y-2">
                <h2 className="text-lg font-semibold text-primary">Projects</h2>
                <ul className="text-sm text-secondary">
                  {data.projects.byStatus.map((p) => <li key={p.status}>{p.status}: {p.count}</li>)}
                  <li>Overdue: {data.projects.overdue}</li>
                  <li>Milestones awaiting client approval: {data.projects.awaitingApproval}</li>
                </ul>
              </Card>
              <Card className="space-y-2">
                <h2 className="text-lg font-semibold text-primary">Support SLA</h2>
                <ul className="text-sm text-secondary">
                  <li>Tickets opened, last 30 days: {data.support.opened30Days}</li>
                  <li>Missed resolution target: {data.support.breached30Days}</li>
                  <li>CSAT average: {data.support.csatAverage ?? 'no answers yet'}</li>
                </ul>
              </Card>
            </div>
          </>
        ) : null}
      </div>
    </main>
  );
}
