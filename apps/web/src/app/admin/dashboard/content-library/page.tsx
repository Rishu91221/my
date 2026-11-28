'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, Plus } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { BlockList, fromEditor, toEditor, type EditorBlock } from '@/components/content/BlockEditor';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Tab = 'videos' | 'blocks';
const labelClass = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-muted';
const selectClass =
  'h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary focus:outline-none focus:ring-2 focus:ring-brand/40';

type VideoRow = {
  id: number; title: string; provider: string; providerId: string | null; fileUrl: string | null;
  posterUrl: string | null; caption: string | null; transcript: string | null; durationSeconds: number | null;
};
type BlockRow = { id: number; name: string; description: string | null; blocks: unknown[] };

const VIDEO_BLANK = { id: null as number | null, title: '', provider: 'youtube', providerId: '', fileUrl: '', posterUrl: '', caption: '', transcript: '', durationSeconds: '' };

export default function ContentLibrary() {
  const [tab, setTab] = useState<Tab>('videos');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  return (
    <main className="container-page space-y-8 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
          </Link>
          <h1 className="mt-2 text-h2">Content library</h1>
          <p className="text-secondary">Videos with transcripts, and reusable blocks that editors insert into pages.</p>
        </div>
        <nav aria-label="Library sections" className="flex gap-2">
          {(['videos', 'blocks'] as Tab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => { setTab(t); setError(''); setNotice(''); }}
              aria-current={tab === t ? 'page' : undefined}
              className={`rounded-xl px-4 py-2 text-sm font-semibold ${tab === t ? 'bg-brand/10 text-primary' : 'text-secondary hover:text-primary'}`}
            >
              {t === 'videos' ? 'Videos' : 'Reusable blocks'}
            </button>
          ))}
        </nav>
      </div>

      {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 p-4 text-sm text-primary">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-brand-success/40 bg-brand-success/10 p-4 text-sm text-primary">{notice}</p>}

      {tab === 'videos'
        ? <VideosPanel onError={setError} onNotice={setNotice} />
        : <BlocksPanel onError={setError} onNotice={setNotice} />}
    </main>
  );
}

function VideosPanel({ onError, onNotice }: { onError: (m: string) => void; onNotice: (m: string) => void }) {
  const [rows, setRows] = useState<VideoRow[] | null>(null);
  const [form, setForm] = useState(VIDEO_BLANK);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');
  const [totp, setTotp] = useState('');
  const [deleting, setDeleting] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await adminApi<VideoRow[]>('/admin/videos'));
    } catch (e) {
      onError(errorMessage(e));
    }
  }, [onError]);

  useEffect(() => { void load(); }, [load]);

  const open = (v: VideoRow | null) => {
    setLocalError('');
    setEditing(true);
    setForm(v
      ? { id: v.id, title: v.title, provider: v.provider, providerId: v.providerId ?? '', fileUrl: v.fileUrl ?? '', posterUrl: v.posterUrl ?? '', caption: v.caption ?? '', transcript: v.transcript ?? '', durationSeconds: v.durationSeconds ? String(v.durationSeconds) : '' }
      : VIDEO_BLANK);
  };

  const save = async () => {
    setBusy(true);
    setLocalError('');
    const body = {
      title: form.title,
      provider: form.provider,
      providerId: form.provider === 'file' ? null : form.providerId.trim() || null,
      fileUrl: form.provider === 'file' ? form.fileUrl.trim() || null : null,
      posterUrl: form.posterUrl.trim() || null,
      caption: form.caption.trim() || null,
      transcript: form.transcript.trim() || null,
      durationSeconds: form.durationSeconds ? Number(form.durationSeconds) : null,
    };
    try {
      if (form.id === null) await adminApi('/admin/videos', { method: 'POST', body });
      else await adminApi(`/admin/videos/${form.id}`, { method: 'PUT', body });
      setEditing(false);
      onNotice('Video saved.');
      void load();
    } catch (e) {
      setLocalError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    const code = totp.trim();
    if (!/^\d{6,10}$/.test(code)) return setLocalError('Enter your 6-digit 2FA code to delete a video.');
    setBusy(true);
    try {
      await adminApi(`/admin/videos/${id}/delete`, { method: 'POST', body: { totpCode: code } });
      setDeleting(null);
      setTotp('');
      onNotice('Video removed. Case studies that used it no longer show it.');
      void load();
    } catch (e) {
      setLocalError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const set = (key: keyof typeof VIDEO_BLANK, value: string) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <div className="space-y-6">
      {localError && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 p-4 text-sm text-primary">{localError}</p>}
      <Card className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-primary">Videos</h2>
          {!editing && <Button onClick={() => open(null)}><Plus className="h-4 w-4" aria-hidden /> New video</Button>}
        </div>

        {editing && (
          <div className="grid gap-4 rounded-2xl border border-subtle bg-base/40 p-5 md:grid-cols-2">
            <label className="block"><span className={labelClass}>Title</span><Input maxLength={160} value={form.title} onChange={(e) => set('title', e.target.value)} /></label>
            <label className="block">
              <span className={labelClass}>Where it is hosted</span>
              <select className={selectClass} value={form.provider} onChange={(e) => set('provider', e.target.value)}>
                <option value="youtube">YouTube</option>
                <option value="vimeo">Vimeo</option>
                <option value="file">Uploaded file</option>
              </select>
            </label>
            {form.provider === 'file' ? (
              <label className="block md:col-span-2"><span className={labelClass}>File address (https, .mp4, .webm or .mov)</span><Input maxLength={500} value={form.fileUrl} onChange={(e) => set('fileUrl', e.target.value)} /></label>
            ) : (
              <label className="block md:col-span-2">
                <span className={labelClass}>{form.provider === 'youtube' ? 'YouTube video ID (the part after v=)' : 'Vimeo video ID (the number in the address)'}</span>
                <Input maxLength={20} value={form.providerId} onChange={(e) => set('providerId', e.target.value)} />
              </label>
            )}
            <label className="block"><span className={labelClass}>Poster image address (optional)</span><Input maxLength={500} value={form.posterUrl} onChange={(e) => set('posterUrl', e.target.value)} /></label>
            <label className="block"><span className={labelClass}>Duration in seconds (optional)</span><Input inputMode="numeric" maxLength={6} value={form.durationSeconds} onChange={(e) => set('durationSeconds', e.target.value.replace(/\D/g, ''))} /></label>
            <label className="block md:col-span-2"><span className={labelClass}>Caption (optional)</span><Input maxLength={300} value={form.caption} onChange={(e) => set('caption', e.target.value)} /></label>
            <label className="block md:col-span-2">
              <span className={labelClass}>Transcript {form.provider === 'file' ? '(required for an uploaded file)' : '(recommended)'}</span>
              <Textarea rows={6} maxLength={20000} value={form.transcript} onChange={(e) => set('transcript', e.target.value)} />
            </label>
            <div className="flex gap-3 md:col-span-2">
              <Button onClick={save} disabled={busy}>Save video</Button>
              <Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
            </div>
          </div>
        )}

        {!rows ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted" aria-label="Loading" />
        ) : rows.length === 0 ? (
          <p className="text-secondary">No videos yet.</p>
        ) : (
          <ul className="divide-y divide-subtle">
            {rows.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-4 py-3">
                <div>
                  <p className="font-medium text-primary">{v.title}</p>
                  <p className="text-sm text-muted">{v.provider === 'file' ? 'Uploaded file' : v.provider === 'youtube' ? 'YouTube' : 'Vimeo'} · {v.transcript ? 'Transcript added' : 'No transcript'}</p>
                </div>
                {deleting === v.id ? (
                  <div className="flex items-center gap-2">
                    <Input aria-label="2FA code" inputMode="numeric" maxLength={10} placeholder="2FA code" value={totp} onChange={(e) => setTotp(e.target.value)} className="h-9 w-36" />
                    <Button size="sm" variant="danger" onClick={() => remove(v.id)} disabled={busy}>Remove</Button>
                    <Button size="sm" variant="secondary" onClick={() => { setDeleting(null); setTotp(''); }}>Cancel</Button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => open(v)}>Edit</Button>
                    <Button size="sm" variant="ghost" onClick={() => setDeleting(v.id)}>Remove</Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function BlocksPanel({ onError, onNotice }: { onError: (m: string) => void; onNotice: (m: string) => void }) {
  const [rows, setRows] = useState<BlockRow[] | null>(null);
  const [id, setId] = useState<number | 'new' | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [blocks, setBlocks] = useState<EditorBlock[]>([]);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');

  const load = useCallback(async () => {
    try {
      setRows(await adminApi<BlockRow[]>('/admin/reusable-blocks'));
    } catch (e) {
      onError(errorMessage(e));
    }
  }, [onError]);

  useEffect(() => { void load(); }, [load]);

  const open = (b: BlockRow | null) => {
    setLocalError('');
    setId(b ? b.id : 'new');
    setName(b?.name ?? '');
    setDescription(b?.description ?? '');
    setBlocks(b ? b.blocks.map(toEditor) : []);
  };

  const save = async () => {
    setBusy(true);
    setLocalError('');
    const body = { name, description: description.trim() || null, blocks: blocks.map(fromEditor) };
    try {
      if (id === 'new') await adminApi('/admin/reusable-blocks', { method: 'POST', body });
      else await adminApi(`/admin/reusable-blocks/${id}`, { method: 'PUT', body });
      setId(null);
      onNotice('Reusable block saved. Pages that inserted an earlier copy keep their own version.');
      void load();
    } catch (e) {
      setLocalError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (target: number) => {
    setBusy(true);
    try {
      await adminApi(`/admin/reusable-blocks/${target}/delete`, { method: 'POST' });
      setId(null);
      onNotice('Reusable block removed.');
      void load();
    } catch (e) {
      setLocalError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {localError && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 p-4 text-sm text-primary">{localError}</p>}
      <Card className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-primary">Reusable blocks</h2>
          {id === null && <Button onClick={() => open(null)}><Plus className="h-4 w-4" aria-hidden /> New block</Button>}
        </div>

        {id !== null && (
          <div className="space-y-5 rounded-2xl border border-subtle bg-base/40 p-5">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block"><span className={labelClass}>Name (for editors)</span><Input maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label>
              <label className="block"><span className={labelClass}>Description (optional)</span><Input maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
            </div>
            <BlockList blocks={blocks} onChange={setBlocks} />
            <div className="flex flex-wrap gap-3">
              <Button onClick={save} disabled={busy}>Save block</Button>
              <Button variant="secondary" onClick={() => setId(null)}>Cancel</Button>
              {id !== 'new' && <Button variant="danger" onClick={() => remove(id)} disabled={busy}>Delete block</Button>}
            </div>
          </div>
        )}

        {!rows ? (
          <Loader2 className="h-5 w-5 animate-spin text-muted" aria-label="Loading" />
        ) : rows.length === 0 ? (
          <p className="text-secondary">No reusable blocks yet.</p>
        ) : (
          <ul className="divide-y divide-subtle">
            {rows.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="font-medium text-primary">{b.name}</p>
                  <p className="text-sm text-muted">{b.description ?? `${b.blocks.length} blocks`}</p>
                </div>
                <Button variant="secondary" size="sm" onClick={() => open(b)}>Edit</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
