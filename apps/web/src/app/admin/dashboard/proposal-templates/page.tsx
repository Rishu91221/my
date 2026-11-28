'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { adminApi, errorMessage } from '@/lib/admin-api';
import { PROPOSAL_PLACEHOLDERS, templateProblem } from '@/lib/proposal-templates';

type Template = { id: number; name: string; body: string; active: boolean; updatedAt: string | null };
type Draft = { id: number | null; name: string; body: string };

const EMPTY: Draft = { id: null, name: '', body: '' };

export default function ProposalTemplatesPage() {
  const [rows, setRows] = useState<Template[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setRows(await adminApi<Template[]>('/admin/sales/proposal-templates'));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    if (!draft) return;
    setFormError('');
    const problem = templateProblem(draft.name, draft.body);
    if (problem) return setFormError(problem);
    setSaving(true);
    try {
      const body = { name: draft.name.trim(), body: draft.body.trim() };
      if (draft.id === null) {
        await adminApi('/admin/sales/proposal-templates', { method: 'POST', body });
      } else {
        await adminApi(`/admin/sales/proposal-templates/${draft.id}`, { method: 'PUT', body });
      }
      setDraft(null);
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const deactivate = async (id: number) => {
    setLoadError('');
    setBusyId(id);
    try {
      await adminApi(`/admin/sales/proposal-templates/${id}/deactivate`, { method: 'POST' });
      await load();
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft size={16} aria-hidden /> Dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-primary">Proposal templates</h1>
          <p className="text-secondary">Reusable proposal text. Placeholders are filled from the quote when the PDF is made.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={load}><RefreshCw size={16} aria-hidden /> Refresh</Button>
          <Button onClick={() => setDraft({ ...EMPTY })}>New template</Button>
        </div>
      </div>

      {loadError && <p role="alert" className="mb-4 text-brand-danger">{loadError}</p>}

      {draft && (
        <Card className="mb-8 space-y-4 p-6">
          <h2 className="text-xl font-semibold text-primary">{draft.id === null ? 'New template' : 'Edit template'}</h2>
          <div className="space-y-1">
            <label htmlFor="pt-name" className="text-sm font-medium text-primary">Name</label>
            <Input id="pt-name" value={draft.name} maxLength={120} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </div>
          <div className="space-y-1">
            <label htmlFor="pt-body" className="text-sm font-medium text-primary">Body</label>
            <Textarea id="pt-body" className="min-h-[220px] font-mono text-sm" maxLength={20000} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
            <p className="text-xs text-secondary">
              Allowed placeholders: {PROPOSAL_PLACEHOLDERS.map((p) => `{{${p}}}`).join(' ')}. Any other placeholder is refused.
            </p>
          </div>
          {formError && <p role="alert" className="text-sm text-brand-danger">{formError}</p>}
          <div className="flex gap-2">
            <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save template'}</Button>
            <Button variant="ghost" onClick={() => { setDraft(null); setFormError(''); }}>Cancel</Button>
          </div>
        </Card>
      )}

      {rows !== null && rows.length === 0 && <p className="text-secondary">No templates yet. Create one to offer proposal PDFs on quotes.</p>}

      <div className="space-y-4">
        {rows?.map((t) => (
          <Card key={t.id} className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-semibold text-primary">{t.name}</p>
              <Badge>{t.active ? 'Active' : 'Retired'}</Badge>
            </div>
            <p className="line-clamp-3 whitespace-pre-wrap text-sm text-secondary">{t.body}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => setDraft({ id: t.id, name: t.name, body: t.body })}>Edit</Button>
              {t.active && (
                <Button size="sm" variant="ghost" disabled={busyId !== null} onClick={() => deactivate(t.id)}>
                  {busyId === t.id ? 'Retiring…' : 'Retire'}
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </main>
  );
}
