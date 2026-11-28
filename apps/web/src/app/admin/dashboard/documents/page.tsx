'use client';

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, ApiError, errorMessage, formatDate } from '@/lib/admin-api';

type Version = {
  id: number;
  versionNo: number;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  status: 'draft' | 'in_review' | 'approved' | 'rejected';
  uploadedBy: string;
  decidedBy: string | null;
  createdAt: string;
};

type Doc = {
  id: number;
  title: string;
  category: string;
  visibility: 'internal' | 'client';
  retentionPolicy: '1y' | '3y' | '7y' | 'permanent';
  legalHold: boolean;
  projectId: number | null;
  clientContactId: number | null;
  createdBy: string;
  createdAt: string;
  versions: Version[];
};

/** One row of GET /admin/documents/review. The version key is versionId, not id. */
type ReviewItem = {
  versionId: number;
  documentId: number;
  title: string;
  versionNo: number;
  uploadedBy: string;
  sizeBytes: number;
  mimeType: string;
  createdAt: string;
};

type Upload = { storageKey: string; mimeType: string; sizeBytes: number; sha256: string };

const RETENTION = ['1y', '3y', '7y', 'permanent'] as const;
const VISIBILITY = ['internal', 'client'] as const;

const sizeLabel = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * Sends a file as multipart form data. The shared client only sends JSON, so this one call
 * builds its own request. Same origin, so the session cookie goes with it.
 */
async function uploadDocumentFile(file: File): Promise<Upload> {
  const body = new FormData();
  body.append('file', file);
  const res = await fetch('/api/v1/admin/uploads/document', { method: 'POST', body, cache: 'no-store' });
  if (res.status === 401) {
    window.location.href = '/admin';
    throw new ApiError('Your session has expired. Please log in again.');
  }
  const text = await res.text();
  const data = text ? (JSON.parse(text) as { message?: string | string[]; storageKey?: string }) : {};
  if (!res.ok) {
    const message = Array.isArray(data.message) ? data.message.join(', ') : data.message;
    throw new ApiError(message || 'The file could not be uploaded.');
  }
  return data as unknown as Upload;
}

/** Downloads go through the audited API route, which sends the file as an attachment. */
const downloadHref = (versionId: number) => `/api/v1/admin/documents/versions/${versionId}/download`;

export default function DocumentsPage() {
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [review, setReview] = useState<ReviewItem[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [rowError, setRowError] = useState('');
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [visibility, setVisibility] = useState<(typeof VISIBILITY)[number]>('internal');
  const [retention, setRetention] = useState<(typeof RETENTION)[number]>('3y');
  const [projectId, setProjectId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [createError, setCreateError] = useState('');
  const [addVersionFor, setAddVersionFor] = useState<number | null>(null);
  const [versionFile, setVersionFile] = useState<File | null>(null);
  const [totp, setTotp] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [list, queue] = await Promise.all([
        adminApi<Doc[]>('/admin/documents'),
        adminApi<ReviewItem[]>('/admin/documents/review'),
      ]);
      setDocs(list);
      setReview(queue);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const fileError = (f: File) => (f.size > 25 * 1024 * 1024 ? 'Files must be 25 MB or smaller.' : '');

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError('');
    if (title.trim().length < 2) return setCreateError('Give the document a title of at least 2 characters.');
    if (category.trim().length < 2) return setCreateError('Give the document a category.');
    if (!file) return setCreateError('Choose a file to upload.');
    const problem = fileError(file);
    if (problem) return setCreateError(problem);
    const pid = projectId.trim() ? Number(projectId) : undefined;
    if (pid !== undefined && (!Number.isInteger(pid) || pid <= 0)) return setCreateError('Project ID must be a positive number.');

    setBusy(true);
    try {
      const upload = await uploadDocumentFile(file);
      await adminApi('/admin/documents', {
        method: 'POST',
        body: { title: title.trim(), category: category.trim(), visibility, retentionPolicy: retention, projectId: pid, upload },
      });
      setTitle('');
      setCategory('');
      setProjectId('');
      setFile(null);
      await load();
    } catch (err) {
      setCreateError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const addVersion = async (docId: number) => {
    setRowError('');
    if (!versionFile) return setRowError('Choose the new file first.');
    const problem = fileError(versionFile);
    if (problem) return setRowError(problem);
    setBusy(true);
    try {
      const upload = await uploadDocumentFile(versionFile);
      await adminApi(`/admin/documents/${docId}/versions`, { method: 'POST', body: upload });
      setAddVersionFor(null);
      setVersionFile(null);
      await load();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (versionId: number) => {
    setRowError('');
    setBusy(true);
    try {
      await adminApi(`/admin/documents/versions/${versionId}/submit`, { method: 'POST' });
      await load();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const decide = async (versionId: number, approve: boolean) => {
    setRowError('');
    if (!/^\d{6}$/.test(totp.trim())) return setRowError('Enter your 6-digit 2FA code to approve or reject.');
    setBusy(true);
    try {
      await adminApi(`/admin/documents/versions/${versionId}/decision`, { method: 'POST', body: { approve, totpCode: totp.trim() } });
      setTotp('');
      await load();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleHold = async (doc: Doc) => {
    setRowError('');
    if (!/^\d{6}$/.test(totp.trim())) return setRowError('Enter your 6-digit 2FA code to change a legal hold.');
    setBusy(true);
    try {
      await adminApi(`/admin/documents/${doc.id}/legal-hold`, { method: 'POST', body: { hold: !doc.legalHold, totpCode: totp.trim() } });
      setTotp('');
      await load();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onPick = (setter: (f: File | null) => void) => (e: ChangeEvent<HTMLInputElement>) => setter(e.target.files?.[0] ?? null);

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-primary">Documents</h1>
          <p className="text-secondary">
            Every version is kept. A second person approves a version before clients can see it. Legal holds stop deletion and retention clean-up.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => load()} aria-label="Refresh documents">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      {loadError && <p role="alert" className="mb-6 text-sm text-brand-danger">{loadError}</p>}
      {rowError && <p role="alert" className="mb-6 text-sm text-brand-danger">{rowError}</p>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="grid gap-8 h-fit">
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-primary mb-4">New document</h2>
            <form onSubmit={create} className="grid gap-4" noValidate>
              <Input aria-label="Title" placeholder="Title" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
              <Input aria-label="Category" placeholder="Category, e.g. contract" maxLength={60} value={category} onChange={(e) => setCategory(e.target.value)} />
              <label className="grid gap-1 text-sm text-secondary">
                Visibility
                <select aria-label="Visibility" className="h-10 rounded-lg border border-subtle bg-surface px-3 text-primary" value={visibility} onChange={(e) => setVisibility(e.target.value as (typeof VISIBILITY)[number])}>
                  <option value="internal">Internal (staff only)</option>
                  <option value="client">Client (visible after approval)</option>
                </select>
              </label>
              <label className="grid gap-1 text-sm text-secondary">
                Retention
                <select aria-label="Retention policy" className="h-10 rounded-lg border border-subtle bg-surface px-3 text-primary" value={retention} onChange={(e) => setRetention(e.target.value as (typeof RETENTION)[number])}>
                  {RETENTION.map((r) => (
                    <option key={r} value={r}>
                      {r === 'permanent' ? 'Keep permanently' : `Keep ${r}`}
                    </option>
                  ))}
                </select>
              </label>
              <Input aria-label="Project ID (optional)" inputMode="numeric" placeholder="Project ID (optional)" value={projectId} onChange={(e) => setProjectId(e.target.value.replace(/\D/g, ''))} />
              <label className="grid gap-1 text-sm text-secondary">
                File (PDF, Office, ZIP, image or video, 25 MB max)
                <input type="file" aria-label="Document file" className="text-sm text-primary" onChange={onPick(setFile)} />
              </label>
              {createError && <p role="alert" className="text-sm text-brand-danger">{createError}</p>}
              <Button type="submit" disabled={busy}>
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} Upload document
              </Button>
            </form>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-primary mb-2">Approval and legal hold</h2>
            <p className="text-sm text-secondary mb-4">Approvals and holds need a 2FA code.</p>
            <Input aria-label="2FA code" placeholder="2FA code" inputMode="numeric" maxLength={20} value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))} />
          </Card>
        </div>

        <div className="grid gap-8">
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-primary mb-4">Waiting for a decision</h2>
            {review && review.length === 0 && <p className="text-secondary">Nothing is waiting for approval.</p>}
            <ul className="divide-y divide-subtle">
              {review?.map((v) => (
                <li key={v.versionId} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-medium text-primary">
                      {v.title} · version {v.versionNo}
                    </p>
                    <p className="text-secondary">
                      Uploaded by {v.uploadedBy} on {formatDate(v.createdAt)} · {sizeLabel(v.sizeBytes)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a className="text-sm underline text-secondary hover:text-primary" href={downloadHref(v.versionId)}>Download</a>
                    <Button size="sm" disabled={busy} onClick={() => decide(v.versionId, true)}>Approve</Button>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => decide(v.versionId, false)}>Reject</Button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-primary mb-4">All documents</h2>
            {loadError && !docs && <p className="text-sm text-brand-danger">Documents could not be loaded.</p>}
            {!docs && !loadError && <p className="text-secondary">Loading…</p>}
            {docs && docs.length === 0 && <p className="text-secondary">No documents yet.</p>}

            <ul className="divide-y divide-subtle">
              {docs?.map((d) => {
                const latest = d.versions.reduce<Version | null>((best, v) => (!best || v.versionNo > best.versionNo ? v : best), null);
                return (
                  <li key={d.id} className="py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-primary">{d.title}</p>
                        <p className="text-sm text-secondary">
                          {d.category} · {d.visibility} · keep {d.retentionPolicy === 'permanent' ? 'permanently' : d.retentionPolicy}
                        </p>
                        <p className="text-xs text-secondary">Created {formatDate(d.createdAt)} by {d.createdBy}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {d.legalHold && <Badge>Legal hold</Badge>}
                        {latest && <Badge>v{latest.versionNo} · {latest.status.replace('_', ' ')}</Badge>}
                      </div>
                    </div>

                    <ol className="mt-3 grid gap-2 text-sm">
                      {[...d.versions].sort((a, b) => b.versionNo - a.versionNo).map((v) => (
                        <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-subtle px-3 py-2">
                          <span className="text-secondary">
                            v{v.versionNo} · {v.status.replace('_', ' ')} · {sizeLabel(v.sizeBytes)} · {v.mimeType}
                            {v.decidedBy ? ` · decided by ${v.decidedBy}` : ''}
                          </span>
                          <span className="flex gap-2">
                            <a className="underline text-secondary hover:text-primary" href={downloadHref(v.id)}>Download</a>
                            {v.status === 'draft' && (
                              <Button size="sm" variant="outline" disabled={busy} onClick={() => submit(v.id)}>Submit for approval</Button>
                            )}
                          </span>
                        </li>
                      ))}
                    </ol>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="secondary" onClick={() => setAddVersionFor(addVersionFor === d.id ? null : d.id)}>
                        Add version
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => toggleHold(d)}>
                        {d.legalHold ? 'Release legal hold' : 'Place legal hold'}
                      </Button>
                    </div>

                    {addVersionFor === d.id && (
                      <div className="mt-3 flex flex-wrap items-end gap-2">
                        <input type="file" aria-label={`New version file for ${d.title}`} className="text-sm text-primary" onChange={onPick(setVersionFile)} />
                        <Button size="sm" disabled={busy} onClick={() => addVersion(d.id)}>Upload version</Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      </div>
    </main>
  );
}
