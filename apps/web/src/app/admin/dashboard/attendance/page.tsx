'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Schedule = { timeZone: string; startMinute: number; graceMinutes: number };
type Day = { employeeId: number; name: string; day: string; firstIn: number | null; workedMinutes: number; late: boolean; missingCheckout: boolean; onLeave: boolean };
type Report = { schedule: Schedule; days: Day[] };

const clock = (minute: number | null) =>
  minute === null ? '—' : `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const hours = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
const isoDay = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

export default function AttendancePage() {
  const [from, setFrom] = useState(isoDay(-6));
  const [to, setTo] = useState(isoDay(0));
  const [report, setReport] = useState<Report | null>(null);
  const [draft, setDraft] = useState<{ timeZone: string; start: string; grace: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await adminApi<Report>(`/admin/people/attendance-report?from=${from}&to=${to}`);
      setReport(r);
      setDraft((d) => d ?? { timeZone: r.schedule.timeZone, start: clock(r.schedule.startMinute), grace: String(r.schedule.graceMinutes) });
      setError('');
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  async function saveSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    const [h, m] = draft.start.split(':').map(Number);
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await adminApi<Schedule>('/admin/people/schedule', {
        method: 'PUT',
        body: { timeZone: draft.timeZone.trim(), startMinute: h * 60 + m, graceMinutes: Number(draft.grace) },
      });
      setNotice('Schedule saved. Late arrival is recalculated from the saved schedule.');
      setDraft(null);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const field = 'mt-1 w-full rounded-xl border border-subtle bg-bg-elevated px-3 py-2 text-sm text-primary';

  return (
    <main className="container-page space-y-10 py-12">
      <div>
        <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
        </Link>
        <h1 className="mt-2 text-h2">Attendance and schedule</h1>
        <p className="text-secondary">Late arrival and missing check-outs, worked out in the time zone of the schedule.</p>
      </div>

      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
      {notice && <p role="status" className="text-sm text-brand-success">{notice}</p>}

      <Card className="space-y-4 p-6">
        <h2 className="font-semibold text-primary">Working schedule</h2>
        {!draft ? <p className="text-secondary">Loading…</p> : (
          <form onSubmit={saveSchedule} className="grid gap-4 sm:grid-cols-3">
            <label className="block text-sm font-semibold text-primary">
              Time zone
              <input className={field} value={draft.timeZone} onChange={(e) => setDraft({ ...draft, timeZone: e.target.value })} placeholder="Asia/Kolkata" required />
            </label>
            <label className="block text-sm font-semibold text-primary">
              Shift starts
              <input className={field} type="time" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} required />
            </label>
            <label className="block text-sm font-semibold text-primary">
              Grace (minutes)
              <input className={field} type="number" min={0} max={120} value={draft.grace} onChange={(e) => setDraft({ ...draft, grace: e.target.value })} required />
            </label>
            <div className="sm:col-span-3">
              <Button type="submit" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Saving" /> : 'Save schedule'}</Button>
            </div>
          </form>
        )}
      </Card>

      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-end gap-4">
          <label className="block text-sm font-semibold text-primary">
            From
            <input className={field} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="block text-sm font-semibold text-primary">
            To
            <input className={field} type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <p className="text-sm text-muted">Up to 31 days.</p>
        </div>
        {!report ? <Loader2 className="h-5 w-5 animate-spin text-muted" aria-label="Loading report" /> : report.days.length === 0 ? (
          <p className="text-secondary">No punches in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="py-2 pr-4 text-left font-semibold text-muted">Employee</th>
                  <th className="py-2 pr-4 text-left font-semibold text-muted">Day</th>
                  <th className="py-2 pr-4 text-left font-semibold text-muted">First in</th>
                  <th className="py-2 pr-4 text-left font-semibold text-muted">Worked</th>
                  <th className="py-2 pr-4 text-left font-semibold text-muted">Flags</th>
                </tr>
              </thead>
              <tbody>
                {report.days.map((d) => (
                  <tr key={`${d.employeeId}-${d.day}`} className="border-t border-subtle">
                    <td className="py-2 pr-4 text-primary">{d.name}</td>
                    <td className="py-2 pr-4 text-secondary">{d.day}</td>
                    <td className="py-2 pr-4 text-secondary">{clock(d.firstIn)}</td>
                    <td className="py-2 pr-4 text-secondary">{d.missingCheckout && d.workedMinutes === 0 ? '—' : hours(d.workedMinutes)}</td>
                    <td className="py-2 pr-4">
                      {d.onLeave && <span className="mr-2 text-secondary">On leave</span>}
                      {!d.onLeave && d.late && <span className="mr-2 text-brand-warning">Late</span>}
                      {!d.onLeave && d.missingCheckout && <span className="text-brand-danger">Missing check-out</span>}
                      {!d.onLeave && !d.late && !d.missingCheckout && <span className="text-muted">On time</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </main>
  );
}
