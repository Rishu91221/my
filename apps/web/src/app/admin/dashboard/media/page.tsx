'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Copy, Loader2, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';

type MediaRow = {
  id: number;
  url: string;
  mimeType: string;
  sizeBytes: number;
  alt: string;
  title: string | null;
  folder: string;
  decorative: boolean;
  createdAt: string;
};

const labelClass = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-muted';
const selectClass =
  'h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary focus:outline-none focus:ring-2 focus:ring-brand/40';
const FOLDER = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Uploads need multipart form data, so this sends the file directly through the same-origin proxy. */
async function uploadImage(file: File, meta: { alt: string; title: string; folder: string; decorative: boolean }): Promise<MediaRow> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('alt', meta.alt);
  fd.append('title', meta.title);
  fd.append('folder', meta.folder);
  fd.append('decorative', meta.decorative ? 'true' : 'false');
  const res = await fetch('/api/v1/admin/media', { method: 'POST', body: fd, cache: 'no-store' });
  const data = (await res.json().catch(() => ({}))) as { message?: string | string[] } & Partial<MediaRow>;
  if (!res.ok) {
    throw new Error(Array.isArray(data.message) ? data.message.join(', ') : data.message || 'Upload failed');
  }
  return data as MediaRow;
}

export default function MediaLibrary() {
  const [rows, setRows] = useState<MediaRow[] | null>(null);
  const [folder, setFolder] = useState<string>('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [upload, setUpload] = useState({ alt: '', title: '', folder: 'general', decorative: false });
  const [editing, setEditing] = useState<MediaRow | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [totp, setTotp] = useState('');

  const load = useCallback(async () => {
    try {
      const query = folder ? `?folder=${encodeURIComponent(folder)}` : '';
      setRows(await adminApi<MediaRow[]>(`/admin/media${query}`));
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [folder]);

  useEffect(() => {
    void load();
  }, [load]);

  const folders = rows ? Array.from(new Set(rows.map((r) => r.folder))).sort() : [];

  const onUpload = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!file) return setError('Choose an image to upload.');
    if (!upload.decorative && upload.alt.trim() === '') {
      return setError('Describe the image for people who cannot see it, or mark it as decorative.');
    }
    if (!FOLDER.test(upload.folder)) return setError('Folder must use lower-case letters, numbers and single hyphens.');
    setBusy(true);
    try {
      await uploadImage(file, { ...upload, alt: upload.alt.trim(), title: upload.title.trim() });
      setNotice('Image added to the library.');
      setFile(null);
      setFileKey((k) => k + 1);
      setUpload({ alt: '', title: '', folder: upload.folder, decorative: false });
      void load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    setBusy(true);
    setError('');
    try {
      await adminApi(`/admin/media/${editing.id}`, {
        method: 'PUT',
        body: { alt: editing.alt, title: editing.title ?? '', folder: editing.folder, decorative: editing.decorative },
      });
      setEditing(null);
      setNotice('Details saved.');
      void load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    const code = totp.trim();
    if (!/^\d{6,10}$/.test(code)) return setError('Enter your 6-digit 2FA code to delete an image.');
    setBusy(true);
    setError('');
    try {
      await adminApi(`/admin/media/${id}/delete`, { method: 'POST', body: { totpCode: code } });
      setDeleting(null);
      setTotp('');
      setNotice('Image removed from the library. Pages that use its address keep working.');
      void load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="container-page space-y-8 py-12">
      <div>
        <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
        </Link>
        <h1 className="mt-2 text-h2">Media library</h1>
        <p className="text-secondary">Images for pages, articles and case studies. Every image needs a description, unless it is decorative.</p>
      </div>

      {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 p-4 text-sm text-primary">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-brand-success/40 bg-brand-success/10 p-4 text-sm text-primary">{notice}</p>}

      <Card className="space-y-5">
        <h2 className="font-semibold text-primary">Add an image</h2>
        <form onSubmit={onUpload} className="grid gap-4 md:grid-cols-2">
          <label className="block md:col-span-2">
            <span className={labelClass}>Image file (JPG, PNG, WEBP, AVIF or GIF, up to 5 MB)</span>
            <input
              key={fileKey}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-secondary file:mr-4 file:rounded-xl file:border-0 file:bg-surface file:px-4 file:py-2 file:font-semibold file:text-primary"
            />
          </label>
          <label className="block">
            <span className={labelClass}>Description (for screen readers)</span>
            <Textarea rows={2} maxLength={200} value={upload.alt} disabled={upload.decorative} onChange={(e) => setUpload({ ...upload, alt: e.target.value })} />
          </label>
          <div className="space-y-4">
            <label className="block">
              <span className={labelClass}>Title (optional)</span>
              <Input maxLength={160} value={upload.title} onChange={(e) => setUpload({ ...upload, title: e.target.value })} />
            </label>
            <label className="block">
              <span className={labelClass}>Folder</span>
              <Input maxLength={40} value={upload.folder} onChange={(e) => setUpload({ ...upload, folder: e.target.value.toLowerCase() })} />
            </label>
            <label className="flex items-center gap-2 text-sm text-primary">
              <input type="checkbox" checked={upload.decorative} onChange={(e) => setUpload({ ...upload, decorative: e.target.checked })} />
              Decorative (no description needed)
            </label>
          </div>
          <div className="md:col-span-2">
            <Button type="submit" disabled={busy}>{busy ? 'Uploading…' : 'Add to library'}</Button>
          </div>
        </form>
      </Card>

      <Card className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-primary">Images</h2>
          <select aria-label="Filter by folder" className={`${selectClass} max-w-xs`} value={folder} onChange={(e) => setFolder(e.target.value)}>
            <option value="">All folders</option>
            {folders.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>

        {!rows ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted" aria-label="Loading" />
        ) : rows.length === 0 ? (
          <p className="text-secondary">No images yet.</p>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((r) => (
              <li key={r.id} className="space-y-3 rounded-2xl border border-subtle bg-base/40 p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={r.url} alt={r.decorative ? '' : r.alt} loading="lazy" className="aspect-[4/3] w-full rounded-xl object-cover" />
                <div className="space-y-1 text-sm">
                  <p className="font-medium text-primary">{r.title ?? 'Untitled'}</p>
                  <p className="text-muted">{r.folder} · {r.mimeType.replace('image/', '').toUpperCase()} · {Math.round(r.sizeBytes / 1024)} KB · {formatDate(r.createdAt)}</p>
                  <p className="text-secondary">{r.decorative ? 'Decorative' : r.alt || 'No description'}</p>
                </div>

                {editing?.id === r.id ? (
                  <div className="space-y-3">
                    <Textarea aria-label="Description" rows={2} maxLength={200} disabled={editing.decorative} value={editing.alt} onChange={(e) => setEditing({ ...editing, alt: e.target.value })} />
                    <Input aria-label="Title" maxLength={160} value={editing.title ?? ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
                    <Input aria-label="Folder" maxLength={40} value={editing.folder} onChange={(e) => setEditing({ ...editing, folder: e.target.value.toLowerCase() })} />
                    <label className="flex items-center gap-2 text-sm text-primary">
                      <input type="checkbox" checked={editing.decorative} onChange={(e) => setEditing({ ...editing, decorative: e.target.checked })} />
                      Decorative
                    </label>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={saveEdit} disabled={busy}>Save</Button>
                      <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                    </div>
                  </div>
                ) : deleting === r.id ? (
                  <div className="space-y-3">
                    <Input aria-label="2FA code" inputMode="numeric" maxLength={10} placeholder="2FA code" value={totp} onChange={(e) => setTotp(e.target.value)} />
                    <div className="flex gap-2">
                      <Button size="sm" variant="danger" onClick={() => remove(r.id)} disabled={busy}>Remove</Button>
                      <Button size="sm" variant="secondary" onClick={() => { setDeleting(null); setTotp(''); }}>Cancel</Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEditing(r)}>Edit details</Button>
                    <Button size="sm" variant="ghost" onClick={() => navigator.clipboard?.writeText(r.url)} aria-label="Copy image address">
                      <Copy className="h-4 w-4" aria-hidden /> Copy address
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setDeleting(r.id)} aria-label="Remove image">
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}
