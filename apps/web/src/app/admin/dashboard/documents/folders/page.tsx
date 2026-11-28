'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';
import {
  canPreviewMime,
  categoryLabel,
  childFolder,
  folderError,
  formatBytes,
  latestVersion,
  ROOT_FOLDER,
} from '@/lib/documents-folders';

type Version = { id: number; versionNo: number; mimeType: string; sizeBytes: number; status: string };
type Doc = {
  id: number;
  title: string;
  category: string;
  folder: string;
  retentionPolicy: string;
  legalHold: boolean;
  purgedAt: string | null;
  createdAt: string;
  versions: Version[];
};
type TreeNode = { path: string; name: string; depth: number; ownCount: number; totalCount: number };
type Storage = {
  quotaBytes: number;
  percentUsed: number;
  level: 'ok' | 'warning' | 'critical' | 'over';
  totalBytes: number;
  totalFiles: number;
  byCategory: { category: string; bytes: number; files: number }[];
  byFolder: { folder: string; bytes: number; files: number }[];
};
type Verify = { versionId: number; readable: boolean; match: boolean; storedSha256: string; computedSha256: string | null };

const previewHref = (versionId: number) => `/api/v1/admin/documents/versions/${versionId}/preview`;

export default function DocumentFoldersPage() {
  const [tree, setTree] = useState<TreeNode[] | null>(null);
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [storage, setStorage] = useState<Storage | null>(null);
  const [quotaGb, setQuotaGb] = useState('');
  const [quotaTotp, setQuotaTotp] = useState('');
  const [quotaBusy, setQuotaBusy] = useState(false);
  const [selected, setSelected] = useState<string>(ROOT_FOLDER);
  const [newName, setNewName] = useState('');
  const [moveDraft, setMoveDraft] = useState<Record<number, string>>({});
  const [verified, setVerified] = useState<Record<number, Verify>>({});
  const [loadError, setLoadError] = useState('');
  const [rowError, setRowError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [newFolderError, setNewFolderError] = useState('');

  async function saveQuota() {
    const gb = Number(quotaGb);
    if (!Number.isFinite(gb) || gb <= 0) {
      setLoadError('Enter a quota in GB above zero');
      return;
    }
    setQuotaBusy(true);
    setLoadError('');
    try {
      await adminApi('/admin/documents/quota', { method: 'PUT', body: { bytes: Math.round(gb * 1024 ** 3), totpCode: quotaTotp } });
      setQuotaGb('');
      setQuotaTotp('');
      await load();
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setQuotaBusy(false);
    }
  }

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [t, d, s] = await Promise.all([
        adminApi<TreeNode[]>('/admin/documents/folders'),
        adminApi<Doc[]>('/admin/documents'),
        adminApi<Storage>('/admin/documents/storage'),
      ]);
      setTree(t);
      setDocs(d);
      setStorage(s);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const inFolder = useMemo(() => (docs ?? []).filter((d) => d.folder === selected), [docs, selected]);
  const folderPaths = useMemo(() => (tree ?? []).map((n) => n.path), [tree]);

  const openFolder = () => {
    setNewFolderError('');
    const result = childFolder(selected, newName);
    if (!result.ok) return setNewFolderError(result.error);
    setSelected(result.path);
    setNewName('');
  };

  const move = async (doc: Doc) => {
    setRowError('');
    const target = (moveDraft[doc.id] ?? '').trim();
    const problem = folderError(target);
    if (problem) return setRowError(problem);
    setBusyId(doc.id);
    try {
      await adminApi(`/admin/documents/${doc.id}/folder`, { method: 'POST', body: { folder: target } });
      setMoveDraft((m) => ({ ...m, [doc.id]: '' }));
      await load();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const verify = async (versionId: number) => {
    setRowError('');
    setBusyId(versionId);
    try {
      const result = await adminApi<Verify>(`/admin/documents/versions/${versionId}/verify`, { method: 'POST' });
      setVerified((v) => ({ ...v, [versionId]: result }));
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const verdict = (v: Verify) => (!v.readable ? 'The file could not be read from storage.' : v.match ? 'Matches the stored checksum.' : 'Does NOT match the stored checksum. Escalate.');

  return (
    <div className="container-page py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/dashboard/documents" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Documents
          </Link>
          <h1 className="mt-2 text-3xl font-semibold text-primary">Folders and storage</h1>
          <p className="text-secondary">Browse documents by folder, preview files, check their checksums and see what the storage holds.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/dashboard/documents/retention">
            <Button variant="secondary" size="sm">Retention</Button>
          </Link>
          <Button variant="secondary" size="sm" onClick={() => load()} aria-label="Refresh folders">
            <RefreshCw className="h-4 w-4" aria-hidden /> Refresh
          </Button>
        </div>
      </div>

      {loadError && <p role="alert" className="text-sm text-brand-danger">{loadError}</p>}
      {rowError && <p role="alert" className="text-sm text-brand-danger">{rowError}</p>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Card className="p-6 h-fit">
          <h2 className="text-lg font-semibold text-primary mb-4">Folder tree</h2>
          {!tree && !loadError && <p className="text-secondary">Loading…</p>}
          <ul className="space-y-1" aria-label="Folders">
            {tree?.map((node) => (
              <li key={node.path}>
                <button
                  type="button"
                  onClick={() => setSelected(node.path)}
                  aria-current={selected === node.path ? 'true' : undefined}
                  style={{ paddingLeft: `${node.depth * 16 + 12}px` }}
                  className={`w-full flex items-center justify-between gap-3 rounded-lg py-2 pr-3 text-left text-sm ${
                    selected === node.path ? 'bg-brand/10 text-primary font-medium' : 'text-secondary hover:bg-surface'
                  }`}
                >
                  <span className="truncate">{node.depth === 0 ? 'All documents' : node.name}</span>
                  <span className="shrink-0 tabular-nums text-xs">
                    {node.totalCount}
                    {node.ownCount !== node.totalCount && <span className="opacity-70"> ({node.ownCount} here)</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-6 grid gap-2">
            <label className="text-sm text-secondary" htmlFor="new-folder">Open a new folder inside {selected}</label>
            <div className="flex gap-2">
              <Input id="new-folder" aria-label="New folder name" placeholder="Folder name" maxLength={60} value={newName} onChange={(e) => setNewName(e.target.value)} />
              <Button size="sm" variant="secondary" onClick={openFolder}>Open</Button>
            </div>
            <p className="text-xs text-secondary">A folder appears in the tree once a document is moved into it.</p>
            {newFolderError && <p role="alert" className="text-sm text-brand-danger">{newFolderError}</p>}
          </div>
        </Card>

        <div className="grid gap-8">
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-primary mb-1">Documents in {selected}</h2>
            <p className="text-sm text-secondary mb-4">Showing documents directly in this folder. Moves need no 2FA code and are audited.</p>
            {docs && inFolder.length === 0 && <p className="text-secondary">No documents in this folder.</p>}
            <datalist id="folder-options">
              {folderPaths.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
            <ul className="divide-y divide-subtle">
              {inFolder.map((d) => {
                const latest = latestVersion(d.versions);
                const busy = busyId === d.id || (latest !== null && busyId === latest.id);
                return (
                  <li key={d.id} className="py-4 grid gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-primary">{d.title}</p>
                        <p className="text-sm text-secondary">
                          {categoryLabel(d.category)} · added {formatDate(d.createdAt)}
                          {latest && <> · version {latest.versionNo} · {formatBytes(latest.sizeBytes)}</>}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {d.legalHold && <Badge>Legal hold</Badge>}
                        {d.purgedAt && <Badge>Content purged</Badge>}
                      </div>
                    </div>

                    {latest && !d.purgedAt && (
                      <div className="flex flex-wrap items-center gap-3 text-sm">
                        {canPreviewMime(latest.mimeType) && (
                          <a className="underline text-secondary hover:text-primary" href={previewHref(latest.id)} target="_blank" rel="noopener noreferrer">
                            Preview latest
                          </a>
                        )}
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => verify(latest.id)}>
                          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Verify checksum
                        </Button>
                        {verified[latest.id] && (
                          <span role="status" className={verified[latest.id].match ? 'text-secondary' : 'text-brand-danger'}>
                            {verdict(verified[latest.id])}
                          </span>
                        )}
                      </div>
                    )}

                    {!d.purgedAt && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          aria-label={`Move ${d.title} to folder`}
                          placeholder="Move to, e.g. /contracts/2026"
                          list="folder-options"
                          maxLength={400}
                          className="max-w-xs"
                          value={moveDraft[d.id] ?? ''}
                          onChange={(e) => setMoveDraft((m) => ({ ...m, [d.id]: e.target.value }))}
                        />
                        <Button size="sm" variant="secondary" disabled={busyId === d.id} onClick={() => move(d)}>
                          Move
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-primary mb-1">Storage in use</h2>
            <p className="text-sm text-secondary mb-4">
              {storage
                ? `${formatBytes(storage.totalBytes)} across ${storage.totalFiles} file${storage.totalFiles === 1 ? '' : 's'}. Purged content is not counted.`
                : 'Loading…'}
            </p>
            {storage && storage.level !== 'ok' && (
              <p role="alert" className={`mb-4 text-sm ${storage.level === 'warning' ? 'text-brand-warning' : 'text-brand-danger'}`}>
                {storage.level === 'over'
                  ? `Storage is over its ${formatBytes(storage.quotaBytes)} quota. Purge or archive files before adding more.`
                  : `Storage is at ${storage.percentUsed}% of its ${formatBytes(storage.quotaBytes)} quota.`}
              </p>
            )}
            {storage && (
              <div className="mb-4 space-y-2 rounded-xl border border-subtle p-4">
                <p className="text-sm text-secondary">Current quota: {formatBytes(storage.quotaBytes)}. Changing it needs a fresh 2FA code.</p>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="text-xs text-secondary">
                    New quota (GB)
                    <input type="number" min={1} step={1} aria-label="New quota in GB" value={quotaGb} onChange={(e) => setQuotaGb(e.target.value)}
                      className="mt-1 block h-9 w-32 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
                  </label>
                  <label className="text-xs text-secondary">
                    2FA code
                    <input inputMode="numeric" aria-label="2FA code for quota change" value={quotaTotp} onChange={(e) => setQuotaTotp(e.target.value)}
                      className="mt-1 block h-9 w-32 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
                  </label>
                  <Button onClick={saveQuota} disabled={quotaBusy || quotaGb === '' || quotaTotp === ''}>Save quota</Button>
                </div>
              </div>
            )}
            {storage && (
              <div className="grid gap-6 md:grid-cols-2">
                <div>
                  <h3 className="text-sm font-semibold text-primary mb-2">By file type</h3>
                  <ul className="space-y-2">
                    {storage.byCategory.map((c) => {
                      const pct = storage.totalBytes > 0 ? Math.round((c.bytes / storage.totalBytes) * 100) : 0;
                      return (
                        <li key={c.category} className="text-sm">
                          <div className="flex justify-between text-secondary">
                            <span>{categoryLabel(c.category)}</span>
                            <span className="tabular-nums">{formatBytes(c.bytes)} · {c.files}</span>
                          </div>
                          <div className="h-2 rounded bg-surface" aria-hidden>
                            <div className="h-2 rounded bg-brand" style={{ width: `${pct}%` }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-primary mb-2">By folder</h3>
                  {storage.byFolder.length === 0 && <p className="text-sm text-secondary">Nothing stored yet.</p>}
                  <ul className="space-y-1 text-sm">
                    {storage.byFolder.map((f) => (
                      <li key={f.folder} className="flex justify-between gap-3 text-secondary">
                        <span className="truncate">{f.folder}</span>
                        <span className="tabular-nums shrink-0">{formatBytes(f.bytes)} · {f.files}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
