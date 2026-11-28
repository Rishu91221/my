'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, downloadCsv, errorMessage, formatDate } from '@/lib/admin-api';
import { diffAuditValues } from '@/lib/audit-diff';

type Session = { id: string; current: boolean; device: string; ip: string | null; createdAt: string; lastSeenAt: string; expiresAt: string };
type AuditEvent = {
  id: number;
  actorUsername: string | null;
  action: string;
  ipAddress: string | null;
  createdAt: string;
  before?: unknown;
  after?: unknown;
};
type AuditPage = { events: AuditEvent[]; nextBefore: number | null };

const emptyFilter = { q: '', actor: '', from: '', to: '' };

export default function SecurityPage() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [openEventId, setOpenEventId] = useState<number | null>(null);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [filter, setFilter] = useState(emptyFilter);
  const [loadingAudit, setLoadingAudit] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [totp, setTotp] = useState('');

  const loadSessions = useCallback(async () => {
    try {
      setSessions(await adminApi<Session[]>('/admin/security/sessions'));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  const buildQuery = (f: typeof emptyFilter, before?: number | null) => {
    const p = new URLSearchParams();
    if (f.q.trim()) p.set('q', f.q.trim());
    if (f.actor.trim()) p.set('actor', f.actor.trim());
    if (f.from) p.set('from', f.from);
    if (f.to) p.set('to', f.to);
    if (before) p.set('before', String(before));
    return p.toString();
  };

  const loadAudit = useCallback(async (f: typeof emptyFilter) => {
    setLoadingAudit(true);
    try {
      const page = await adminApi<AuditPage>(`/admin/security/audit?${buildQuery(f)}`);
      setEvents(page.events);
      setNextBefore(page.nextBefore);
    } catch (err) {
      setError(errorMessage(err));
    }
    setLoadingAudit(false);
  }, []);

  useEffect(() => {
    loadSessions();
    loadAudit(emptyFilter);
  }, [loadSessions, loadAudit]);

  async function revoke(id: string) {
    setBusy(true);
    setError('');
    try {
      await adminApi(`/admin/security/sessions/${id}`, { method: 'DELETE' });
      setNotice('Session ended');
      await loadSessions();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  async function signOutOthers() {
    setBusy(true);
    setError('');
    try {
      const r = await adminApi<{ signedOut: number }>('/admin/security/sessions/sign-out-others', { method: 'POST', body: { totpCode: totp } });
      setNotice(`Signed out ${r.signedOut} other session${r.signedOut === 1 ? '' : 's'}`);
      setTotp('');
      await Promise.all([loadSessions(), loadAudit(filter)]);
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  async function loadMore() {
    if (!nextBefore) return;
    try {
      const page = await adminApi<AuditPage>(`/admin/security/audit?${buildQuery(filter, nextBefore)}`);
      setEvents((prev) => [...prev, ...page.events]);
      setNextBefore(page.nextBefore);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function exportAudit() {
    try {
      const r = await adminApi<{ filename: string; csv: string }>(`/admin/security/audit/export?${buildQuery(filter)}`);
      downloadCsv(r.filename, r.csv);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const others = sessions.filter((s) => !s.current).length;

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-8 flex max-w-7xl items-center gap-4">
        <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
          <ArrowLeft size={16} /> Dashboard
        </Link>
        <h1 className="text-2xl font-bold text-primary">Security</h1>
      </header>

      <div className="mx-auto max-w-7xl space-y-8">
        {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-primary">{notice}</p>}

        {/* Sessions */}
        <section aria-labelledby="sessions-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="sessions-heading" className="text-lg font-semibold text-primary">Your sessions</h2>
              <p className="text-sm text-secondary">Devices signed in to your admin account. Other admins&apos; sessions are not shown.</p>
            </div>
            <div className="flex items-end gap-2">
              <Input className="h-10 w-32" inputMode="numeric" maxLength={20} placeholder="2FA code" aria-label="2FA code to sign out other sessions" value={totp} onChange={(e) => setTotp(e.target.value)} />
              <Button variant="danger" size="sm" disabled={busy || others === 0 || totp.length < 6} onClick={signOutOthers}>
                Sign out {others} other{others === 1 ? '' : 's'}
              </Button>
            </div>
          </div>

          <ul className="grid gap-3 md:grid-cols-2">
            {sessions.map((s) => (
              <li key={s.id}>
                <Card className="flex items-start justify-between gap-4 p-4">
                  <div className="min-w-0 space-y-1">
                    <p className="font-medium text-primary">
                      {s.device} {s.current && <Badge className="ml-2">This device</Badge>}
                    </p>
                    <p className="text-xs text-secondary">IP {s.ip ?? 'unknown'} · signed in {formatDate(s.createdAt)}</p>
                    <p className="text-xs text-secondary">Last active {formatDate(s.lastSeenAt)} · expires {formatDate(s.expiresAt)}</p>
                  </div>
                  {!s.current && (
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => revoke(s.id)}>End</Button>
                  )}
                </Card>
              </li>
            ))}
          </ul>
          {sessions.length === 0 && <p className="text-sm text-secondary">No active sessions.</p>}
        </section>

        {/* Audit */}
        <LoginActivityPanel />

        <section aria-labelledby="audit-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="audit-heading" className="text-lg font-semibold text-primary">Audit log</h2>
            <Button variant="secondary" size="sm" onClick={exportAudit}>Export CSV</Button>
          </div>

          <form
            className="grid gap-3 md:grid-cols-5"
            onSubmit={(e) => {
              e.preventDefault();
              loadAudit(filter);
            }}
          >
            <Input aria-label="Search action" placeholder="Action contains…" maxLength={100} value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
            <Input aria-label="Actor" placeholder="Who (username)" maxLength={100} value={filter.actor} onChange={(e) => setFilter({ ...filter, actor: e.target.value })} />
            <Input aria-label="From date" type="date" value={filter.from} onChange={(e) => setFilter({ ...filter, from: e.target.value })} />
            <Input aria-label="To date" type="date" value={filter.to} onChange={(e) => setFilter({ ...filter, to: e.target.value })} />
            <div className="flex gap-2">
              <Button type="submit" size="sm" className="flex-1">Search</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => { setFilter(emptyFilter); loadAudit(emptyFilter); }}>Clear</Button>
            </div>
          </form>

          {loadingAudit ? <Loader2 className="animate-spin text-secondary" aria-label="Loading audit log" /> : (
            <div className="overflow-x-auto rounded-3xl border border-subtle">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface/60 text-xs uppercase tracking-wide text-secondary">
                  <tr><th className="p-3">When</th><th className="p-3">Who</th><th className="p-3">What</th><th className="p-3">IP</th></tr>
                </thead>
                <tbody>
                  {events.map((e) => {
                    const changes = diffAuditValues(e.before, e.after);
                    const open = openEventId === e.id;
                    return (
                      <Fragment key={e.id}>
                        <tr className="border-t border-subtle">
                          <td className="whitespace-nowrap p-3 text-secondary">{new Date(e.createdAt).toLocaleString('en-IN')}</td>
                          <td className="p-3 text-primary">{e.actorUsername ?? '—'}</td>
                          <td className="p-3 text-primary">
                            <span className="break-words">{e.action}</span>
                            {changes.length > 0 && (
                              <button
                                type="button"
                                aria-expanded={open}
                                onClick={() => setOpenEventId(open ? null : e.id)}
                                className="ml-3 whitespace-nowrap text-xs text-secondary underline underline-offset-2 hover:text-primary"
                              >
                                {open ? 'Hide changes' : `Show changes (${changes.length})`}
                              </button>
                            )}
                          </td>
                          <td className="p-3 text-secondary">{e.ipAddress ?? '—'}</td>
                        </tr>
                        {open && (
                          <tr className="border-t border-subtle bg-surface/40">
                            <td colSpan={4} className="p-3">
                              <table className="w-full text-left text-xs">
                                <caption className="sr-only">Changes made by this event</caption>
                                <thead className="text-secondary">
                                  <tr><th scope="col" className="p-2">Field</th><th scope="col" className="p-2">Before</th><th scope="col" className="p-2">After</th></tr>
                                </thead>
                                <tbody>
                                  {changes.map((c) => (
                                    <tr key={c.field} className="border-t border-subtle">
                                      <th scope="row" className="p-2 font-mono font-normal text-primary">{c.field}</th>
                                      <td className={`break-all p-2 ${c.changed ? 'text-brand-danger' : 'text-secondary'}`}>{c.before}</td>
                                      <td className={`break-all p-2 ${c.changed ? 'text-primary' : 'text-secondary'}`}>{c.after}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
              {events.length === 0 && <p className="p-4 text-sm text-secondary">No events match.</p>}
            </div>
          )}

          {nextBefore && (
            <div className="flex justify-center">
              <Button variant="secondary" size="sm" onClick={loadMore}>Load older events</Button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

type LoginEvent = { id: number; createdAt: string; actorUsername: string | null; action: string; ipAddress: string | null };

/** Recent sign-in, failed sign-in and sign-out events for this tenant (blueprint section 22). Read only. */
function LoginActivityPanel() {
  const [rows, setRows] = useState<LoginEvent[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      setRows(await adminApi<LoginEvent[]>('/admin/security/login-activity?limit=50'));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section aria-labelledby="logins-heading" className="space-y-4">
      <h2 id="logins-heading" className="text-lg font-semibold text-primary">Login activity</h2>
      {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}
      {rows && rows.length === 0 && <p className="text-sm text-secondary">No login activity recorded yet.</p>}
      {rows && rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-secondary">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">Time</th>
                <th scope="col" className="py-2 pr-4 font-medium">Event</th>
                <th scope="col" className="py-2 pr-4 font-medium">User</th>
                <th scope="col" className="py-2 pr-4 font-medium">IP address</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="py-2 pr-4">{formatDate(r.createdAt)}</td>
                  <td className="py-2 pr-4">{r.action}</td>
                  <td className="py-2 pr-4">{r.actorUsername ?? 'Unknown user'}</td>
                  <td className="py-2 pr-4">{r.ipAddress ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
