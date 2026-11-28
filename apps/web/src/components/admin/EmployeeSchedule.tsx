'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Hours = { startMinute: number; graceMinutes: number };
type Data = {
  override: { startMinute: number | null; graceMinutes: number | null };
  tenant: Hours & { timeZone: string };
  effective: Hours & { timeZone: string };
};

const toHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMinute = (s: string): number | null => {
  if (!s) return null;
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
};

/** One employee's working hours. Blank fields use the tenant schedule. Times are in the tenant's time zone. */
export function EmployeeSchedule({ employeeId }: { employeeId: number }) {
  const [data, setData] = useState<Data | null>(null);
  const [start, setStart] = useState('');
  const [grace, setGrace] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let live = true;
    adminApi<Data>(`/admin/people/${employeeId}/schedule`)
      .then((d) => {
        if (!live) return;
        setData(d);
        setStart(d.override.startMinute === null ? '' : toHHMM(d.override.startMinute));
        setGrace(d.override.graceMinutes === null ? '' : String(d.override.graceMinutes));
      })
      .catch((err) => {
        if (live) setError(errorMessage(err));
      });
    return () => {
      live = false;
    };
  }, [employeeId]);

  async function save() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await adminApi(`/admin/people/${employeeId}/schedule`, {
        method: 'PUT',
        body: { startMinute: toMinute(start), graceMinutes: grace === '' ? null : Number(grace) },
      });
      setData(await adminApi<Data>(`/admin/people/${employeeId}/schedule`));
      setNotice('Working hours saved');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3 p-4">
      <h2 className="text-lg font-semibold text-primary">Working hours</h2>
      {data && (
        <p className="text-sm text-secondary">
          Tenant schedule: start {toHHMM(data.tenant.startMinute)}, grace {data.tenant.graceMinutes} minutes ({data.tenant.timeZone}). This employee works to start {toHHMM(data.effective.startMinute)}, grace {data.effective.graceMinutes} minutes.
        </p>
      )}
      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
      {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-secondary">Start (blank = tenant)
          <input type="time" aria-label="Start time" value={start} onChange={(e) => setStart(e.target.value)} className="mt-1 block h-9 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
        </label>
        <label className="text-xs text-secondary">Grace minutes (blank = tenant)
          <input type="number" min={0} max={120} aria-label="Grace minutes" value={grace} onChange={(e) => setGrace(e.target.value)} className="mt-1 block h-9 w-32 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
        </label>
        <Button onClick={save} disabled={busy}>Save working hours</Button>
      </div>
    </Card>
  );
}
