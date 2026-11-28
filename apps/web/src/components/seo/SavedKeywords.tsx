'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage } from '@/lib/admin-api';

const INTENTS = ['informational', 'commercial', 'transactional', 'navigational'] as const;
const PRIORITIES = ['high', 'medium', 'low'] as const;

type Saved = {
  id: number;
  keyword: string;
  normalized: string;
  targetPath: string | null;
  intent: string;
  priority: string;
  status: 'active' | 'archived';
};

/**
 * Keywords saved for this site (blueprint section 14). The list can be checked against live pages with
 * "Include saved keywords" on the coverage check. Archived keywords stay saved but are not checked.
 */
export function SavedKeywords() {
  const [items, setItems] = useState<Saved[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ keyword: '', targetPath: '', intent: 'informational', priority: 'medium' });

  const load = useCallback(async () => {
    try {
      setItems(await adminApi<Saved[]>('/admin/seo/keywords'));
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (form.keyword.trim().length < 2) {
      setError('Keyword must be at least 2 characters.');
      return;
    }
    setBusy(true);
    try {
      await adminApi('/admin/seo/keywords', {
        method: 'POST',
        body: {
          keyword: form.keyword.trim(),
          targetPath: form.targetPath.trim() || null,
          intent: form.intent,
          priority: form.priority,
        },
      });
      setForm({ keyword: '', targetPath: '', intent: 'informational', priority: 'medium' });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  async function setStatus(id: number, status: 'active' | 'archived') {
    setError('');
    try {
      await adminApi(`/admin/seo/keywords/${id}/status`, { method: 'PATCH', body: { status } });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function remove(id: number) {
    if (!window.confirm('Delete this keyword? This cannot be undone.')) return;
    setError('');
    try {
      await adminApi(`/admin/seo/keywords/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Card className="space-y-5 p-5">
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-primary">Saved keywords</h2>
        <p className="text-sm text-secondary">Keep the keywords this site is working on. Normalised spelling is used to prevent duplicates.</p>
      </div>

      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}

      <form onSubmit={create} className="grid gap-3 md:grid-cols-[2fr_2fr_1fr_1fr_auto] md:items-end" noValidate>
        <div className="space-y-1">
          <label htmlFor="saved-keyword" className="block text-sm font-medium text-primary">Keyword</label>
          <Input id="saved-keyword" maxLength={80} value={form.keyword} onChange={(e) => setForm({ ...form, keyword: e.target.value })} />
        </div>
        <div className="space-y-1">
          <label htmlFor="saved-target" className="block text-sm font-medium text-primary">Target path</label>
          <Input id="saved-target" placeholder="/services/web-development" maxLength={200} value={form.targetPath} onChange={(e) => setForm({ ...form, targetPath: e.target.value })} />
        </div>
        <div className="space-y-1">
          <label htmlFor="saved-intent" className="block text-sm font-medium text-primary">Intent</label>
          <select id="saved-intent" value={form.intent} onChange={(e) => setForm({ ...form, intent: e.target.value })} className="w-full rounded-lg border border-subtle bg-surface px-3 py-2 text-sm text-primary">
            {INTENTS.map((i) => <option key={i} value={i}>{i}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label htmlFor="saved-priority" className="block text-sm font-medium text-primary">Priority</label>
          <select id="saved-priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="w-full rounded-lg border border-subtle bg-surface px-3 py-2 text-sm text-primary">
            {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </div>
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null} Save keyword
        </Button>
      </form>

      {!items && !error && <Loader2 className="animate-spin text-secondary" aria-label="Loading saved keywords" />}
      {items && items.length === 0 && <p className="text-sm text-secondary">No saved keywords yet.</p>}
      {items && items.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">Saved keywords</caption>
            <thead className="border-b border-subtle text-secondary">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">Keyword</th>
                <th scope="col" className="py-2 pr-4 font-medium">Target</th>
                <th scope="col" className="py-2 pr-4 font-medium">Intent</th>
                <th scope="col" className="py-2 pr-4 font-medium">Priority</th>
                <th scope="col" className="py-2 pr-4 font-medium">Status</th>
                <th scope="col" className="py-2 font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle">
              {items.map((k) => (
                <tr key={k.id}>
                  <td className="py-2 pr-4 font-medium text-primary">{k.keyword}</td>
                  <td className="py-2 pr-4 text-secondary">{k.targetPath ?? '—'}</td>
                  <td className="py-2 pr-4 text-secondary">{k.intent}</td>
                  <td className="py-2 pr-4 text-secondary">{k.priority}</td>
                  <td className="py-2 pr-4"><Badge>{k.status}</Badge></td>
                  <td className="py-2">
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="outline" onClick={() => setStatus(k.id, k.status === 'active' ? 'archived' : 'active')}>
                        {k.status === 'active' ? 'Archive' : 'Restore'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => remove(k.id)}>Delete</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
