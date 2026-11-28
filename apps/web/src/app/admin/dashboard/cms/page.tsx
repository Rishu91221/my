'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';

type Revision = {
  id: number;
  key: string;
  revisionNo: number;
  data: unknown;
  status: 'draft' | 'scheduled' | 'published' | 'superseded';
  scheduledAt: string | null;
  authoredBy: string;
  publishedBy: string | null;
  publishedAt: string | null;
  createdAt: string;
};

const selectClass = 'h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary focus:outline-none focus:ring-2 focus:ring-brand/40';

/**
 * Revision history for each public content key. Drafts and copies need no code. Scheduling and
 * publishing change the live site, so they need a fresh 2FA code. A superseded or published
 * revision can be copied back to a draft; history is never overwritten.
 */
export default function CmsRevisionsPage() {
  const [keys, setKeys] = useState<string[]>([]);
  const [key, setKey] = useState('');
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [totp, setTotp] = useState('');
  const [when, setWhen] = useState('');
  const [busy, setBusy] = useState(false);
  const [openPreview, setOpenPreview] = useState<number | null>(null);

  const flash = (tone: 'ok' | 'error', text: string) => setMessage({ tone, text });

  useEffect(() => {
    adminApi<string[]>('/admin/cms/keys')
      .then((list) => {
        setKeys(list);
        setKey(list[0] ?? '');
      })
      .catch((err) => setLoadError(errorMessage(err)));
  }, []);

  const load = useCallback(async () => {
    if (!key) return;
    setLoadError('');
    try {
      setRevisions(await adminApi<Revision[]>(`/admin/cms/${encodeURIComponent(key)}/revisions`));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [key]);

  useEffect(() => {
    load();
  }, [load]);

  const code = (): string | null => {
    const value = totp.trim();
    if (!/^\d{6}$/.test(value)) {
      flash('error', 'Enter your 6-digit 2FA code first. Publishing and scheduling need it.');
      return null;
    }
    return value;
  };

  const copyToDraft = async (rev: Revision) => {
    setBusy(true);
    try {
      await adminApi(`/admin/cms/revisions/${rev.id}/copy-to-draft`, { method: 'POST' });
      flash('ok', `Revision ${rev.revisionNo} copied to a new draft. Nothing went live.`);
      await load();
    } catch (err) {
      flash('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const publish = async (rev: Revision) => {
    const value = code();
    if (!value) return;
    setBusy(true);
    try {
      const result = await adminApi<{ revisionNo: number; changed: string[] }>(`/admin/cms/revisions/${rev.id}/publish`, { method: 'POST', body: { totpCode: value } });
      flash('ok', `Revision ${result.revisionNo} is live.${result.changed.length ? ` Changed: ${result.changed.join(', ')}.` : ' No top-level fields changed.'}`);
      setTotp('');
      await load();
    } catch (err) {
      flash('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const schedule = async (rev: Revision) => {
    const value = code();
    if (!value) return;
    if (!when) return flash('error', 'Pick a date and time to schedule.');
    setBusy(true);
    try {
      await adminApi(`/admin/cms/revisions/${rev.id}/schedule`, { method: 'POST', body: { at: new Date(when).toISOString(), totpCode: value } });
      flash('ok', `Revision ${rev.revisionNo} is scheduled.`);
      setTotp('');
      setWhen('');
      await load();
    } catch (err) {
      flash('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-page py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-subtle pb-4">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-primary/80 hover:text-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back to dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold">CMS revisions</h1>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-56">
            <label htmlFor="cms-key" className="text-sm text-primary/80">Content</label>
            <select id="cms-key" className={selectClass} value={key} onChange={(e) => setKey(e.target.value)}>
              {keys.map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </div>
          <div className="w-40">
            <Input aria-label="2FA code for publishing" placeholder="2FA code" inputMode="numeric" maxLength={6} value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))} />
          </div>
        </div>
      </div>

      {message && (
        <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${message.tone === 'ok' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-red-300 bg-red-50 text-red-900'}`}>
          {message.text}
        </div>
      )}
      {loadError && <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">{loadError}</div>}

      <Card className="p-6">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="cms-when" className="text-sm text-primary/80">Schedule the selected revision for</label>
            <Input id="cms-when" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </div>
          <p className="text-xs text-primary/70 pb-3">Scheduled publishing runs in the background worker and needs a time in the future, up to a year ahead.</p>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-subtle text-primary/80">
                <th className="py-2 pr-3">Rev</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Author</th>
                <th className="py-2 pr-3">When</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {revisions.map((rev) => {
                const live = rev.status === 'published';
                const canPublishNow = rev.status === 'draft' || rev.status === 'scheduled';
                return (
                  <tr key={rev.id} className="border-b border-subtle/60 align-top">
                    <td className="py-2 pr-3 font-mono">{rev.revisionNo}</td>
                    <td className="py-2 pr-3">
                      <Badge>{rev.status}</Badge>
                      {rev.scheduledAt && <div className="mt-1 text-xs text-primary/70">at {formatDate(rev.scheduledAt)}</div>}
                    </td>
                    <td className="py-2 pr-3">{rev.authoredBy}</td>
                    <td className="py-2 pr-3 text-primary/80">{formatDate(rev.publishedAt ?? rev.createdAt)}</td>
                    <td className="py-2 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        {canPublishNow && <Button size="sm" disabled={busy} onClick={() => publish(rev)}>Publish now</Button>}
                        {canPublishNow && <Button size="sm" variant="secondary" disabled={busy} onClick={() => schedule(rev)}>Schedule</Button>}
                        {!live && rev.status !== 'draft' && <Button size="sm" variant="secondary" disabled={busy} onClick={() => copyToDraft(rev)}>Copy to draft</Button>}
                        <Button size="sm" variant="secondary" onClick={() => setOpenPreview(openPreview === rev.id ? null : rev.id)}>
                          {openPreview === rev.id ? 'Hide content' : 'View content'}
                        </Button>
                      </div>
                      {openPreview === rev.id && (
                        <pre className="max-h-72 overflow-auto rounded-lg bg-surface p-3 text-xs text-primary">{JSON.stringify(rev.data, null, 2)}</pre>
                      )}
                    </td>
                  </tr>
                );
              })}
              {revisions.length === 0 && (
                <tr><td colSpan={5} className="py-6 text-center text-primary/80">No revisions for this content yet. Edit it on the dashboard to create the first draft.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
