'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';
import { pruneSelection, toggleAll, toggleId } from '@/lib/selection';
import {
  loadViews, parseFilters, removeView, serializeFilters, storeViews, upsertView, validateViewName, type SavedView,
} from '@/lib/saved-views';

type Redirect = { id: number; fromPath: string; toPath: string; statusCode: number; active: boolean; updatedAt: string };
type LinkCheck = { id: number; path: string; statusCode: number | null; ok: boolean; error: string | null; checkedAt: string };
type Filters = { q: string; status: '' | 'active' | 'inactive' };

const NAMESPACE = 'seo-redirects';
const FILTER_KEYS = ['q', 'status'] as const;
const STATUSES = ['301', '302', '307', '308'] as const;
const selectClass = 'h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary focus:outline-none focus:ring-2 focus:ring-brand/40';

export default function SeoPage() {
  const [redirects, setRedirects] = useState<Redirect[] | null>(null);
  const [links, setLinks] = useState<LinkCheck[]>([]);
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [totp, setTotp] = useState('');
  const [busy, setBusy] = useState(false);
  const [filters, setFilters] = useState<Filters>({ q: '', status: '' });
  const [views, setViews] = useState<SavedView[]>([]);
  const [viewName, setViewName] = useState('');
  const [form, setForm] = useState({ from: '', to: '', status: '301' });
  const [pathsText, setPathsText] = useState('');
  const [selectedLinks, setSelectedLinks] = useState<Set<string>>(new Set());
  const [pendingDelete, setPendingDelete] = useState<Redirect | null>(null);

  const flash = (tone: 'ok' | 'error', text: string) => setMessage({ tone, text });

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [rules, checks] = await Promise.all([
        adminApi<Redirect[]>('/admin/seo/redirects'),
        adminApi<LinkCheck[]>('/admin/seo/links'),
      ]);
      setRedirects(rules);
      setLinks(checks);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
    setViews(loadViews(NAMESPACE));
    const p = parseFilters(window.location.search, FILTER_KEYS);
    setFilters({ q: p.q ?? '', status: p.status === 'active' || p.status === 'inactive' ? p.status : '' });
  }, [load]);

  // Filters live in the URL, so a filtered view can be bookmarked or sent to a colleague.
  useEffect(() => {
    const query = serializeFilters({ q: filters.q, status: filters.status });
    window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
  }, [filters]);

  useEffect(() => {
    setSelectedLinks((s) => pruneSelection(s, links.map((l) => l.path)));
  }, [links]);

  const visible = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return (redirects ?? []).filter((r) => {
      if (filters.status === 'active' && !r.active) return false;
      if (filters.status === 'inactive' && r.active) return false;
      return !q || r.fromPath.includes(q) || r.toPath.includes(q);
    });
  }, [redirects, filters]);

  /** Every change to a redirect sends the 2FA code. Checking the link status does not need it. */
  const code = (): string | null => {
    const value = totp.trim();
    if (!/^\d{6}$/.test(value)) {
      flash('error', 'Enter your 6-digit 2FA code first. Changes to redirects need it.');
      return null;
    }
    return value;
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const value = code();
    if (!value) return;
    setBusy(true);
    try {
      await adminApi('/admin/seo/redirects', { method: 'POST', body: { from: form.from, to: form.to, status: Number(form.status), totpCode: value } });
      setForm({ from: '', to: '', status: '301' });
      setTotp('');
      flash('ok', 'Redirect saved. Visitors see it within a minute.');
      await load();
    } catch (err) {
      flash('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const setActive = async (row: Redirect, active: boolean) => {
    const value = code();
    if (!value) return;
    setBusy(true);
    try {
      await adminApi(`/admin/seo/redirects/${row.id}`, { method: 'PATCH', body: { active, totpCode: value } });
      flash('ok', `${row.fromPath} is now ${active ? 'on' : 'off'}.`);
      await load();
    } catch (err) {
      flash('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const value = code();
    if (!value) return;
    setBusy(true);
    try {
      await adminApi(`/admin/seo/redirects/${pendingDelete.id}/remove`, { method: 'POST', body: { totpCode: value } });
      flash('ok', `Deleted the redirect from ${pendingDelete.fromPath}.`);
      setPendingDelete(null);
      setTotp('');
      await load();
    } catch (err) {
      flash('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  /** Link checks are read-only, so they need no 2FA code. */
  const runChecks = async (paths: string[]) => {
    if (paths.length === 0) return flash('error', 'Choose at least one path to check.');
    setBusy(true);
    try {
      await adminApi('/admin/seo/links/run', { method: 'POST', body: { paths } });
      flash('ok', `Checked ${paths.length} path${paths.length === 1 ? '' : 's'}.`);
      await load();
    } catch (err) {
      flash('error', errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    const rows = [['from', 'to', 'status', 'active'], ...visible.map((r) => [r.fromPath, r.toPath, String(r.statusCode), String(r.active)])];
    const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'redirects.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveView = () => {
    const name = validateViewName(viewName);
    if (!name.ok) return flash('error', name.error);
    const next = upsertView(views, { name: name.value, filters: { q: filters.q, status: filters.status } });
    if (!next.ok) return flash('error', next.error);
    setViews(next.value);
    storeViews(NAMESPACE, next.value);
    setViewName('');
    flash('ok', `Saved view "${name.value}".`);
  };

  const applyView = (name: string) => {
    const view = views.find((v) => v.name === name);
    if (!view) return;
    const status = view.filters.status;
    setFilters({ q: view.filters.q ?? '', status: status === 'active' || status === 'inactive' ? status : '' });
  };

  const deleteView = (name: string) => {
    const next = removeView(views, name);
    setViews(next);
    storeViews(NAMESPACE, next);
  };

  return (
    <div className="container-page py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-subtle pb-4">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-primary/80 hover:text-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back to dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold">SEO and redirects</h1>
        </div>
        <div className="w-44">
          <Input aria-label="2FA code for changes" placeholder="2FA code" inputMode="numeric" maxLength={6} value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))} />
          <p className="mt-1 text-xs text-primary/70">Needed for any change.</p>
        </div>
      </div>

      {message && (
        <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${message.tone === 'ok' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-red-300 bg-red-50 text-red-900'}`}>
          {message.text}
        </div>
      )}
      {loadError && <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">{loadError}</div>}

      <div className="grid gap-8 lg:grid-cols-3">
        <Card className="p-6 h-fit lg:col-span-2">
          <h2 className="text-xl font-semibold">Redirects</h2>
          <p className="mt-1 text-sm text-primary/80">Send an old internal path to a new one. Chains and loops are refused, and only paths on this site are allowed.</p>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Input aria-label="Search redirects" placeholder="Search paths" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} />
            <select aria-label="Filter by status" className={selectClass} value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value as Filters['status'] })}>
              <option value="">All redirects</option>
              <option value="active">On</option>
              <option value="inactive">Off</option>
            </select>
            <Button variant="secondary" onClick={exportCsv} disabled={visible.length === 0}>Export CSV</Button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <select aria-label="Apply a saved view" className={`${selectClass} max-w-xs`} value="" onChange={(e) => applyView(e.target.value)}>
              <option value="">Saved views</option>
              {views.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
            </select>
            <Input aria-label="Name for this view" placeholder="Name this view" maxLength={40} value={viewName} onChange={(e) => setViewName(e.target.value)} className="max-w-xs" />
            <Button variant="secondary" onClick={saveView}>Save view</Button>
            {views.map((v) => (
              <button key={`del-${v.name}`} type="button" onClick={() => deleteView(v.name)} className="text-xs text-primary/70 underline hover:text-primary">
                Remove “{v.name}”
              </button>
            ))}
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-subtle text-primary/80">
                  <th className="py-2 pr-3">From</th>
                  <th className="py-2 pr-3">To</th>
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 pr-3">State</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.id} className="border-b border-subtle/60">
                    <td className="py-2 pr-3 font-mono">{r.fromPath}</td>
                    <td className="py-2 pr-3 font-mono">{r.toPath}</td>
                    <td className="py-2 pr-3">{r.statusCode}</td>
                    <td className="py-2 pr-3"><Badge>{r.active ? 'On' : 'Off'}</Badge></td>
                    <td className="py-2 space-x-2">
                      <Button variant="secondary" size="sm" disabled={busy} onClick={() => setActive(r, !r.active)}>{r.active ? 'Turn off' : 'Turn on'}</Button>
                      <Button variant="secondary" size="sm" disabled={busy} onClick={() => setPendingDelete(r)}>Delete</Button>
                    </td>
                  </tr>
                ))}
                {redirects !== null && visible.length === 0 && (
                  <tr><td colSpan={5} className="py-6 text-center text-primary/80">No redirects match these filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="p-6 h-fit">
          <h2 className="text-xl font-semibold">Add a redirect</h2>
          <form onSubmit={create} className="mt-4 space-y-3">
            <Input aria-label="Old path" placeholder="/old-page" value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} />
            <Input aria-label="New path" placeholder="/new-page" value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} />
            <select aria-label="Redirect type" className={selectClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {STATUSES.map((s) => <option key={s} value={s}>{s}{s === '301' ? ' (permanent)' : s === '302' ? ' (temporary)' : ''}</option>)}
            </select>
            <Button type="submit" disabled={busy}>Save redirect</Button>
          </form>

          <h2 className="mt-10 text-xl font-semibold">Broken link check</h2>
          <p className="mt-1 text-sm text-primary/80">Paths on this site only, one per line. Each is requested once, with an 8 second limit.</p>
          <textarea
            aria-label="Paths to check"
            rows={5}
            value={pathsText}
            onChange={(e) => setPathsText(e.target.value)}
            placeholder={'/services\n/industries/healthcare'}
            className="mt-3 w-full rounded-xl border border-subtle bg-surface p-3 font-mono text-sm text-primary focus:outline-none focus:ring-2 focus:ring-brand/40"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => runChecks(pathsText.split('\n').map((s) => s.trim()).filter(Boolean))}>Check these paths</Button>
            <Button variant="secondary" disabled={busy || selectedLinks.size === 0} onClick={() => runChecks([...selectedLinks])}>Re-check selected ({selectedLinks.size})</Button>
          </div>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-subtle text-primary/80">
                  <th className="py-2 pr-2">
                    <input type="checkbox" aria-label="Select all checked paths" checked={links.length > 0 && links.every((l) => selectedLinks.has(l.path))} onChange={() => setSelectedLinks(toggleAll(selectedLinks, links.map((l) => l.path)))} />
                  </th>
                  <th className="py-2 pr-2">Path</th>
                  <th className="py-2 pr-2">Result</th>
                  <th className="py-2">Checked</th>
                </tr>
              </thead>
              <tbody>
                {links.map((l) => (
                  <tr key={l.id} className="border-b border-subtle/60">
                    <td className="py-2 pr-2">
                      <input type="checkbox" aria-label={`Select ${l.path}`} checked={selectedLinks.has(l.path)} onChange={() => setSelectedLinks(toggleId(selectedLinks, l.path))} />
                    </td>
                    <td className="py-2 pr-2 font-mono">{l.path}</td>
                    <td className="py-2 pr-2">
                      {l.ok ? <Badge>{l.statusCode}</Badge> : <Badge className="bg-red-100 text-red-900">{l.statusCode ?? 'Unreachable'}</Badge>}
                    </td>
                    <td className="py-2 text-primary/80">{formatDate(l.checkedAt)}</td>
                  </tr>
                ))}
                {links.length === 0 && (
                  <tr><td colSpan={4} className="py-4 text-center text-primary/80">No paths checked yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this redirect?"
        description={pendingDelete ? `Visitors to ${pendingDelete.fromPath} will get a page not found until you add it again. Enter your 2FA code above first.` : ''}
        confirmLabel="Delete redirect"
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
