'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { adminApi, errorMessage } from '@/lib/admin-api';
import type { CatalogueKind } from '@/lib/catalogue';
import { fieldsFor, formToRecord, recordToForm, type CatalogueForm } from '@/lib/catalogue-form';

type ListRow = { slug: string; name: string; status: 'draft' | 'published'; saved: boolean; problems: string[] };
type Detail = { status: 'draft' | 'published'; saved: boolean; record: Record<string, unknown>; problems: string[] };

const TABS: { kind: CatalogueKind; label: string }[] = [
  { kind: 'services', label: 'Services' },
  { kind: 'industries', label: 'Industries' },
];

/**
 * Editor for the service and industry catalogue. Saving keeps the entry as a draft. Publishing is a
 * separate step, and both need a fresh 2FA code. The server re-checks every record.
 */
export default function CatalogueAdminPage() {
  const [kind, setKind] = useState<CatalogueKind>('services');
  const [rows, setRows] = useState<ListRow[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [form, setForm] = useState<CatalogueForm>({});
  const [totp, setTotp] = useState('');
  const [messages, setMessages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const loadList = useCallback(async () => {
    setLoadError('');
    try {
      setRows(await adminApi<ListRow[]>(`/admin/catalogue/${kind}`));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, [kind]);

  useEffect(() => {
    setSelected(null);
    setDetail(null);
    setMessages([]);
    void loadList();
  }, [loadList]);

  const openEntry = async (slug: string) => {
    setSelected(slug);
    setTotp('');
    setMessages([]);
    try {
      const d = await adminApi<Detail>(`/admin/catalogue/${kind}/${slug}`);
      setDetail(d);
      setForm(recordToForm(kind, d.record));
    } catch (err) {
      setMessages([errorMessage(err)]);
    }
  };

  const setField = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected || !detail) return;
    const built = formToRecord(kind, detail.record, form, selected);
    if (!built.ok) {
      setMessages(built.errors);
      return;
    }
    setBusy(true);
    try {
      await adminApi(`/admin/catalogue/${kind}/${selected}`, {
        method: 'PUT',
        body: { record: built.record, totpCode: totp },
      });
      setMessages(['Saved as draft. Publish when the entry is ready.']);
      setTotp('');
      await openEntry(selected);
      await loadList();
    } catch (err) {
      setMessages([errorMessage(err)]);
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (action: 'publish' | 'unpublish') => {
    if (!selected) return;
    setBusy(true);
    try {
      await adminApi(`/admin/catalogue/${kind}/${selected}/${action}`, {
        method: 'POST',
        body: { totpCode: totp },
      });
      setMessages([action === 'publish' ? 'Published.' : 'Taken off the public site.']);
      setTotp('');
      await openEntry(selected);
      await loadList();
    } catch (err) {
      setMessages([errorMessage(err)]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-page py-10">
      <Link href="/admin/dashboard" className="text-sm text-secondary hover:text-primary inline-flex items-center gap-2 mb-6">
        <ArrowLeft className="h-4 w-4" /> Dashboard
      </Link>
      <h1 className="text-h2 mb-6">Service and industry catalogue</h1>

      <div className="flex gap-2 mb-6">
        {TABS.map((tab) => (
          <Button
            key={tab.kind}
            variant={kind === tab.kind ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setKind(tab.kind)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      <div className="grid lg:grid-cols-[280px_1fr] gap-8">
        <Card className="p-4 h-fit">
          {loadError && <p className="text-sm text-red-600 mb-3">{loadError}</p>}
          {!rows && !loadError && <Loader2 className="h-5 w-5 animate-spin text-secondary" />}
          <ul className="space-y-1">
            {rows?.map((row) => (
              <li key={row.slug}>
                <button
                  type="button"
                  onClick={() => openEntry(row.slug)}
                  className={`w-full text-left px-3 py-2 rounded-md text-sm flex items-center justify-between gap-2 ${
                    selected === row.slug ? 'bg-brand/10' : 'hover:bg-surface'
                  }`}
                >
                  <span>{row.name}</span>
                  <span className="flex gap-1">
                    {row.problems.length > 0 && <Badge>incomplete</Badge>}
                    <Badge>{row.status}</Badge>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-6">
          {!detail && <p className="text-secondary">Choose an entry to edit.</p>}
          {detail && selected && (
            <form onSubmit={save} className="space-y-5">
              <div className="flex items-center gap-3">
                <h2 className="text-h3">{String(detail.record.name ?? selected)}</h2>
                <Badge>{detail.status}</Badge>
                {!detail.saved && <Badge>not yet saved</Badge>}
              </div>

              {detail.problems.length > 0 && (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  <p className="font-medium mb-1">Not ready to publish:</p>
                  <ul className="list-disc pl-5">
                    {detail.problems.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}

              {fieldsFor(kind).map((field) => (
                <div key={field.key} className="space-y-1">
                  <label htmlFor={field.key} className="text-sm font-medium">
                    {field.label}
                  </label>
                  {field.type === 'multiline' || field.type === 'list' || field.type === 'faq' ? (
                    <Textarea
                      id={field.key}
                      rows={field.type === 'faq' ? 12 : field.type === 'multiline' ? 6 : 4}
                      value={form[field.key] ?? ''}
                      onChange={(e) => setField(field.key, e.target.value)}
                    />
                  ) : (
                    <Input
                      id={field.key}
                      value={form[field.key] ?? ''}
                      onChange={(e) => setField(field.key, e.target.value)}
                    />
                  )}
                  {field.hint && <p className="text-xs text-secondary">{field.hint}</p>}
                </div>
              ))}

              <div className="space-y-1 pt-4 border-t border-subtle">
                <label htmlFor="totp" className="text-sm font-medium">
                  Two-factor code
                </label>
                <Input
                  id="totp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={totp}
                  onChange={(e) => setTotp(e.target.value)}
                />
              </div>

              {messages.length > 0 && (
                <ul className="text-sm space-y-1">
                  {messages.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap gap-3">
                <Button type="submit" disabled={busy || !totp}>
                  Save draft
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy || !totp || detail.problems.length > 0 || !detail.saved}
                  onClick={() => changeStatus('publish')}
                >
                  Publish
                </Button>
                {detail.status === 'published' && (
                  <Button type="button" variant="secondary" disabled={busy || !totp} onClick={() => changeStatus('unpublish')}>
                    Unpublish
                  </Button>
                )}
              </div>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
