'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Row = {
  landingPage: string;
  campaign: string;
  campaignName: string | null;
  attached: boolean;
  visits: number;
  enquiries: number;
  converted: number;
  visitToEnquiryPct: number | null;
  enquiryConversionPct: number | null;
};
type Campaign = { id: number; name: string; utmCampaign: string; landingPath: string | null };

const pct = (v: number | null) => (v === null ? '—' : `${v}%`);

/**
 * Visits, enquiries and conversions per landing page and campaign (blueprint section 15), with a form to attach a
 * campaign to a landing path. A visit is counted when the public site reports it, and an enquiry when the visitor
 * submits one from that page.
 */
export function LandingPageResults() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [path, setPath] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, c] = await Promise.all([
        adminApi<Row[]>('/admin/marketing/landing-pages'),
        adminApi<Campaign[]>('/admin/marketing/campaigns'),
      ]);
      setRows(r);
      setCampaigns(c);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function attach(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!campaignId) {
      setError('Choose a campaign.');
      return;
    }
    setBusy(true);
    try {
      await adminApi(`/admin/marketing/campaigns/${campaignId}/landing-path`, {
        method: 'PATCH',
        body: { landingPath: path.trim() === '' ? null : path.trim() },
      });
      setNotice(path.trim() === '' ? 'Campaign detached from its landing page.' : 'Campaign attached to its landing page.');
      setPath('');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  return (
    <Card className="space-y-5 p-5">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-primary">Landing pages</h2>
        <p className="text-sm text-secondary">
          Visits and enquiries for each page, grouped by campaign. Visits come from the public site. Enquiries are attributed to the campaign whose UTM values the visitor arrived with.
        </p>
      </div>

      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
      {notice && <p role="status" className="text-sm text-primary">{notice}</p>}

      {!rows && !error && <Loader2 className="animate-spin text-secondary" aria-label="Loading landing page results" />}
      {rows && rows.length === 0 && (
        <p className="text-sm text-secondary">No visits or enquiries from campaigns yet. Attach a campaign to a landing page below to start tracking.</p>
      )}
      {rows && rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">Visits and enquiries per landing page and campaign</caption>
            <thead className="border-b border-subtle text-secondary">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">Landing page</th>
                <th scope="col" className="py-2 pr-4 font-medium">Campaign</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Visits</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Enquiries</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Converted</th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">Visit to enquiry</th>
                <th scope="col" className="py-2 text-right font-medium">Enquiry to conversion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle">
              {rows.map((r) => (
                <tr key={`${r.landingPage}|${r.campaign}`}>
                  <td className="py-2 pr-4 font-medium text-primary">
                    {r.landingPage}
                    {r.attached && <span className="ml-2 text-xs font-normal text-secondary">attached</span>}
                  </td>
                  <td className="py-2 pr-4 text-secondary">{r.campaignName ? `${r.campaignName} (${r.campaign})` : r.campaign}</td>
                  <td className="py-2 pr-4 text-right text-primary">{r.visits}</td>
                  <td className="py-2 pr-4 text-right text-primary">{r.enquiries}</td>
                  <td className="py-2 pr-4 text-right text-primary">{r.converted}</td>
                  <td className="py-2 pr-4 text-right text-primary">{pct(r.visitToEnquiryPct)}</td>
                  <td className="py-2 text-right text-primary">{pct(r.enquiryConversionPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form onSubmit={attach} className="grid gap-3 border-t border-subtle pt-4 md:grid-cols-[1fr_1fr_auto] md:items-end" noValidate>
        <div className="space-y-1">
          <label htmlFor="attach-campaign" className="block text-sm font-medium text-primary">Campaign</label>
          <select
            id="attach-campaign"
            value={campaignId}
            onChange={(e) => {
              setCampaignId(e.target.value);
              const current = campaigns?.find((c) => String(c.id) === e.target.value);
              setPath(current?.landingPath ?? '');
            }}
            className="w-full rounded-lg border border-subtle bg-surface px-3 py-2 text-sm text-primary"
          >
            <option value="">Choose a campaign</option>
            {campaigns?.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.utmCampaign})</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="attach-path" className="block text-sm font-medium text-primary">Landing path</label>
          <Input id="attach-path" placeholder="/services/web-development" maxLength={300} value={path} onChange={(e) => setPath(e.target.value)} />
        </div>
        <Button type="submit" disabled={busy || !campaignId}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null} Save landing path
        </Button>
      </form>
      <p className="text-xs text-secondary">Leave the path empty to detach the campaign. Paths start with / and have no query string.</p>
    </Card>
  );
}
