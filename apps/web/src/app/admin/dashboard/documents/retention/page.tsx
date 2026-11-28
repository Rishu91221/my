'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';
import { categoryLabel, cleanTotp, formatBytes, isTotpShape, retentionStatusLabel } from '@/lib/documents-folders';

type Status = 'purged' | 'held' | 'permanent' | 'retained' | 'due' | 'unknown_policy';
type Row = {
  id: number;
  title: string;
  category: string;
  folder: string;
  retentionPolicy: string;
  legalHold: boolean;
  deleted: boolean;
  status: Status;
  endsAt: string | null;
  purgedAt: string | null;
  sizeBytes: number;
};
type Overview = { now: string; counts: Record<Status, number>; rows: Row[] };
type Report = {
  dryRun: boolean;
  scanned: number;
  due: number;
  purged: number;
  skipped: number;
  failed: number;
  failedIds: number[];
  candidates: { id: number; title: string; endsAt: string | null }[];
};

const FILTERS: { value: Status | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'due', label: 'Due' },
  { value: 'held', label: 'Legal hold' },
  { value: 'retained', label: 'Within retention' },
  { value: 'permanent', label: 'Permanent' },
  { value: 'purged', label: 'Purged' },
];
const COUNT_ORDER: Status[] = ['due', 'held', 'retained', 'permanent', 'purged', 'unknown_policy'];

export default function RetentionPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [dry, setDry] = useState<Report | null>(null);
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);

  const [totp, setTotp] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [runError, setRunError] = useState('');
  const [runResult, setRunResult] = useState<Report | null>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [o, d] = await Promise.all([adminApi<Overview>('/admin/documents/retention'), adminApi<Report>('/admin/documents/retention/dry-run')]);
      setOverview(o);
      setDry(d);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => (overview?.rows ?? []).filter((r) => filter === 'all' || r.status === filter), [overview, filter]);

  const runCleanup = async () => {
    setRunError('');
    setRunResult(null);
    if (!acknowledged) return setRunError('Tick the box to confirm that stored files will be deleted.');
    if (!isTotpShape(totp)) return setRunError('Enter your 6-digit 2FA code to run the clean-up.');
    setBusy(true);
    try {
      const report = await adminApi<Report>('/admin/documents/retention/run', { method: 'POST', body: { totpCode: totp } });
      setRunResult(report);
      setTotp('');
      setAcknowledged(false);
      await load();
    } catch (err) {
      setRunError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-page py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/dashboard/documents" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Documents
          </Link>
          <h1 className="mt-2 text-3xl font-semibold text-primary">Retention</h1>
          <p className="text-secondary">
            When each document&apos;s retention period ends, which ones hold back deletion, and what a clean-up would purge. Purging deletes the stored file and keeps its record and checksum as proof.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/dashboard/documents/folders">
            <Button variant="secondary" size="sm">Folders and storage</Button>
          </Link>
          <Button variant="secondary" size="sm" onClick={() => load()} aria-label="Refresh retention">
            <RefreshCw className="h-4 w-4" aria-hidden /> Refresh
          </Button>
        </div>
      </div>

      {loadError && <p role="alert" className="text-sm text-brand-danger">{loadError}</p>}

      {overview && (
        <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-6" aria-label="Retention counts">
          {COUNT_ORDER.map((s) => (
            <Card key={s} className="p-4">
              <p className="text-xs text-secondary">{retentionStatusLabel(s)}</p>
              <p className="mt-1 text-2xl font-semibold text-primary tabular-nums">{overview.counts[s]}</p>
            </Card>
          ))}
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="grid gap-8 h-fit">
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-primary mb-2">Dry run</h2>
            <p className="text-sm text-secondary mb-4">Changes nothing. Shows what a clean-up would purge right now.</p>
            {dry ? (
              <>
                <p className="text-primary">
                  <span className="text-2xl font-semibold tabular-nums">{dry.due}</span> document{dry.due === 1 ? '' : 's'} due for purge, out of {dry.scanned} checked.
                </p>
                {dry.candidates.length > 0 && (
                  <ul className="mt-4 divide-y divide-subtle text-sm">
                    {dry.candidates.map((c) => (
                      <li key={c.id} className="py-2 flex justify-between gap-3">
                        <span className="truncate text-primary">{c.title}</span>
                        <span className="shrink-0 text-secondary">ended {formatDate(c.endsAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {dry.due > dry.candidates.length && <p className="mt-3 text-xs text-secondary">Showing the first {dry.candidates.length}.</p>}
              </>
            ) : (
              <p className="text-secondary">Loading…</p>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-primary mb-2">Run clean-up</h2>
            <p className="text-sm text-secondary mb-4">
              Deletes the stored files of every document in the due list. A legal hold stops it for that document. Each purge is audited. This needs your 2FA code.
            </p>
            <div className="grid gap-4">
              <label className="flex items-start gap-2 text-sm text-secondary">
                <input type="checkbox" className="mt-1" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
                <span>I understand that the stored files of due documents will be deleted and cannot be restored.</span>
              </label>
              <Input aria-label="2FA code" placeholder="2FA code" inputMode="numeric" maxLength={6} value={totp} onChange={(e) => setTotp(cleanTotp(e.target.value))} />
              {runError && <p role="alert" className="text-sm text-brand-danger">{runError}</p>}
              <Button variant="danger" disabled={busy || !dry || dry.due === 0} onClick={runCleanup}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Run clean-up
              </Button>
              {runResult && (
                <p role="status" className="text-sm text-primary">
                  Purged {runResult.purged}. Skipped {runResult.skipped}. Failed {runResult.failed}
                  {runResult.failedIds.length > 0 && <> (documents {runResult.failedIds.join(', ')})</>}.
                </p>
              )}
            </div>
          </Card>
        </div>

        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-lg font-semibold text-primary">Documents by retention end</h2>
            <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-2">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setFilter(f.value)}
                  aria-pressed={filter === f.value}
                  className={`rounded-lg px-3 py-1 text-xs font-medium ${filter === f.value ? 'bg-brand text-white' : 'border border-subtle bg-surface text-primary'}`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          {!overview && !loadError && <p className="text-secondary">Loading…</p>}
          {overview && rows.length === 0 && <p className="text-secondary">No documents match this filter.</p>}
          <ul className="divide-y divide-subtle">
            {rows.map((r) => (
              <li key={r.id} className="py-3 grid gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium text-primary min-w-0 truncate">{r.title}</p>
                  <div className="flex flex-wrap gap-2">
                    <Badge>{retentionStatusLabel(r.status)}</Badge>
                    {r.deleted && <Badge>Deleted</Badge>}
                  </div>
                </div>
                <p className="text-sm text-secondary">
                  {r.folder} · {categoryLabel(r.category)} · {formatBytes(r.sizeBytes)} ·{' '}
                  {r.retentionPolicy === 'permanent' ? 'kept permanently' : `keep ${r.retentionPolicy}, ends ${formatDate(r.endsAt)}`}
                  {r.purgedAt && <> · purged {formatDate(r.purgedAt)}</>}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
