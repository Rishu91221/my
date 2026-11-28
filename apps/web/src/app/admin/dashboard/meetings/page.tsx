'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';
import { calendarLabel, splitAttendees, toLocalInput } from '@/lib/meeting-form';

type Meeting = {
  id: number;
  title: string;
  startsAt: string;
  endsAt: string;
  location: string | null;
  description: string | null;
  attendees: string | null;
  calendarId: string | null;
  calendarSyncState: 'none' | 'pending' | 'synced' | 'failed';
  calendarAttempts: number;
  calendarError: string | null;
};

const EMPTY = { title: '', start: '', end: '', location: '', attendees: '', calendarId: '', description: '' };

export default function MeetingsPage() {
  const [rows, setRows] = useState<Meeting[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [sendInvites, setSendInvites] = useState(false);
  const [totp, setTotp] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setRows(await adminApi<Meeting[]>('/admin/meetings'));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const set = (key: keyof typeof EMPTY, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const startEditing = (m: Meeting) => {
    setEditingId(m.id);
    setForm({
      title: m.title,
      start: toLocalInput(m.startsAt),
      end: toLocalInput(m.endsAt),
      location: m.location ?? '',
      attendees: m.attendees ? m.attendees.split(',').join(', ') : '',
      calendarId: m.calendarId ?? '',
      description: m.description ?? '',
    });
    setSendInvites(false);
    setMessage('');
  };

  const cancelEditing = () => {
    setEditingId(null);
    setForm(EMPTY);
    setSendInvites(false);
    setMessage('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    const common = {
      title: form.title.trim(),
      startIso: new Date(form.start).toISOString(),
      endIso: new Date(form.end).toISOString(),
      location: form.location.trim() || null,
      description: form.description.trim() || null,
      attendees: splitAttendees(form.attendees),
      totpCode: totp,
    };
    try {
      if (editingId === null) {
        await adminApi('/admin/meetings', {
          method: 'POST',
          body: { ...common, location: form.location.trim() || undefined, description: form.description.trim() || undefined, calendarId: form.calendarId.trim() || undefined, sendInvites },
        });
        setMessage(calendarLabel(form.calendarId.trim() ? 'pending' : 'none', true));
      } else {
        await adminApi(`/admin/meetings/${editingId}`, { method: 'PATCH', body: common });
        setMessage('Meeting changed. Calendar updated, or see the calendar column for the result.');
        setEditingId(null);
      }
      setForm(EMPTY);
      setSendInvites(false);
      setTotp('');
      await load();
    } catch (err) {
      setMessage(errorMessage(err));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const retry = async (m: Meeting) => {
    setBusy(true);
    setMessage('');
    try {
      await adminApi(`/admin/meetings/${m.id}/calendar`, {
        method: 'POST',
        body: { calendarId: m.calendarId ?? (form.calendarId.trim() || undefined), sendInvites, totpCode: totp },
      });
      setMessage('Added to the calendar.');
      setTotp('');
      await load();
    } catch (err) {
      setMessage(errorMessage(err));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const editing = editingId !== null;

  return (
    <div className="container-page py-10">
      <Link href="/admin/dashboard" className="text-sm text-secondary hover:text-primary inline-flex items-center gap-2 mb-6">
        <ArrowLeft className="h-4 w-4" /> Dashboard
      </Link>
      <h1 className="text-h2 mb-6">Meetings</h1>

      <div className="grid lg:grid-cols-[1fr_380px] gap-8">
        <Card className="p-0 overflow-x-auto">
          {loadError && <p className="text-sm text-red-600 p-4">{loadError}</p>}
          {!rows && !loadError && <Loader2 className="h-5 w-5 animate-spin text-secondary m-4" />}
          {rows && (
            <table className="w-full text-sm">
              <thead className="text-left text-secondary border-b border-subtle">
                <tr>
                  <th className="px-4 py-3">Meeting</th>
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">Calendar</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id} className="border-b border-subtle last:border-0 align-top">
                    <td className="px-4 py-3 font-medium">
                      {m.title}
                      {m.location && <div className="text-xs text-secondary">{m.location}</div>}
                    </td>
                    <td className="px-4 py-3">{formatDate(m.startsAt)}</td>
                    <td className="px-4 py-3 space-y-1">
                      <Badge>{calendarLabel(m.calendarSyncState, false)}</Badge>
                      {m.calendarError && <p className="text-xs text-red-600">{m.calendarError}</p>}
                      {m.calendarAttempts > 0 && <p className="text-xs text-secondary">Attempts: {m.calendarAttempts}</p>}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {(m.calendarSyncState === 'pending' || m.calendarSyncState === 'failed' || m.calendarSyncState === 'none') && (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy || !totp || (!m.calendarId && !form.calendarId.trim())}
                          onClick={() => retry(m)}
                        >
                          {m.calendarSyncState === 'none' ? 'Add to calendar' : 'Retry'}
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => startEditing(m)}>
                        Edit
                      </Button>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-secondary">
                      No meetings yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </Card>

        <Card className="p-6 h-fit">
          <form onSubmit={submit} className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-h3">{editing ? 'Change meeting' : 'Schedule a meeting'}</h2>
              {editing && (
                <Button type="button" size="sm" variant="secondary" onClick={cancelEditing}>
                  Cancel
                </Button>
              )}
            </div>
            <div className="space-y-1">
              <label htmlFor="m-title" className="text-sm font-medium">Title</label>
              <Input id="m-title" value={form.title} onChange={(e) => set('title', e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="m-start" className="text-sm font-medium">Starts</label>
              <Input id="m-start" type="datetime-local" value={form.start} onChange={(e) => set('start', e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="m-end" className="text-sm font-medium">Ends</label>
              <Input id="m-end" type="datetime-local" value={form.end} onChange={(e) => set('end', e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="m-location" className="text-sm font-medium">Location or video link</label>
              <Input id="m-location" value={form.location} onChange={(e) => set('location', e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="m-attendees" className="text-sm font-medium">Attendee emails</label>
              <Input id="m-attendees" value={form.attendees} onChange={(e) => set('attendees', e.target.value)} />
              <p className="text-xs text-secondary">Comma separated. At most 20.</p>
            </div>
            {!editing && (
              <div className="space-y-1">
                <label htmlFor="m-cal" className="text-sm font-medium">Google calendar ID (optional)</label>
                <Input id="m-cal" value={form.calendarId} onChange={(e) => set('calendarId', e.target.value)} />
              </div>
            )}
            <div className="space-y-1">
              <label htmlFor="m-desc" className="text-sm font-medium">Notes</label>
              <Textarea id="m-desc" rows={3} value={form.description} onChange={(e) => set('description', e.target.value)} />
            </div>
            {!editing && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={sendInvites} onChange={(e) => setSendInvites(e.target.checked)} />
                Send calendar invitations to attendees
              </label>
            )}
            <div className="space-y-1 pt-4 border-t border-subtle">
              <label htmlFor="m-totp" className="text-sm font-medium">Two-factor code</label>
              <Input id="m-totp" inputMode="numeric" autoComplete="one-time-code" value={totp} onChange={(e) => setTotp(e.target.value)} />
              <p className="text-xs text-secondary">Required to save, change, or add or retry a calendar event.</p>
            </div>
            <Button type="submit" disabled={busy || !totp || !form.title || !form.start || !form.end}>
              {editing ? 'Save changes' : 'Save meeting'}
            </Button>
            {message && <p className="text-sm">{message}</p>}
          </form>
        </Card>
      </div>
    </div>
  );
}
