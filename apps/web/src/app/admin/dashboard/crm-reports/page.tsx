'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Forecast = { currency: string; pipeline: number; weighted: number; won: number; openCount: number };
type Lost = { reason: string; count: number; valueMinor: number; share: number };
type Segment = { industry: string; openCount: number; openValueMinor: number; wonCount: number; wonValueMinor: number };
type Report = { forecast: Forecast[]; lost: Lost[]; segments: Segment[] };
type UtmLine = { source: string; campaign: string; leads: number; converted: number; conversionRate: number; avgScore: number };
type ReferrerLine = { contactId: number; name: string; code: string; referredLeads: number };

/** Money is stored in minor units. Each figure is shown in its own currency; figures are never added across currencies. */
function money(minor: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(minor / 100);
  } catch {
    return `${(minor / 100).toLocaleString('en-IN')} ${currency}`;
  }
}

export default function CrmReports() {
  const [report, setReport] = useState<Report | null>(null);
  const [proposals, setProposals] = useState<Record<string, number> | null>(null);
  const [utm, setUtm] = useState<UtmLine[] | null>(null);
  const [referrers, setReferrers] = useState<ReferrerLine[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      adminApi<Report>('/admin/crm/analytics/report'),
      adminApi<Record<string, number>>('/admin/crm/analytics/proposals'),
      adminApi<UtmLine[]>('/admin/crm/analytics/utm'),
      adminApi<ReferrerLine[]>('/admin/crm/analytics/referrals'),
    ])
      .then(([r, p, u, ref]) => {
        setReport(r);
        setProposals(p);
        setUtm(u);
        setReferrers(ref);
      })
      .catch((e) => setError(errorMessage(e)));
  }, []);

  if (error) return <main className="container-page py-12"><p role="alert" className="text-brand-danger">{error}</p></main>;
  if (!report || !proposals || !utm || !referrers) return <main className="container-page py-12"><Loader2 className="h-5 w-5 animate-spin text-muted" aria-label="Loading reports" /></main>;

  const th = 'py-2 pr-4 text-left font-semibold text-muted';
  const td = 'py-2 pr-4 text-secondary';

  return (
    <main className="container-page space-y-10 py-12">
      <div>
        <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
        </Link>
        <h1 className="mt-2 text-h2">CRM reports</h1>
        <p className="text-secondary">Forecast, lost deals, customer segments and proposal status. Figures are per currency.</p>
      </div>

      <Card className="space-y-4 p-6">
        <h2 className="font-semibold text-primary">Sales forecast</h2>
        <p className="text-sm text-muted">Weighted pipeline uses the probability of each stage: new 10%, qualified 25%, proposal 50%, negotiation 75%.</p>
        {report.forecast.length === 0 ? <p className="text-secondary">No opportunities yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th className={th}>Currency</th><th className={th}>Open deals</th><th className={th}>Open pipeline</th><th className={th}>Weighted forecast</th><th className={th}>Won</th></tr></thead>
              <tbody>
                {report.forecast.map((f) => (
                  <tr key={f.currency} className="border-t border-subtle">
                    <td className={td}>{f.currency}</td>
                    <td className={td}>{f.openCount}</td>
                    <td className={td}>{money(f.pipeline, f.currency)}</td>
                    <td className={td}>{money(f.weighted, f.currency)}</td>
                    <td className={td}>{money(f.won, f.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="space-y-4 p-6">
        <h2 className="font-semibold text-primary">Lost opportunities</h2>
        {report.lost.length === 0 ? <p className="text-secondary">No lost deals recorded.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th className={th}>Reason</th><th className={th}>Deals</th><th className={th}>Value</th><th className={th}>Share</th></tr></thead>
              <tbody>
                {report.lost.map((l) => (
                  <tr key={l.reason} className="border-t border-subtle">
                    <td className={td}>{l.reason}</td>
                    <td className={td}>{l.count}</td>
                    <td className={td}>{money(l.valueMinor, 'INR')}</td>
                    <td className={td}>{Math.round(l.share * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="space-y-4 p-6">
        <h2 className="font-semibold text-primary">Customer segments by industry</h2>
        {report.segments.length === 0 ? <p className="text-secondary">No customers yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th className={th}>Industry</th><th className={th}>Open deals</th><th className={th}>Open value</th><th className={th}>Won deals</th><th className={th}>Won value</th></tr></thead>
              <tbody>
                {report.segments.map((s) => (
                  <tr key={s.industry} className="border-t border-subtle">
                    <td className={td}>{s.industry}</td>
                    <td className={td}>{s.openCount}</td>
                    <td className={td}>{money(s.openValueMinor, 'INR')}</td>
                    <td className={td}>{s.wonCount}</td>
                    <td className={td}>{money(s.wonValueMinor, 'INR')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="space-y-4 p-6">
        <h2 className="font-semibold text-primary">Lead sources and campaigns</h2>
        <p className="text-sm text-muted">Leads grouped by the UTM source and campaign they arrived with. Leads from direct visits show as (none).</p>
        {utm.length === 0 ? <p className="text-secondary">No leads yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th className={th}>Source</th><th className={th}>Campaign</th><th className={th}>Leads</th><th className={th}>Converted</th><th className={th}>Conversion</th><th className={th}>Avg score</th></tr></thead>
              <tbody>
                {utm.map((l) => (
                  <tr key={`${l.source}|${l.campaign}`} className="border-t border-subtle">
                    <td className={td}>{l.source}</td>
                    <td className={td}>{l.campaign}</td>
                    <td className={td}>{l.leads}</td>
                    <td className={td}>{l.converted}</td>
                    <td className={td}>{l.conversionRate}%</td>
                    <td className={td}>{l.avgScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="space-y-4 p-6">
        <h2 className="font-semibold text-primary">Referrals</h2>
        <p className="text-sm text-muted">Each contact has a referral code. Anyone who arrives with ?ref=CODE on the site is counted here against that contact.</p>
        {referrers.length === 0 ? <p className="text-secondary">No contacts yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th className={th}>Contact</th><th className={th}>Referral code</th><th className={th}>Referred leads</th></tr></thead>
              <tbody>
                {referrers.map((r) => (
                  <tr key={r.contactId} className="border-t border-subtle">
                    <td className={td}>{r.name}</td>
                    <td className={`${td} font-mono`}>{r.code}</td>
                    <td className={td}>{r.referredLeads}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="space-y-4 p-6">
        <h2 className="font-semibold text-primary">Proposals on open deals</h2>
        {Object.keys(proposals).length === 0 ? <p className="text-secondary">No proposals on open deals.</p> : (
          <ul className="flex flex-wrap gap-4">
            {Object.entries(proposals).map(([status, count]) => (
              <li key={status} className="rounded-xl border border-subtle px-4 py-3 text-sm">
                <span className="font-semibold text-primary">{count}</span> <span className="text-secondary">{status}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}
