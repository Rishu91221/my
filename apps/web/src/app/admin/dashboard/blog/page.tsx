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
import { BlockList, fromEditor, toEditor, type EditorBlock } from '@/components/content/BlockEditor';

type ArticleRow = {
  id: number;
  title: string;
  slug: string;
  status: string;
  publishedAt: string | null;
  updatedAt: string;
  categoryName: string | null;
  authorName: string;
};
type FullArticle = {
  id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  status: string;
  publishedAt: string | null;
  coverImage: string | null;
  categoryId: number | null;
  authorId: number;
  metaTitle: string | null;
  metaDescription: string | null;
  body: unknown[];
};
type Author = { id: number; name: string; slug: string; role: string | null; bio: string | null; avatarUrl: string | null };
type Category = { id: number; name: string; slug: string; description: string | null };


type Form = {
  title: string;
  slug: string;
  excerpt: string;
  categoryId: string;
  authorId: string;
  coverImage: string;
  metaTitle: string;
  metaDescription: string;
  body: EditorBlock[];
};

type Tab = 'articles' | 'authors' | 'categories';
type Status = 'draft' | 'scheduled' | 'published' | 'archived';

const selectClass =
  'h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary focus:outline-none focus:ring-2 focus:ring-brand/40';
const labelClass = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-muted';
const STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  published: 'Published',
  archived: 'Archived',
};
const STATUS_CLASS: Record<string, string> = {
  draft: 'text-secondary',
  scheduled: 'text-brand-warning',
  published: 'text-brand-success',
  archived: 'text-brand-danger',
};

function emptyForm(authorId: string): Form {
  return {
    title: '',
    slug: '',
    excerpt: '',
    categoryId: '',
    authorId,
    coverImage: '',
    metaTitle: '',
    metaDescription: '',
    body: [],
  };
}

function toPayload(f: Form) {
  return {
    title: f.title,
    slug: f.slug,
    excerpt: f.excerpt.trim() || null,
    categoryId: f.categoryId ? Number(f.categoryId) : null,
    authorId: Number(f.authorId),
    coverImage: f.coverImage.trim() || null,
    metaTitle: f.metaTitle.trim() || null,
    metaDescription: f.metaDescription.trim() || null,
    body: f.body.map(fromEditor),
  };
}

/** The blog screen: articles with publishing, plus the authors and categories that articles are filed under. */
export default function BlogAdmin() {
  const [tab, setTab] = useState<Tab>('articles');
  const [articles, setArticles] = useState<ArticleRow[] | null>(null);
  const [authors, setAuthors] = useState<Author[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<number | 'new' | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, au, ca] = await Promise.all([
        adminApi<ArticleRow[]>('/admin/blog/articles'),
        adminApi<Author[]>('/admin/blog/authors'),
        adminApi<Category[]>('/admin/blog/categories'),
      ]);
      setArticles(a);
      setAuthors(au);
      setCategories(ca);
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const tabButton = (value: Tab, label: string) => (
    <button
      type="button"
      onClick={() => {
        setTab(value);
        setEditing(null);
      }}
      className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
        tab === value ? 'bg-brand/10 text-primary' : 'text-secondary hover:text-primary'
      }`}
      aria-current={tab === value ? 'page' : undefined}
    >
      {label}
    </button>
  );

  return (
    <main className="container-page space-y-8 py-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
          </Link>
          <h1 className="mt-2 text-h2">Blog</h1>
          <p className="text-secondary">Articles, authors and categories. Publishing needs your 2FA code.</p>
        </div>
        <nav aria-label="Blog sections" className="flex gap-2">
          {tabButton('articles', 'Articles')}
          {tabButton('authors', 'Authors')}
          {tabButton('categories', 'Categories')}
        </nav>
      </div>

      {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 p-4 text-sm text-primary">{error}</p>}

      {tab === 'articles' && editing === null && (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-primary">All articles</h2>
            <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden /> New article</Button>
          </div>
          {!articles ? (
            <Loader2 className="h-5 w-5 animate-spin text-muted" aria-label="Loading" />
          ) : articles.length === 0 ? (
            <p className="text-secondary">No articles yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-muted">
                  <tr>
                    <th className="py-2 pr-4 font-semibold">Title</th>
                    <th className="py-2 pr-4 font-semibold">Status</th>
                    <th className="py-2 pr-4 font-semibold">Author</th>
                    <th className="py-2 pr-4 font-semibold">Category</th>
                    <th className="py-2 pr-4 font-semibold">Publish time</th>
                    <th className="py-2 font-semibold"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {articles.map((a) => (
                    <tr key={a.id} className="border-t border-subtle">
                      <td className="py-3 pr-4 font-medium text-primary">{a.title}</td>
                      <td className="py-3 pr-4"><Badge className={STATUS_CLASS[a.status] ?? ''}>{STATUS_LABEL[a.status] ?? a.status}</Badge></td>
                      <td className="py-3 pr-4 text-secondary">{a.authorName}</td>
                      <td className="py-3 pr-4 text-secondary">{a.categoryName ?? '—'}</td>
                      <td className="py-3 pr-4 text-secondary">{a.publishedAt ? formatDate(a.publishedAt) : '—'}</td>
                      <td className="py-3 text-right">
                        <Button variant="secondary" size="sm" onClick={() => setEditing(a.id)}>Edit</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === 'articles' && editing !== null && (
        <ArticleEditor
          id={editing}
          authors={authors}
          categories={categories}
          onChanged={() => void load()}
          onBack={() => setEditing(null)}
        />
      )}

      {tab === 'authors' && <AuthorsPanel authors={authors} onChanged={() => void load()} />}
      {tab === 'categories' && <CategoriesPanel categories={categories} onChanged={() => void load()} />}
    </main>
  );
}

function ArticleEditor({
  id,
  authors,
  categories,
  onChanged,
  onBack,
}: {
  id: number | 'new';
  authors: Author[];
  categories: Category[];
  onChanged: () => void;
  onBack: () => void;
}) {
  const isNew = id === 'new';
  const [form, setForm] = useState<Form>(() => emptyForm(''));
  const [articleId, setArticleId] = useState<number | null>(isNew ? null : id);
  const [status, setStatus] = useState<Status | null>(null);
  const [publishedAt, setPublishedAt] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [loading, setLoading] = useState(!isNew);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [totp, setTotp] = useState('');
  const [scheduleAt, setScheduleAt] = useState('');

  useEffect(() => {
    if (isNew) return;
    adminApi<FullArticle>(`/admin/blog/articles/${id}`)
      .then((a) => {
        setForm({
          title: a.title,
          slug: a.slug,
          excerpt: a.excerpt ?? '',
          categoryId: a.categoryId ? String(a.categoryId) : '',
          authorId: String(a.authorId),
          coverImage: a.coverImage ?? '',
          metaTitle: a.metaTitle ?? '',
          metaDescription: a.metaDescription ?? '',
          body: a.body.map(toEditor),
        });
        setStatus(a.status as Status);
        setPublishedAt(a.publishedAt);
      })
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false));
  }, [id, isNew]);

  // A new article starts with the first author selected, once the author list has loaded.
  useEffect(() => {
    if (isNew && form.authorId === '' && authors.length > 0) {
      setForm((f) => ({ ...f, authorId: String(authors[0].id) }));
    }
  }, [authors, isNew, form.authorId]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }));

  const setTitle = (title: string) => {
    setForm((f) => ({ ...f, title, slug: slugTouched ? f.slug : suggestSlug(title) }));
  };

  const save = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    const wasLive = status === 'published' || status === 'scheduled';
    try {
      const body = toPayload(form);
      const saved =
        articleId === null
          ? await adminApi<FullArticle>('/admin/blog/articles', { method: 'POST', body })
          : await adminApi<FullArticle>(`/admin/blog/articles/${articleId}`, { method: 'PUT', body });
      setArticleId(saved.id);
      setStatus(saved.status as Status);
      setPublishedAt(saved.publishedAt);
      setMessage(
        wasLive
          ? 'Saved. Editing a live article returns it to draft, so it is off the site until you publish it again.'
          : 'Saved.',
      );
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const requireCode = (): string | null => {
    const code = totp.trim();
    if (!/^\d{6,10}$/.test(code)) {
      setError('Enter your 6-digit 2FA code first.');
      return null;
    }
    return code;
  };

  const runAction = async (path: string, extra: Record<string, unknown>, success: (a: FullArticle) => string) => {
    if (articleId === null) {
      setError('Save the article first.');
      return;
    }
    const code = requireCode();
    if (!code) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const a = await adminApi<FullArticle>(`/admin/blog/articles/${articleId}/${path}`, {
        method: 'POST',
        body: { totpCode: code, ...extra },
      });
      setStatus(a.status as Status);
      setPublishedAt(a.publishedAt);
      setTotp('');
      setMessage(success(a));
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const publishNow = () => runAction('publish', {}, () => 'Published.');

  const schedule = () => {
    if (!scheduleAt) {
      setError('Choose a date and time to schedule.');
      return;
    }
    const when = new Date(scheduleAt);
    if (Number.isNaN(when.getTime())) {
      setError('That date and time is not valid.');
      return;
    }
    void runAction('publish', { at: when.toISOString() }, (a) => `Scheduled for ${formatDate(a.publishedAt)}.`);
  };

  const unpublish = () => runAction('unpublish', {}, () => 'Moved back to draft. It is no longer on the site.');
  const archive = () => runAction('archive', { archived: true }, () => 'Archived. It is no longer on the site.');
  const restore = () => runAction('archive', { archived: false }, () => 'Restored as a draft.');

  if (loading) return <Loader2 className="h-5 w-5 animate-spin text-muted" aria-label="Loading article" />;

  const archived = status === 'archived';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary">
          <ArrowLeft className="h-4 w-4" aria-hidden /> All articles
        </button>
        {status && <Badge className={STATUS_CLASS[status] ?? ''}>{STATUS_LABEL[status] ?? status}{publishedAt ? ` · ${formatDate(publishedAt)}` : ''}</Badge>}
      </div>

      {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 p-4 text-sm text-primary">{error}</p>}
      {message && <p role="status" className="rounded-xl border border-brand-success/40 bg-brand-success/10 p-4 text-sm text-primary">{message}</p>}

      <Card className="space-y-5">
        <h2 className="font-semibold text-primary">Article</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className={labelClass}>Title</span>
            <Input maxLength={160} value={form.title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="block">
            <span className={labelClass}>Address (slug)</span>
            <Input
              maxLength={80}
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                set('slug', e.target.value.toLowerCase());
              }}
            />
          </label>
          <label className="block">
            <span className={labelClass}>Author</span>
            <select className={selectClass} value={form.authorId} onChange={(e) => set('authorId', e.target.value)}>
              {authors.length === 0 && <option value="">Add an author first</option>}
              {authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>Category</span>
            <select className={selectClass} value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
              <option value="">No category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="block md:col-span-2">
            <span className={labelClass}>Excerpt (shown on the list page)</span>
            <Textarea rows={2} maxLength={300} value={form.excerpt} onChange={(e) => set('excerpt', e.target.value)} />
          </label>
          <label className="block md:col-span-2">
            <span className={labelClass}>Cover image (a path such as /images/cover.jpg, or an https address)</span>
            <Input maxLength={500} value={form.coverImage} onChange={(e) => set('coverImage', e.target.value)} />
          </label>
          <label className="block">
            <span className={labelClass}>Search title (optional)</span>
            <Input maxLength={70} value={form.metaTitle} onChange={(e) => set('metaTitle', e.target.value)} />
          </label>
          <label className="block">
            <span className={labelClass}>Search description (optional)</span>
            <Input maxLength={160} value={form.metaDescription} onChange={(e) => set('metaDescription', e.target.value)} />
          </label>
        </div>
      </Card>

      <Card className="space-y-5">
        <h2 className="font-semibold text-primary">Content</h2>
        <BlockList blocks={form.body} onChange={(body) => set('body', body)} />
      </Card>

      <Card className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold text-primary">Save and publish</h2>
          <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save draft'}</Button>
        </div>
        <p className="text-sm text-secondary">
          Publishing sends the last saved version. Save first. Publishing, scheduling, unpublishing and archiving need a fresh 2FA code.
        </p>
        <div className="grid gap-4 md:grid-cols-3">
          <label className="block">
            <span className={labelClass}>2FA code</span>
            <Input inputMode="numeric" maxLength={10} placeholder="123456" value={totp} onChange={(e) => setTotp(e.target.value)} />
          </label>
          <label className="block">
            <span className={labelClass}>Schedule for (optional)</span>
            <Input type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button onClick={publishNow} disabled={busy || archived}>Publish now</Button>
          <Button variant="secondary" onClick={schedule} disabled={busy || archived}>Schedule</Button>
          {(status === 'published' || status === 'scheduled') && (
            <Button variant="secondary" onClick={unpublish} disabled={busy}>Move to draft</Button>
          )}
          {archived ? (
            <Button variant="secondary" onClick={restore} disabled={busy}>Restore as draft</Button>
          ) : (
            <Button variant="danger" onClick={archive} disabled={busy || articleId === null}>Archive</Button>
          )}
        </div>
      </Card>
    </div>
  );
}

function AuthorsPanel({ authors, onChanged }: { authors: Author[]; onChanged: () => void }) {
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [form, setForm] = useState({ name: '', slug: '', role: '', bio: '', avatarUrl: '' });
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const open = (a: Author | null) => {
    setEditing(a ? a.id : 'new');
    setSlugTouched(!!a);
    setError('');
    setForm({
      name: a?.name ?? '',
      slug: a?.slug ?? '',
      role: a?.role ?? '',
      bio: a?.bio ?? '',
      avatarUrl: a?.avatarUrl ?? '',
    });
  };

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const body = { name: form.name, slug: form.slug, role: form.role || null, bio: form.bio || null, avatarUrl: form.avatarUrl || null };
      if (editing === 'new') await adminApi('/admin/blog/authors', { method: 'POST', body });
      else await adminApi(`/admin/blog/authors/${editing}`, { method: 'PUT', body });
      setEditing(null);
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-primary">Authors</h2>
        {editing === null && <Button onClick={() => open(null)}><Plus className="h-4 w-4" aria-hidden /> New author</Button>}
      </div>
      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
      {editing !== null && (
        <div className="grid gap-4 rounded-2xl border border-subtle bg-base/40 p-5 md:grid-cols-2">
          <label className="block">
            <span className={labelClass}>Name</span>
            <Input maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value, slug: slugTouched ? form.slug : suggestSlug(e.target.value) })} />
          </label>
          <label className="block">
            <span className={labelClass}>Address (slug)</span>
            <Input maxLength={80} value={form.slug} onChange={(e) => { setSlugTouched(true); setForm({ ...form, slug: e.target.value.toLowerCase() }); }} />
          </label>
          <label className="block">
            <span className={labelClass}>Role (optional)</span>
            <Input maxLength={120} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} />
          </label>
          <label className="block">
            <span className={labelClass}>Photo address (optional)</span>
            <Input maxLength={500} value={form.avatarUrl} onChange={(e) => setForm({ ...form, avatarUrl: e.target.value })} />
          </label>
          <label className="block md:col-span-2">
            <span className={labelClass}>Bio (optional)</span>
            <Textarea rows={3} maxLength={1000} value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          </label>
          <div className="flex gap-3 md:col-span-2">
            <Button onClick={save} disabled={busy}>Save author</Button>
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
          </div>
        </div>
      )}
      <ul className="divide-y divide-subtle">
        {authors.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-4 py-3">
            <div>
              <p className="font-medium text-primary">{a.name}</p>
              <p className="text-sm text-muted">{a.role ?? a.slug}</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => open(a)}>Edit</Button>
          </li>
        ))}
        {authors.length === 0 && <li className="py-3 text-secondary">No authors yet.</li>}
      </ul>
    </Card>
  );
}

function CategoriesPanel({ categories, onChanged }: { categories: Category[]; onChanged: () => void }) {
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const [form, setForm] = useState({ name: '', slug: '', description: '' });
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const open = (c: Category | null) => {
    setEditing(c ? c.id : 'new');
    setSlugTouched(!!c);
    setError('');
    setForm({ name: c?.name ?? '', slug: c?.slug ?? '', description: c?.description ?? '' });
  };

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const body = { name: form.name, slug: form.slug, description: form.description || null };
      if (editing === 'new') await adminApi('/admin/blog/categories', { method: 'POST', body });
      else await adminApi(`/admin/blog/categories/${editing}`, { method: 'PUT', body });
      setEditing(null);
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold text-primary">Categories</h2>
        {editing === null && <Button onClick={() => open(null)}><Plus className="h-4 w-4" aria-hidden /> New category</Button>}
      </div>
      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
      {editing !== null && (
        <div className="grid gap-4 rounded-2xl border border-subtle bg-base/40 p-5 md:grid-cols-2">
          <label className="block">
            <span className={labelClass}>Name</span>
            <Input maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value, slug: slugTouched ? form.slug : suggestSlug(e.target.value) })} />
          </label>
          <label className="block">
            <span className={labelClass}>Address (slug)</span>
            <Input maxLength={80} value={form.slug} onChange={(e) => { setSlugTouched(true); setForm({ ...form, slug: e.target.value.toLowerCase() }); }} />
          </label>
          <label className="block md:col-span-2">
            <span className={labelClass}>Description (optional)</span>
            <Textarea rows={2} maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          <div className="flex gap-3 md:col-span-2">
            <Button onClick={save} disabled={busy}>Save category</Button>
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
          </div>
        </div>
      )}
      <ul className="divide-y divide-subtle">
        {categories.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-4 py-3">
            <div>
              <p className="font-medium text-primary">{c.name}</p>
              <p className="text-sm text-muted">/blog?category={c.slug}</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => open(c)}>Edit</Button>
          </li>
        ))}
        {categories.length === 0 && <li className="py-3 text-secondary">No categories yet.</li>}
      </ul>
    </Card>
  );
}
