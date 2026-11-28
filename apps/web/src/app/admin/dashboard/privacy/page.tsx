'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, ApiError, errorMessage, formatDate } from '@/lib/admin-api';

type RequestRow = { id: number; kind: 'export' | 'erase'; status: 'open' | 'completed' | 'rejected'; email: string | null; contactId: number | null; handledBy: string | null; handledAt: string | null; createdAt: string };
type Plan = { area: string; action: 'replaced' | 'cleared' | 'kept'; reason: string }[];
type Found = { id: number; name: string } | null;
type Msg = { tone: 'ok' | 'error'; text: string } | null;

const ACTION_LABEL: Record<Plan[number]['action'], string> = { replaced: 'Replaced', cleared: 'Cleared', kept: 'Kept' };

/** Downloads the export with the session cookie. adminApi reads JSON, so the file path is separate. */
async function downloadExport(contactId: number) {
  const res = await fetch(`/api/v1/admin/privacy/contacts/${contactId}/export`, { cache: 'no-store' });
  if (res.status === 401) {
    window.location.href = '/admin';
    throw new ApiError('Your session has expired. Please log in again.');
  }
  if (!res.ok) throw new ApiError('The export could not be made.');
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `contact-${contactId}.json`;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function PrivacyPage() {
  const [requests, setRequests] = useState<RequestRow[] | null>(null);
  const [plan, setPlan] = useState<Plan>([]);
  const [email, setEmail] = useState('');
  const [found, setFound] = useState<Found | undefined>(undefined);
  const [totp, setTotp] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [rows, steps] = await Promise.all([adminApi<RequestRow[]>('/admin/privacy/requests'), adminApi<Plan>('/admin/privacy/plan')]);
      setRequests(rows);
      setPlan(steps);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const lookup = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      setFound(await adminApi<Found>(`/admin/privacy/contacts?email=${encodeURIComponent(email.trim())}`));
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const doExport = async () => {
    if (!found) return;
    setMsg(null);
    setBusy(true);
    try {
      await downloadExport(found.id);
      setMsg({ tone: 'ok', text: 'Export downloaded. The export is recorded in the audit log.' });
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const doErase = async (e: FormEvent) => {
    e.preventDefault();
    if (!found) return;
    setMsg(null);
    setBusy(true);
    try {
      const res = await adminApi<{ erased: Record<string, number | boolean> }>(`/admin/privacy/contacts/${found.id}/erase`, {
        method: 'POST',
        body: { totpCode: totp, confirm },
      });
      setMsg({ tone: 'ok', text: `Erased. Changed: ${Object.entries(res.erased).map(([k, v]) => `${k} ${v === true ? '' : v}`.trim()).join(', ')}.` });
      setFound(null);
      setTotp('');
      setConfirm('');
      load();
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const close = async (id: number, status: 'completed' | 'rejected') => {
    setMsg(null);
    try {
      await adminApi(`/admin/privacy/requests/${id}/close`, { method: 'POST', body: { status } });
      load();
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    }
  };

  return (
    <div className="container-page py-12 space-y-8">
      <div>
        <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
        </Link>
        <h1 className="mt-2 text-3xl font-semibold text-primary">Personal data requests</h1>
        <p className="text-secondary">Export or erase a person&apos;s data. Every export and erase is recorded in the audit log.</p>
      </div>

      {msg && <p role={msg.tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border p-4 ${msg.tone === 'error' ? 'border-red-300 bg-red-50 text-red-700' : 'border-emerald-300 bg-emerald-50 text-emerald-800'}`}>{msg.text}</p>}
      {loadError && <p role="alert" className="text-red-700">{loadError}</p>}

      <section aria-labelledby="requests-heading" className="space-y-4">
        <h2 id="requests-heading" className="text-xl font-semibold text-primary">Requests</h2>
        {requests === null && !loadError && <p className="text-secondary">Loading…</p>}
        {requests && requests.length === 0 && <p className="text-secondary">No requests yet.</p>}
        {requests && requests.length > 0 && (
          <div className="overflow-x-auto rounded-2xl border border-subtle">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Personal data requests, newest first</caption>
              <thead className="bg-surface text-secondary">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Received</th>
                  <th scope="col" className="px-4 py-3 font-medium">Request</th>
                  <th scope="col" className="px-4 py-3 font-medium">Email</th>
                  <th scope="col" className="px-4 py-3 font-medium">Matched</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id} className="border-t border-subtle">
                    <td className="px-4 py-3 text-secondary">{formatDate(r.createdAt)}</td>
                    <td className="px-4 py-3">{r.kind === 'export' ? 'Copy of data' : 'Erasure'}</td>
                    <td className="px-4 py-3">{r.email ?? '—'}</td>
                    <td className="px-4 py-3">{r.contactId ? `Contact ${r.contactId}` : 'No match'}</td>
                    <td className="px-4 py-3"><Badge>{r.status}</Badge></td>
                    <td className="px-4 py-3">
                      {r.status === 'open' && (
                        <div className="flex gap-2">
                          <Button size="sm" variant="secondary" onClick={() => close(r.id, 'completed')}>Mark done</Button>
                          <Button size="sm" variant="ghost" onClick={() => close(r.id, 'rejected')}>Reject</Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="lookup-heading" className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <h2 id="lookup-heading" className="text-xl font-semibold text-primary">Find a person</h2>
          <form onSubmit={lookup} className="flex gap-2">
            <label htmlFor="pd-email" className="sr-only">Email address</label>
            <Input id="pd-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" required />
            <Button type="submit" disabled={busy}>Find</Button>
          </form>
          {found === null && <p className="text-secondary">No contact has this email address.</p>}
          {found && (
            <div className="space-y-3">
              <p className="text-primary">Contact {found.id}: {found.name}</p>
              <Button variant="secondary" onClick={doExport} disabled={busy}>Download copy of data (JSON)</Button>
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <h2 className="text-xl font-semibold text-primary">Erase this person</h2>
          <p className="text-sm text-secondary">Erasure cannot be undone. It needs a fresh 2FA code and the word ERASE.</p>
          <ul className="space-y-2 text-sm">
            {plan.map((p) => (
              <li key={p.area} className="flex gap-2">
                <Badge>{ACTION_LABEL[p.action]}</Badge>
                <span><span className="text-primary">{p.area}.</span> <span className="text-secondary">{p.reason}</span></span>
              </li>
            ))}
          </ul>
          {found ? (
            <form onSubmit={doErase} className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="pd-totp" className="text-sm font-medium text-primary">2FA code</label>
                <Input id="pd-totp" inputMode="numeric" autoComplete="one-time-code" value={totp} onChange={(e) => setTotp(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <label htmlFor="pd-confirm" className="text-sm font-medium text-primary">Type ERASE to confirm</label>
                <Input id="pd-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
              </div>
              <Button type="submit" variant="ghost" disabled={busy || confirm !== 'ERASE' || !totp}>Erase contact {found.id}</Button>
            </form>
          ) : (
            <p className="text-sm text-secondary">Find a person first.</p>
          )}
        </Card>
      </section>
    </div>
  );
}
