'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, Plus } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';
import { suggestSlug } from '@/lib/blog';

type Row = { id: number; slug: string; title: string; clientName: string | null; status: string; featured: boolean; publishedAt: string | null; updatedAt: string };
type Full = {
  id: number; slug: string; title: string; clientName: string | null; industry: string | null; summary: string;
  challenge: string | null; approach: string | null; outcome: string | null;
  metrics: { label: string; value: string }[]; technologies: string[]; services: string[];
  heroUrl: string | null; gallery: string[]; videoId: number | null; featured: boolean; sortOrder: number;
  status: string; publishedAt: string | null;
};
type Video = { id: number; title: string };
type Media = { id: number; url: string; title: string | null };

type Form = {
  slug: string; title: string; clientName: string; industry: string; summary: string;
  challenge: string; approach: string; outcome: string; metricsText: string;
  technologies: string; services: string; heroUrl: string; galleryText: string;
  videoId: string; featured: boolean; sortOrder: string;
};

const labelClass = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-muted';
const selectClass =
  'h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary focus:outline-none focus:ring-2 focus:ring-brand/40';
const STATUS_CLASS: Record<string, string> = { draft: 'text-secondary', published: 'text-brand-success', archived: 'text-brand-danger' };
const blank: Form = {
  slug: '', title: '', clientName: '', industry: '', summary: '', challenge: '', approach: '', outcome: '',
  metricsText: '', technologies: '', services: '', heroUrl: '', galleryText: '', videoId: '', featured: false, sortOrder: '0',
};

const splitList = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

function toPayload(f: Form) {
  return {
    slug: f.slug,
    title: f.title,
    clientName: f.clientName.trim() || null,
    industry: f.industry.trim() || null,
    summary: f.summary,
    challenge: f.challenge.trim() || null,
    approach: f.approach.trim() || null,
    outcome: f.outcome.trim() || null,
    metrics: lines(f.metricsText)
      .map((l) => l.split('|').map((p) => p.trim()))
      .filter((p) => p.length === 2 && p[0] && p[1])
      .map(([label, value]) => ({ label, value })),
    technologies: splitList(f.technologies),
    services: splitList(f.services),
    heroUrl: f.heroUrl.trim() || null,
    gallery: lines(f.galleryText),
    videoId: f.videoId ? Number(f.videoId) : null,
    featured: f.featured,
    sortOrder: Number(f.sortOrder) || 0,
  };
}

function toForm(c: Full): Form {
  return {
    slug: c.slug,
    title: c.title,
    clientName: c.clientName ?? '',
    industry: c.industry ?? '',
    summary: c.summary,
    challenge: c.challenge ?? '',
    approach: c.approach ?? '',
    outcome: c.outcome ?? '',
    metricsText: c.metrics.map((m) => `${m.label} | ${m.value}`).join('\n'),
    technologies: c.technologies.join(', '),
    services: c.services.join(', '),
    heroUrl: c.heroUrl ?? '',
    galleryText: c.gallery.join('\n'),
    videoId: c.videoId ? String(c.videoId) : '',
    featured: c.featured,
    sortOrder: String(c.sortOrder),
  };
}

export default function CaseStudiesAdmin() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [videos, setVideos] = useState<Video[]>([]);
  const [media, setMedia] = useState<Media[]>([]);
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const [r, v, m] = await Promise.all([
        adminApi<Row[]>('/admin/case-studies'),
        adminApi<Video[]>('/admin/videos'),
        adminApi<Media[]>('/admin/media'),
      ]);
      setRows(r);
      setVideos(v);
      setMedia(m);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <main className="container-page space-y-8 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          {editing === null ? (
            <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary">
              <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
            </Link>
          ) : (
            <button type="button" onClick={() => setEditing(null)} className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary">
              <ArrowLeft className="h-4 w-4" aria-hidden /> All case studies
            </button>
          )}
          <h1 className="mt-2 text-h2">Case studies</h1>
          <p className="text-secondary">The portfolio: the problem, the approach and the measured result. Publishing needs your 2FA code.</p>
        </div>
        {editing === null && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden /> New case study</Button>}
      </div>

      {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 p-4 text-sm text-primary">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-brand-success/40 bg-brand-success/10 p-4 text-sm text-primary">{notice}</p>}

      {editing === null ? (
        <Card className="space-y-4">
          {!rows ? (
            <Loader2 className="h-5 w-5 animate-spin text-muted" aria-label="Loading" />
          ) : rows.length === 0 ? (
            <p className="text-secondary">No case studies yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-muted">
                  <tr>
                    <th className="py-2 pr-4 font-semibold">Title</th>
                    <th className="py-2 pr-4 font-semibold">Client</th>
                    <th className="py-2 pr-4 font-semibold">Status</th>
                    <th className="py-2 pr-4 font-semibold">Featured</th>
                    <th className="py-2 pr-4 font-semibold">Published</th>
                    <th className="py-2 font-semibold"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-t border-subtle">
                      <td className="py-3 pr-4 font-medium text-primary">{r.title}</td>
                      <td className="py-3 pr-4 text-secondary">{r.clientName ?? '—'}</td>
                      <td className="py-3 pr-4"><Badge className={STATUS_CLASS[r.status] ?? ''}>{r.status}</Badge></td>
                      <td className="py-3 pr-4 text-secondary">{r.featured ? 'Yes' : 'No'}</td>
                      <td className="py-3 pr-4 text-secondary">{r.publishedAt ? formatDate(r.publishedAt) : '—'}</td>
                      <td className="py-3 text-right">
                        <Button variant="secondary" size="sm" onClick={() => setEditing(r.id)}>Edit</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <CaseEditor
          id={editing}
          videos={videos}
          media={media}
          onChanged={() => void load()}
          onMessage={(m) => setNotice(m)}
          onError={(m) => setError(m)}
        />
      )}
    </main>
  );
}

function CaseEditor({
  id, videos, media, onChanged, onMessage, onError,
}: {
  id: number | 'new';
  videos: Video[];
  media: Media[];
  onChanged: () => void;
  onMessage: (m: string) => void;
  onError: (m: string) => void;
}) {
  const isNew = id === 'new';
  const [form, setForm] = useState<Form>(blank);
  const [recordId, setRecordId] = useState<number | null>(isNew ? null : id);
  const [status, setStatus] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [loading, setLoading] = useState(!isNew);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');
  const [totp, setTotp] = useState('');

  useEffect(() => {
    if (isNew) return;
    adminApi<Full>(`/admin/case-studies/${id}`)
      .then((c) => {
        setForm(toForm(c));
        setStatus(c.status);
      })
      .catch((e) => setLocalError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [id, isNew]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));
  const setTitle = (title: string) => setForm((f) => ({ ...f, title, slug: slugTouched ? f.slug : suggestSlug(title) }));

  const save = async () => {
    setBusy(true);
    setLocalError('');
    onError('');
    try {
      const body = toPayload(form);
      const saved = recordId === null
        ? await adminApi<Full>('/admin/case-studies', { method: 'POST', body })
        : await adminApi<Full>(`/admin/case-studies/${recordId}`, { method: 'PUT', body });
      setRecordId(saved.id);
      setStatus(saved.status);
      onMessage(status === 'published' ? 'Saved. Editing a published case study returns it to draft until you publish it again.' : 'Saved.');
      onChanged();
    } catch (e) {
      setLocalError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const act = async (path: string, extra: Record<string, unknown>, done: string) => {
    if (recordId === null) return setLocalError('Save the case study first.');
    const code = totp.trim();
    if (!/^\d{6,10}$/.test(code)) return setLocalError('Enter your 6-digit 2FA code first.');
    setBusy(true);
    setLocalError('');
    try {
      const c = await adminApi<Full>(`/admin/case-studies/${recordId}/${path}`, { method: 'POST', body: { totpCode: code, ...extra } });
      setStatus(c.status);
      setTotp('');
      onMessage(done);
      onChanged();
    } catch (e) {
      setLocalError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Loader2 className="h-5 w-5 animate-spin text-muted" aria-label="Loading case study" />;

  const archived = status === 'archived';
  const live = status === 'published';

  return (
    <div className="space-y-6">
      {localError && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 p-4 text-sm text-primary">{localError}</p>}
      {status && <Badge className={STATUS_CLASS[status] ?? ''}>{status}</Badge>}

      <Card className="space-y-5">
        <h2 className="font-semibold text-primary">Project</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block"><span className={labelClass}>Title</span><Input maxLength={160} value={form.title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="block"><span className={labelClass}>Address (slug)</span><Input maxLength={80} value={form.slug} onChange={(e) => { setSlugTouched(true); set('slug', e.target.value.toLowerCase()); }} /></label>
          <label className="block"><span className={labelClass}>Client</span><Input maxLength={120} value={form.clientName} onChange={(e) => set('clientName', e.target.value)} /></label>
          <label className="block"><span className={labelClass}>Industry</span><Input maxLength={80} value={form.industry} onChange={(e) => set('industry', e.target.value)} /></label>
          <label className="block md:col-span-2"><span className={labelClass}>Summary (shown on the list)</span><Textarea rows={2} maxLength={400} value={form.summary} onChange={(e) => set('summary', e.target.value)} /></label>
          <label className="block"><span className={labelClass}>Sort order (lower first)</span><Input inputMode="numeric" maxLength={4} value={form.sortOrder} onChange={(e) => set('sortOrder', e.target.value.replace(/\D/g, ''))} /></label>
          <label className="flex items-center gap-2 self-end pb-3 text-sm text-primary">
            <input type="checkbox" checked={form.featured} onChange={(e) => set('featured', e.target.checked)} /> Featured on the portfolio
          </label>
        </div>
      </Card>

      <Card className="space-y-5">
        <h2 className="font-semibold text-primary">The story</h2>
        <label className="block"><span className={labelClass}>The challenge</span><Textarea rows={4} maxLength={4000} value={form.challenge} onChange={(e) => set('challenge', e.target.value)} /></label>
        <label className="block"><span className={labelClass}>Our approach</span><Textarea rows={4} maxLength={4000} value={form.approach} onChange={(e) => set('approach', e.target.value)} /></label>
        <label className="block"><span className={labelClass}>The outcome (required to publish)</span><Textarea rows={4} maxLength={4000} value={form.outcome} onChange={(e) => set('outcome', e.target.value)} /></label>
      </Card>

      <Card className="space-y-5">
        <h2 className="font-semibold text-primary">Results and detail</h2>
        <label className="block">
          <span className={labelClass}>Measured results (one per line: label | value, up to 6)</span>
          <Textarea rows={3} value={form.metricsText} placeholder="Conversion | +38%" onChange={(e) => set('metricsText', e.target.value)} />
        </label>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block"><span className={labelClass}>Technologies (comma separated)</span><Input maxLength={800} value={form.technologies} onChange={(e) => set('technologies', e.target.value)} /></label>
          <label className="block"><span className={labelClass}>Services (comma separated)</span><Input maxLength={800} value={form.services} onChange={(e) => set('services', e.target.value)} /></label>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className={labelClass}>Hero image address</span>
            <Input maxLength={500} value={form.heroUrl} onChange={(e) => set('heroUrl', e.target.value)} />
          </label>
          <label className="block">
            <span className={labelClass}>Or pick from the media library</span>
            <select className={selectClass} value="" onChange={(e) => e.target.value && set('heroUrl', e.target.value)}>
              <option value="">Choose an image</option>
              {media.map((m) => <option key={m.id} value={m.url}>{m.title ?? m.url}</option>)}
            </select>
          </label>
        </div>
        <label className="block">
          <span className={labelClass}>Gallery (one image address per line, up to 12)</span>
          <Textarea rows={3} value={form.galleryText} onChange={(e) => set('galleryText', e.target.value)} />
        </label>
        <label className="block">
          <span className={labelClass}>Video</span>
          <select className={selectClass} value={form.videoId} onChange={(e) => set('videoId', e.target.value)}>
            <option value="">No video</option>
            {videos.map((v) => <option key={v.id} value={v.id}>{v.title}</option>)}
          </select>
        </label>
      </Card>

      <Card className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-primary">Save and publish</h2>
          <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save draft'}</Button>
        </div>
        <p className="text-sm text-secondary">Publishing sends the last saved version. Publishing, unpublishing and archiving need a fresh 2FA code.</p>
        <Input aria-label="2FA code" inputMode="numeric" maxLength={10} placeholder="2FA code" value={totp} onChange={(e) => setTotp(e.target.value)} className="max-w-xs" />
        <div className="flex flex-wrap gap-3">
          <Button disabled={busy || archived || live} onClick={() => act('publish', {}, 'Published to the portfolio.')}>Publish</Button>
          {live && <Button variant="secondary" disabled={busy} onClick={() => act('unpublish', {}, 'Moved back to draft.')}>Move to draft</Button>}
          {archived
            ? <Button variant="secondary" disabled={busy} onClick={() => act('archive', { archived: false }, 'Restored as a draft.')}>Restore as draft</Button>
            : <Button variant="danger" disabled={busy || recordId === null} onClick={() => act('archive', { archived: true }, 'Archived. It is no longer on the site.')}>Archive</Button>}
        </div>
      </Card>
    </div>
  );
}
