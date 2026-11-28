'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';
import {
  DEFAULT_LOCALE,
  emptyPageDocument,
  emptySiteDocument,
  LOCALES,
  newSection,
  normaliseSite,
  SECTION_LABELS,
  type PageDocument,
  type Section,
  type SectionKind,
  type SiteDocument,
} from '@/lib/cms-document';
import { PageBuilder } from '@/components/cms/PageBuilder';
import { DEFAULT_PALETTE, type FontChoice, type ThemeMode, type ThemeTokens } from '@/lib/theme';
import { COPY_CATALOGUE } from '@/content/copy.catalogue';
import { ItemList, LinkFields, SectionEditor, TextField } from '@/components/cms/CmsEditors';
import { PageRenderer } from '@/components/cms/PageRenderer';

type DocRow = { id: number; kind: 'page' | 'site'; slug: string; title: string; archivedAt: string | null };
type Revision = {
  id: number;
  locale: string;
  revisionNo: number;
  document: unknown;
  status: 'draft' | 'scheduled' | 'published' | 'superseded';
  scheduledAt: string | null;
  publishedAt: string | null;
  createdAt: string;
};
type Detail = { document: DocRow; revisions: Revision[]; live: { locale: string; revisionId: number }[] };
type Doc = PageDocument | SiteDocument;

const SECTION_KINDS = Object.keys(SECTION_LABELS) as SectionKind[];
const selectClass = 'h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary focus:outline-none focus:ring-2 focus:ring-brand/40';

/** Each language is edited separately. Its starting point is the newest saved version, else the live one, else a blank page. */
function startingDocument(detail: Detail, locale: string): Doc {
  const newest = detail.revisions.find((r) => r.locale === locale);
  if (newest) return detail.document.kind === 'site' ? normaliseSite(newest.document as SiteDocument) : (newest.document as Doc);
  return detail.document.kind === 'page' ? emptyPageDocument(detail.document.title) : emptySiteDocument();
}

/**
 * The CMS editor. Only the owner uses it. Saving a draft needs no second factor, because nothing goes live.
 * Publishing, scheduling and archiving need a fresh 2FA code, which the server checks again.
 */
export default function CmsPagesAdmin() {
  const [docs, setDocs] = useState<DocRow[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [locale, setLocale] = useState<string>(DEFAULT_LOCALE);
  const [drafts, setDrafts] = useState<Record<string, Doc>>({});
  const [newSlug, setNewSlug] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [pubRevId, setPubRevId] = useState<number | null>(null);
  const [pubMode, setPubMode] = useState<'now' | 'schedule'>('now');
  const [pubAt, setPubAt] = useState('');
  const [totp, setTotp] = useState('');
  const [messages, setMessages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const say = (text: string) => setMessages([text]);

  const loadList = useCallback(async () => {
    setLoadError('');
    try {
      setDocs(await adminApi<DocRow[]>('/admin/cms-documents'));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const openDocument = async (id: number) => {
    setBusy(true);
    try {
      const d = await adminApi<Detail>(`/admin/cms-documents/${id}`);
      setDetail(d);
      setLocale(DEFAULT_LOCALE);
      setDrafts({ [DEFAULT_LOCALE]: startingDocument(d, DEFAULT_LOCALE) });
      setPubRevId(null);
      setTotp('');
      setMessages([]);
    } catch (err) {
      say(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const refresh = async (id: number) => {
    const d = await adminApi<Detail>(`/admin/cms-documents/${id}`);
    setDetail(d);
    await loadList();
  };

  const createDocument = async (kind: 'page' | 'site') => {
    setBusy(true);
    try {
      const body = kind === 'site'
        ? { kind, title: 'Site settings' }
        : { kind, slug: newSlug.trim(), title: newTitle.trim() };
      const created = await adminApi<{ id: number }>('/admin/cms-documents', { method: 'POST', body });
      setNewSlug('');
      setNewTitle('');
      await loadList();
      await openDocument(created.id);
      say(kind === 'site' ? 'Site settings created.' : 'Page created. It is a draft until you publish it.');
    } catch (err) {
      say(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const currentDraft = (): Doc | null => drafts[locale] ?? null;
  const setCurrentDraft = (doc: Doc) => setDrafts((prev) => ({ ...prev, [locale]: doc }));

  const switchLocale = (code: string) => {
    if (!detail) return;
    setLocale(code);
    setDrafts((prev) => (prev[code] ? prev : { ...prev, [code]: startingDocument(detail, code) }));
  };

  const saveDraft = async () => {
    if (!detail || !currentDraft()) return;
    setBusy(true);
    try {
      await adminApi(`/admin/cms-documents/${detail.document.id}/drafts`, {
        method: 'POST',
        body: { locale, document: currentDraft() },
      });
      await refresh(detail.document.id);
      say('Draft saved. Nothing is public until you publish it.');
    } catch (err) {
      say(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  /** Publish or schedule a saved revision. Both need the 2FA code. */
  const publishRevision = async () => {
    if (!detail || pubRevId === null) return;
    if (totp.trim().length < 6) return say('Enter your 2FA code first.');
    setBusy(true);
    try {
      if (pubMode === 'now') {
        await adminApi(`/admin/cms-documents/revisions/${pubRevId}/publish`, { method: 'POST', body: { totpCode: totp.trim() } });
        say('Published. The live site updates within a minute.');
      } else {
        if (!pubAt) throw new Error('Choose the date and time to publish');
        await adminApi(`/admin/cms-documents/revisions/${pubRevId}/schedule`, {
          method: 'POST',
          body: { at: new Date(pubAt).toISOString(), totpCode: totp.trim() },
        });
        say('Scheduled. It goes live at the chosen time.');
      }
      setTotp('');
      setPubRevId(null);
      await refresh(detail.document.id);
    } catch (err) {
      say(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const copyToDraft = async (revId: number) => {
    if (!detail) return;
    setBusy(true);
    try {
      await adminApi(`/admin/cms-documents/revisions/${revId}/copy-to-draft`, { method: 'POST' });
      await refresh(detail.document.id);
      say('Copied to a new draft. The old version is kept in history.');
    } catch (err) {
      say(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const setArchived = async (archived: boolean) => {
    if (!detail) return;
    if (totp.trim().length < 6) return say('Enter your 2FA code first.');
    setBusy(true);
    try {
      await adminApi(`/admin/cms-documents/${detail.document.id}/archive`, {
        method: 'POST',
        body: { archived, totpCode: totp.trim() },
      });
      setTotp('');
      await refresh(detail.document.id);
      say(archived ? 'Archived. It is off the public site and its history is kept.' : 'Restored. Publish it again to show it.');
    } catch (err) {
      say(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const draft = currentDraft();
  const liveLocales = new Set((detail?.live ?? []).map((l) => l.locale));
  const publishable = (detail?.revisions ?? []).filter((r) => r.status === 'draft' || r.status === 'scheduled');

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-primary">Pages and site</h1>
        <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-secondary hover:text-primary">
          <ArrowLeft className="h-4 w-4" /> Dashboard
        </Link>
      </div>

      {messages.length > 0 && (
        <p role="status" className="rounded-xl border border-subtle bg-surface px-4 py-3 text-sm text-primary">{messages[0]}</p>
      )}
      {loadError && <p className="text-brand-danger">{loadError}</p>}

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        {/* Document list and creation */}
        <Card className="space-y-4">
          <h2 className="font-semibold text-primary">Documents</h2>
          {docs === null && !loadError && <Loader2 className="h-5 w-5 animate-spin text-muted" />}
          <ul className="space-y-1">
            {docs?.map((d) => (
              <li key={d.id}>
                <button
                  onClick={() => void openDocument(d.id)}
                  className={`w-full rounded-lg px-3 py-2 text-left hover:bg-surface ${detail?.document.id === d.id ? 'bg-surface font-semibold' : ''}`}
                >
                  {d.kind === 'site' ? 'Site settings' : `/${d.slug}`}
                  {d.archivedAt && <Badge className="ml-2">archived</Badge>}
                </button>
              </li>
            ))}
          </ul>
          {docs && !docs.some((d) => d.kind === 'site') && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void createDocument('site')}>Create site settings</Button>
          )}
          <div className="space-y-2 border-t border-subtle pt-4">
            <TextField caption="New page address (slug, e.g. about-us)" value={newSlug} max={80} onChange={(v) => setNewSlug(v ?? '')} />
            <TextField caption="Page title" value={newTitle} max={160} onChange={(v) => setNewTitle(v ?? '')} />
            <Button size="sm" disabled={busy || !newSlug.trim() || !newTitle.trim()} onClick={() => void createDocument('page')}>New page</Button>
          </div>
        </Card>

        {/* Editor */}
        <div className="space-y-6">
          {!detail && <Card><p className="text-secondary">Choose a page or the site settings to edit it.</p></Card>}

          {detail && draft && (
            <>
              <Card className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-xl font-semibold text-primary">
                    {detail.document.kind === 'site' ? 'Site settings' : `Page: /${detail.document.slug}`}
                  </h2>
                  <div className="flex gap-2">
                    {LOCALES.map((l) => (
                      <Button key={l.code} size="sm" variant={locale === l.code ? 'primary' : 'outline'} onClick={() => switchLocale(l.code)}>
                        {l.label}{liveLocales.has(l.code) ? ' ●' : ''}
                      </Button>
                    ))}
                  </div>
                </div>
                <p className="text-sm text-muted">● means this language is live. Editing {LOCALES.find((l) => l.code === locale)?.label}.</p>

                {detail.document.kind === 'page' ? (
                  <PageMetaFields doc={draft as PageDocument} onChange={setCurrentDraft} />
                ) : (
                  <SiteFields doc={draft as SiteDocument} onChange={setCurrentDraft} />
                )}

                {detail.document.kind === 'page' && (
                  <PageSections doc={draft as PageDocument} onChange={setCurrentDraft} />
                )}

                <div className="flex flex-wrap gap-3">
                  <Button disabled={busy} onClick={() => void saveDraft()}>
                    {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save draft
                  </Button>
                </div>
              </Card>

              {detail.document.kind === 'site' && (
              <Card className="space-y-3">
                <h2 className="font-semibold text-primary">Preview of unsaved edits</h2>
                <div className="overflow-hidden rounded-2xl border border-subtle bg-base">
                  <SitePreview doc={draft as SiteDocument} />
                </div>
              </Card>
              )}

              <Card className="space-y-4">
                <h2 className="font-semibold text-primary">Publish</h2>
                <p className="text-sm text-muted">Pick a saved version. Publishing and scheduling need your 2FA code.</p>
                {publishable.length === 0 ? (
                  <p className="text-secondary">Save a draft first, then publish it here.</p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">Version</span>
                      <select className={selectClass} value={pubRevId ?? ''} onChange={(e) => setPubRevId(e.target.value ? Number(e.target.value) : null)}>
                        <option value="">Choose a version</option>
                        {publishable.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.locale.toUpperCase()} v{r.revisionNo} ({r.status})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">When</span>
                      <select className={selectClass} value={pubMode} onChange={(e) => setPubMode(e.target.value as 'now' | 'schedule')}>
                        <option value="now">Publish now</option>
                        <option value="schedule">Schedule (up to 365 days ahead)</option>
                      </select>
                    </label>
                    {pubMode === 'schedule' && (
                      <label className="block">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted">Date and time</span>
                        <Input type="datetime-local" value={pubAt} onChange={(e) => setPubAt(e.target.value)} />
                      </label>
                    )}
                    <TextField caption="2FA code" value={totp} max={10} onChange={(v) => setTotp(v ?? '')} />
                    <div className="sm:col-span-2">
                      <Button disabled={busy || pubRevId === null} onClick={() => void publishRevision()}>
                        {pubMode === 'now' ? 'Publish' : 'Schedule'}
                      </Button>
                    </div>
                  </div>
                )}
              </Card>

              <Card className="space-y-3">
                <h2 className="font-semibold text-primary">History</h2>
                <ul className="divide-y divide-subtle">
                  {detail.revisions.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
                      <span>
                        {r.locale.toUpperCase()} v{r.revisionNo} <Badge>{r.status}</Badge>
                        <span className="ml-2 text-muted">
                          {r.status === 'scheduled' ? `goes live ${formatDate(r.scheduledAt)}` : r.publishedAt ? `published ${formatDate(r.publishedAt)}` : `saved ${formatDate(r.createdAt)}`}
                        </span>
                      </span>
                      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void copyToDraft(r.id)}>Copy to draft</Button>
                    </li>
                  ))}
                </ul>
              </Card>

              <Card className="space-y-3">
                <h2 className="font-semibold text-primary">{detail.document.archivedAt ? 'Restore' : 'Archive'}</h2>
                <p className="text-sm text-muted">
                  Archiving takes every language off the public site and cancels scheduled publishes. History is kept.
                </p>
                <div className="flex flex-wrap items-end gap-3">
                  <div className="w-48"><TextField caption="2FA code" value={totp} max={10} onChange={(v) => setTotp(v ?? '')} /></div>
                  <Button variant={detail.document.archivedAt ? 'primary' : 'danger'} disabled={busy} onClick={() => void setArchived(!detail.document.archivedAt)}>
                    {detail.document.archivedAt ? 'Restore' : 'Archive'}
                  </Button>
                </div>
              </Card>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

function PageMetaFields({ doc, onChange }: { doc: PageDocument; onChange: (d: PageDocument) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField caption="Page title" value={doc.meta.title} max={160} onChange={(v) => onChange({ ...doc, meta: { ...doc.meta, title: v ?? '' } })} />
      <TextField caption="Description (for search results)" value={doc.meta.description} max={300} optional onChange={(v) => onChange({ ...doc, meta: { ...doc.meta, description: v } })} />
    </div>
  );
}

function PageSections({ doc, onChange }: { doc: PageDocument; onChange: (d: PageDocument) => void }) {
  return <PageBuilder doc={doc} onChange={onChange} />;
}

function SiteFields({ doc, onChange }: { doc: SiteDocument; onChange: (d: SiteDocument) => void }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField caption="Site name" value={doc.siteName} max={80} onChange={(v) => onChange({ ...doc, siteName: v ?? '' })} />
        <TextField caption="Default description" value={doc.defaultDescription} max={300} optional onChange={(v) => onChange({ ...doc, defaultDescription: v })} />
      </div>
      <ThemeFields theme={doc.theme} onChange={(theme) => onChange({ ...doc, theme })} />
      <CopyFields copy={doc.copy} onChange={(copy) => onChange({ ...doc, copy })} />
      <div className="space-y-2">
        <h3 className="font-semibold text-primary">Navigation</h3>
        <ItemList
          items={doc.navigation}
          make={() => ({ label: 'Link', href: '/' })}
          addLabel="Add navigation link"
          onChange={(navigation) => onChange({ ...doc, navigation })}
          render={(link, set) => <LinkFields caption="Link" value={link} onChange={(v) => v && set(v)} />}
        />
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold text-primary">Footer</h3>
        <TextField caption="Footer text" value={doc.footer.text} max={300} optional onChange={(v) => onChange({ ...doc, footer: { ...doc.footer, text: v } })} />
        <ItemList
          items={doc.footer.links}
          make={() => ({ label: 'Link', href: '/' })}
          addLabel="Add footer link"
          onChange={(links) => onChange({ ...doc, footer: { ...doc.footer, links } })}
          render={(link, set) => <LinkFields caption="Link" value={link} onChange={(v) => v && set(v)} />}
        />
      </div>
    </div>
  );
}

function SitePreview({ doc }: { doc: SiteDocument }) {
  return (
    <div className="space-y-3 p-6" style={{ borderTop: `4px solid ${doc.theme.light['brand-primary'] ?? DEFAULT_PALETTE.light['brand-primary']}` }}>
      <p className="text-2xl font-bold text-primary">{doc.siteName}</p>
      {doc.defaultDescription && <p className="text-secondary">{doc.defaultDescription}</p>}
      <nav className="flex flex-wrap gap-4">
        {doc.navigation.map((l, i) => <span key={i} className="text-primary underline">{l.label}</span>)}
      </nav>
      {doc.footer.text && <p className="border-t border-subtle pt-3 text-sm text-muted">{doc.footer.text}</p>}
    </div>
  );
}

const THEME_COLORS: { token: string; label: string }[] = [
  { token: 'brand-primary', label: 'Brand' },
  { token: 'brand-accent', label: 'Accent' },
  { token: 'bg-base', label: 'Page background' },
  { token: 'bg-surface', label: 'Section background' },
  { token: 'text-primary', label: 'Text' },
  { token: 'text-secondary', label: 'Secondary text' },
  { token: 'text-link', label: 'Links' },
];

const FONT_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Built-in font' },
  { value: 'system-sans', label: 'System sans' },
  { value: 'system-serif', label: 'System serif' },
  { value: 'georgia', label: 'Georgia' },
  { value: 'trebuchet', label: 'Trebuchet' },
];

const captionClass = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-muted';
const MODES: ThemeMode[] = ['light', 'dark'];

/** Colours for both modes, fonts and sizes. The server checks text contrast on save and lists anything that fails. */
function ThemeFields({ theme, onChange }: { theme: ThemeTokens; onChange: (t: ThemeTokens) => void }) {
  const setColor = (mode: ThemeMode, token: string, value: string) =>
    onChange({ ...theme, [mode]: { ...theme[mode], [token]: value } });
  const setFont = (slot: 'body' | 'heading', value: string) =>
    onChange({ ...theme, fonts: { ...theme.fonts, [slot]: value === '' ? undefined : (value as FontChoice) } });
  const setSize = (key: 'radius' | 'containerWidth', raw: string) => {
    const next: ThemeTokens = { ...theme };
    if (raw === '') delete next[key];
    else next[key] = Number(raw);
    onChange(next);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold text-primary">Theme</h3>
        <button
          type="button"
          className="text-sm font-semibold text-link hover:underline"
          onClick={() => onChange({ version: 1, light: {}, dark: {}, fonts: theme.fonts, radius: theme.radius, containerWidth: theme.containerWidth })}
        >
          Reset colors to built-in
        </button>
      </div>
      {MODES.map((mode) => (
        <div key={mode} className="space-y-2">
          <h4 className="text-sm font-semibold text-primary">{mode === 'light' ? 'Light mode' : 'Dark mode'}</h4>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {THEME_COLORS.map(({ token, label }) => (
              <label key={token} className="block">
                <span className={captionClass}>{label}</span>
                <Input
                  type="color"
                  value={theme[mode][token] ?? DEFAULT_PALETTE[mode][token]}
                  onChange={(e) => setColor(mode, token, e.target.value)}
                />
              </label>
            ))}
          </div>
        </div>
      ))}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className={captionClass}>Body font</span>
          <select className={selectClass} value={theme.fonts?.body ?? ''} onChange={(e) => setFont('body', e.target.value)}>
            {FONT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={captionClass}>Heading font</span>
          <select className={selectClass} value={theme.fonts?.heading ?? ''} onChange={(e) => setFont('heading', e.target.value)}>
            {FONT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        <label className="block">
          <span className={captionClass}>Corner radius (0 to 32 px)</span>
          <Input type="number" min={0} max={32} step={1} value={theme.radius ?? ''} onChange={(e) => setSize('radius', e.target.value)} />
        </label>
        <label className="block">
          <span className={captionClass}>Container width (960 to 1440 px)</span>
          <Input type="number" min={960} max={1440} step={10} value={theme.containerWidth ?? ''} onChange={(e) => setSize('containerWidth', e.target.value)} />
        </label>
      </div>
    </div>
  );
}

/** Each line of built-in text, with an override field. An empty field uses the built-in text. */
function CopyFields({ copy, onChange }: { copy: Record<string, string>; onChange: (c: Record<string, string>) => void }) {
  const setLine = (key: string, value: string) => {
    const next = { ...copy };
    if (value.trim() === '') delete next[key];
    else next[key] = value;
    onChange(next);
  };
  return (
    <div className="space-y-2">
      <h3 className="font-semibold text-primary">Site text</h3>
      <p className="text-sm text-secondary">
        Leave a field empty to show the built-in text. Keep any placeholders such as {'{name}'} that the built-in text uses.
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {Object.entries(COPY_CATALOGUE).map(([key, builtIn]) => (
          <label key={key} className="block">
            <span className={captionClass}>{key}</span>
            <Input
              value={copy[key] ?? ''}
              placeholder={builtIn}
              maxLength={1000}
              onChange={(e) => setLine(key, e.target.value)}
            />
          </label>
        ))}
      </div>
    </div>
  );
}
