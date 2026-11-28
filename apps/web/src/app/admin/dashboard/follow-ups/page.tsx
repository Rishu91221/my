'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage } from '@/lib/admin-api';

type FollowUp = {
  id: number;
  contactId: number;
  opportunityId: number | null;
  owner: string;
  dueAt: string;
  note: string | null;
  status: 'open' | 'done';
  reminderSentAt: string | null;
};

type Form = { contactId: string; owner: string; dueAt: string; note: string };

const emptyForm = (): Form => ({ contactId: '', owner: '', dueAt: '', note: '' });

/** Converts a datetime-local value (local time, no zone) to an ISO string the API accepts. */
const toIso = (local: string) => new Date(local).toISOString();

/** Formats an ISO timestamp for a datetime-local input, in the browser's local time. */
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function FollowUpsPage() {
  const [items, setItems] = useState<FollowUp[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [owner, setOwner] = useState('');
  const [form, setForm] = useState<Form>(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [snoozeId, setSnoozeId] = useState<number | null>(null);
  const [snoozeAt, setSnoozeAt] = useState('');
  const [rowError, setRowError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async (filterOwner: string) => {
    setLoadError('');
    try {
      const qs = filterOwner.trim() ? `?owner=${encodeURIComponent(filterOwner.trim())}` : '';
      setItems(await adminApi<FollowUp[]>(`/admin/follow-ups${qs}`));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load(owner);
    // Only reload on mount and when the owner filter is applied with the button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const contactId = Number(form.contactId);
    if (!Number.isInteger(contactId) || contactId <= 0) return setFormError('Enter the contact ID from the CRM.');
    if (form.owner.trim().length < 1) return setFormError('Name the person who owns this follow-up.');
    if (!form.dueAt) return setFormError('Pick a due date and time.');
    setSaving(true);
    try {
      await adminApi('/admin/follow-ups', {
        method: 'POST',
        body: {
          contactId,
          owner: form.owner.trim(),
          dueAt: toIso(form.dueAt),
          note: form.note.trim() || undefined,
        },
      });
      setForm(emptyForm());
      await load(owner);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const complete = async (id: number) => {
    setRowError('');
    setBusyId(id);
    try {
      await adminApi(`/admin/follow-ups/${id}/complete`, { method: 'POST' });
      await load(owner);
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const snooze = async (id: number) => {
    setRowError('');
    if (!snoozeAt) return setRowError('Pick the new date and time first.');
    setBusyId(id);
    try {
      await adminApi(`/admin/follow-ups/${id}/snooze`, { method: 'POST', body: { dueAt: toIso(snoozeAt) } });
      setSnoozeId(null);
      setSnoozeAt('');
      await load(owner);
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const now = Date.now();

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-primary">Follow-ups</h1>
          <p className="text-secondary">Open follow-ups, soonest first. Owners get a reminder inside the lead time before each due date.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => load(owner)} aria-label="Refresh follow-ups">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Card className="p-6 h-fit">
          <h2 className="text-lg font-semibold text-primary mb-4">New follow-up</h2>
          <form onSubmit={create} className="grid gap-4" noValidate>
            <Input aria-label="Contact ID" placeholder="Contact ID" inputMode="numeric" value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value.replace(/\D/g, '') })} />
            <Input aria-label="Owner" placeholder="Owner (name)" maxLength={80} value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
            <label className="grid gap-1 text-sm text-secondary">
              Due
              <Input type="datetime-local" aria-label="Due date and time" value={form.dueAt} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} />
            </label>
            <Textarea aria-label="Note" placeholder="What to follow up on (optional)" maxLength={2000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            {formError && <p role="alert" className="text-sm text-brand-danger">{formError}</p>}
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Add follow-up
            </Button>
          </form>
        </Card>

        <Card className="p-6">
          <form
            className="flex flex-wrap items-end gap-3 mb-5"
            onSubmit={(e) => {
              e.preventDefault();
              load(owner);
            }}
          >
            <Input className="max-w-xs" aria-label="Filter by owner" placeholder="Filter by owner" maxLength={80} value={owner} onChange={(e) => setOwner(e.target.value)} />
            <Button type="submit" variant="secondary" size="sm">Apply</Button>
          </form>

          {rowError && <p role="alert" className="mb-4 text-sm text-brand-danger">{rowError}</p>}
          {loadError && <p role="alert" className="text-sm text-brand-danger">{loadError}</p>}
          {!items && !loadError && <p className="text-secondary">Loading…</p>}
          {items && items.length === 0 && <p className="text-secondary">No open follow-ups{owner ? ` for ${owner}` : ''}.</p>}

          <ul className="divide-y divide-subtle">
            {items?.map((f) => {
              const overdue = new Date(f.dueAt).getTime() < now;
              return (
                <li key={f.id} className="py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-primary">
                        {f.owner} <span className="text-secondary font-normal">· contact #{f.contactId}</span>
                      </p>
                      <p className="text-sm text-secondary">{f.note || 'No note'}</p>
                    </div>
                    <Badge className={overdue ? 'text-brand-danger' : undefined}>{overdue ? 'Overdue' : 'Due'} {when(f.dueAt)}</Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" disabled={busyId === f.id} onClick={() => complete(f.id)}>Mark done</Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busyId === f.id}
                      onClick={() => {
                        setSnoozeId(snoozeId === f.id ? null : f.id);
                        setSnoozeAt(toLocalInput(f.dueAt));
                      }}
                    >
                      Move date
                    </Button>
                  </div>

                  {snoozeId === f.id && (
                    <div className="mt-3 flex flex-wrap items-end gap-2">
                      <Input type="datetime-local" aria-label="New due date and time" value={snoozeAt} onChange={(e) => setSnoozeAt(e.target.value)} className="max-w-xs" />
                      <Button size="sm" disabled={busyId === f.id} onClick={() => snooze(f.id)}>Save date</Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </main>
  );
}
