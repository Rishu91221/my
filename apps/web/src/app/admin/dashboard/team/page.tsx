'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';

type Tab = 'people' | 'leave' | 'time' | 'workload' | 'announcements';
type EmployeeStatus = 'onboarding' | 'active' | 'offboarded';

type Department = { id: number; name: string };
type Employee = {
  id: number;
  fullName: string;
  email: string;
  jobTitle: string;
  status: EmployeeStatus;
  departmentId: number | null;
  departmentName: string | null;
  startDate: string;
  endDate: string | null;
  weeklyCapacityHours: number;
  skills: string[];
};
type LeaveRow = {
  id: number;
  employeeId: number;
  employeeName: string;
  kind: string;
  startDate: string;
  endDate: string;
  days: number;
  status: 'pending' | 'approved' | 'rejected';
  reason: string | null;
};
type TimeRow = { id: number; employeeId: number; employeeName: string; workDate: string; minutes: number; note: string | null };
type WorkloadPerson = {
  employeeId: number;
  fullName: string;
  jobTitle: string;
  capacityHours: number;
  leaveDays: number;
  loggedMinutes: number;
  utilisationPct: number | null;
  flag: 'no_capacity' | 'over' | 'under' | 'ok';
};
type Workload = { weekStart: string; weekEnd: string; people: WorkloadPerson[] };
type Announcement = { id: number; title: string; body: string; pinned: boolean; author: string; createdAt: string };

const TODAY = new Date().toISOString().slice(0, 10);
const LEAVE_KINDS = ['annual', 'sick', 'unpaid', 'other'];
const FLAG_LABEL: Record<WorkloadPerson['flag'], string> = { over: 'Over capacity', under: 'Under-used', ok: 'Healthy', no_capacity: 'No capacity' };
const FLAG_STYLE: Record<WorkloadPerson['flag'], string> = {
  over: 'border-brand-danger/50 text-brand-danger',
  under: 'border-amber-500/50 text-amber-600',
  ok: 'border-emerald-500/40 text-emerald-600',
  no_capacity: 'border-subtle text-secondary',
};

export default function TeamPage() {
  const [tab, setTab] = useState<Tab>('people');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const loadCore = useCallback(async () => {
    try {
      const [d, e] = await Promise.all([adminApi<Department[]>('/admin/workforce/departments'), adminApi<Employee[]>('/admin/workforce/employees')]);
      setDepartments(d);
      setEmployees(e);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    loadCore();
  }, [loadCore]);

  async function act(fn: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      setNotice(success);
      await loadCore();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  const activeEmployees = useMemo(() => employees.filter((e) => e.status !== 'offboarded'), [employees]);

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-6 flex max-w-7xl flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft size={16} /> Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-primary">Team and workforce</h1>
        </div>
        <nav aria-label="Workforce sections" className="flex flex-wrap gap-2">
          {(['people', 'leave', 'time', 'workload', 'announcements'] as Tab[]).map((t) => (
            <Button key={t} variant={tab === t ? 'primary' : 'secondary'} size="sm" onClick={() => setTab(t)} aria-pressed={tab === t}>
              {t === 'people' ? 'People' : t === 'leave' ? 'Leave' : t === 'time' ? 'Time' : t === 'workload' ? 'Workload' : 'Announcements'}
            </Button>
          ))}
        </nav>
      </header>

      <div className="mx-auto max-w-7xl space-y-6">
        {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-primary">{notice}</p>}

        {tab === 'people' && (
          <PeopleTab departments={departments} employees={employees} busy={busy} act={act} />
        )}
        {tab === 'leave' && <LeaveTab employees={activeEmployees} busy={busy} act={act} setError={setError} />}
        {tab === 'time' && <TimeTab employees={activeEmployees} busy={busy} act={act} setError={setError} />}
        {tab === 'workload' && <WorkloadTab setError={setError} />}
        {tab === 'announcements' && <AnnouncementsTab busy={busy} act={act} setError={setError} />}
      </div>
    </main>
  );
}

type ActFn = (fn: () => Promise<unknown>, success: string) => Promise<void>;

/* ---------- People ---------- */

function PeopleTab({ departments, employees, busy, act }: { departments: Department[]; employees: Employee[]; busy: boolean; act: ActFn }) {
  const [form, setForm] = useState({ fullName: '', email: '', jobTitle: '', departmentId: '', startDate: TODAY, weeklyCapacityHours: '40', skills: '' });
  const [deptName, setDeptName] = useState('');
  const [offboarding, setOffboarding] = useState<{ id: number; endDate: string } | null>(null);
  const [filterStatus, setFilterStatus] = useState<EmployeeStatus | ''>('');

  const shown = employees.filter((e) => !filterStatus || e.status === filterStatus);

  function addEmployee() {
    act(async () => {
      await adminApi('/admin/workforce/employees', {
        method: 'POST',
        body: {
          fullName: form.fullName,
          email: form.email,
          jobTitle: form.jobTitle,
          departmentId: form.departmentId ? Number(form.departmentId) : undefined,
          startDate: form.startDate,
          weeklyCapacityHours: Number(form.weeklyCapacityHours),
          skills: form.skills.split(',').map((s) => s.trim()).filter(Boolean),
        },
      });
      setForm({ fullName: '', email: '', jobTitle: '', departmentId: '', startDate: TODAY, weeklyCapacityHours: '40', skills: '' });
    }, 'Employee added');
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <section aria-labelledby="people-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="people-heading" className="text-lg font-semibold text-primary">People ({employees.length})</h2>
          <select aria-label="Filter by status" className="h-10 rounded-lg border border-subtle bg-base/70 px-2 text-primary" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as EmployeeStatus | '')}>
            <option value="">All</option>
            <option value="onboarding">Onboarding</option>
            <option value="active">Active</option>
            <option value="offboarded">Offboarded</option>
          </select>
        </div>

        <ul className="space-y-3">
          {shown.map((e) => (
            <li key={e.id}>
              <Card className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-primary">{e.fullName}</p>
                    <p className="text-xs text-secondary">{e.jobTitle} · {e.departmentName ?? 'No department'} · {e.email}</p>
                    <p className="text-xs text-secondary">Start {formatDate(e.startDate)}{e.endDate ? ` · Left ${formatDate(e.endDate)}` : ''} · {e.weeklyCapacityHours} h/week</p>
                  </div>
                  <Badge>{e.status}</Badge>
                </div>
                {e.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {e.skills.map((s) => <Badge key={s}>{s}</Badge>)}
                  </div>
                )}
                {e.status === 'onboarding' && (
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => act(() => adminApi(`/admin/workforce/employees/${e.id}/status`, { method: 'POST', body: { status: 'active' } }), `${e.fullName} is now active`)}>
                    Mark active
                  </Button>
                )}
                {e.status !== 'offboarded' && offboarding?.id !== e.id && (
                  <Button size="sm" variant="ghost" onClick={() => setOffboarding({ id: e.id, endDate: TODAY })}>Offboard</Button>
                )}
                {offboarding?.id === e.id && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input className="h-10 w-44" type="date" aria-label="Last working day" value={offboarding.endDate} min={e.startDate} onChange={(ev) => setOffboarding({ id: e.id, endDate: ev.target.value })} />
                    <Button size="sm" variant="danger" disabled={busy || !offboarding.endDate}
                      onClick={() => act(async () => {
                        await adminApi(`/admin/workforce/employees/${e.id}/status`, { method: 'POST', body: { status: 'offboarded', endDate: offboarding.endDate } });
                        setOffboarding(null);
                      }, `${e.fullName} offboarded. Pending leave after that date was cancelled.`)}>
                      Confirm offboarding
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setOffboarding(null)}>Cancel</Button>
                  </div>
                )}
              </Card>
            </li>
          ))}
          {shown.length === 0 && <p className="text-sm text-secondary">No people match this filter.</p>}
        </ul>
      </section>

      <aside className="space-y-6">
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold text-primary">Add employee</h2>
          <Input aria-label="Full name" placeholder="Full name" value={form.fullName} maxLength={120} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          <Input aria-label="Work email" placeholder="Work email" type="email" value={form.email} maxLength={254} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input aria-label="Job title" placeholder="Job title" value={form.jobTitle} maxLength={120} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} />
          <select aria-label="Department" className="h-12 w-full rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })}>
            <option value="">No department</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <Input aria-label="Start date" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            <Input aria-label="Weekly capacity hours" type="number" min={1} max={80} value={form.weeklyCapacityHours} onChange={(e) => setForm({ ...form, weeklyCapacityHours: e.target.value })} />
          </div>
          <Input aria-label="Skills" placeholder="Skills, comma separated" value={form.skills} onChange={(e) => setForm({ ...form, skills: e.target.value })} />
          <Button className="w-full" disabled={busy || form.fullName.length < 2 || !form.email || form.jobTitle.length < 2} onClick={addEmployee}>Add employee</Button>
        </Card>

        <Card className="space-y-3">
          <h2 className="text-lg font-semibold text-primary">Departments</h2>
          <ul className="flex flex-wrap gap-2">
            {departments.map((d) => <li key={d.id}><Badge>{d.name}</Badge></li>)}
            {departments.length === 0 && <li className="text-sm text-secondary">None yet</li>}
          </ul>
          <div className="flex gap-2">
            <Input aria-label="New department name" placeholder="New department" value={deptName} maxLength={80} onChange={(e) => setDeptName(e.target.value)} />
            <Button disabled={busy || deptName.trim().length < 2}
              onClick={() => act(async () => { await adminApi('/admin/workforce/departments', { method: 'POST', body: { name: deptName } }); setDeptName(''); }, 'Department added')}>
              Add
            </Button>
          </div>
        </Card>
      </aside>
    </div>
  );
}

/* ---------- Leave ---------- */

function LeaveTab({ employees, busy, act, setError }: { employees: Employee[]; busy: boolean; act: ActFn; setError: (m: string) => void }) {
  const [rows, setRows] = useState<LeaveRow[]>([]);
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected' | ''>('pending');
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ employeeId: '', kind: 'annual', startDate: TODAY, endDate: TODAY, reason: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await adminApi<LeaveRow[]>(`/admin/workforce/leave${status ? `?status=${status}` : ''}`));
    } catch (err) {
      setError(errorMessage(err));
    }
    setLoading(false);
  }, [status, setError]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <section aria-labelledby="leave-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="leave-heading" className="text-lg font-semibold text-primary">Leave requests</h2>
          <select aria-label="Filter leave by status" className="h-10 rounded-lg border border-subtle bg-base/70 px-2 text-primary" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="">All</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        {loading ? <Loader2 className="animate-spin text-secondary" aria-label="Loading leave" /> : rows.length === 0 ? (
          <p className="text-sm text-secondary">No leave requests here.</p>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.id}>
                <Card className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div>
                    <p className="font-medium text-primary">{r.employeeName}</p>
                    <p className="text-xs text-secondary">{r.kind} · {formatDate(r.startDate)} to {formatDate(r.endDate)} · {r.days} day{r.days === 1 ? '' : 's'}</p>
                    {r.reason && <p className="mt-1 text-xs text-secondary">{r.reason}</p>}
                  </div>
                  {r.status === 'pending' ? (
                    <div className="flex gap-2">
                      <Button size="sm" disabled={busy} onClick={() => act(() => adminApi(`/admin/workforce/leave/${r.id}/decision`, { method: 'POST', body: { decision: 'approved' } }), 'Leave approved')}>Approve</Button>
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(() => adminApi(`/admin/workforce/leave/${r.id}/decision`, { method: 'POST', body: { decision: 'rejected' } }), 'Leave rejected')}>Reject</Button>
                    </div>
                  ) : (
                    <Badge>{r.status}</Badge>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold text-primary">Request leave for someone</h2>
        <select aria-label="Employee" className="h-12 w-full rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
          <option value="">Choose employee</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
        </select>
        <select aria-label="Leave type" className="h-12 w-full rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
          {LEAVE_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        <div className="grid grid-cols-2 gap-3">
          <Input aria-label="First day" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          <Input aria-label="Last day" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
        </div>
        <Textarea aria-label="Reason (optional)" placeholder="Reason (optional)" maxLength={500} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
        <p className="text-xs text-secondary">Leave is counted in calendar days. Overlapping pending or approved leave is refused.</p>
        <Button className="w-full" disabled={busy || !form.employeeId}
          onClick={() => act(async () => {
            await adminApi('/admin/workforce/leave', { method: 'POST', body: { employeeId: Number(form.employeeId), kind: form.kind, startDate: form.startDate, endDate: form.endDate, reason: form.reason || undefined } });
            setForm({ ...form, reason: '' });
            await load();
          }, 'Leave request added')}>
          Submit request
        </Button>
      </Card>
    </div>
  );
}

/* ---------- Time ---------- */

function TimeTab({ employees, busy, act, setError }: { employees: Employee[]; busy: boolean; act: ActFn; setError: (m: string) => void }) {
  const [rows, setRows] = useState<TimeRow[]>([]);
  const [form, setForm] = useState({ employeeId: '', workDate: TODAY, hours: '', minutes: '', note: '' });

  const load = useCallback(async () => {
    try {
      setRows(await adminApi<TimeRow[]>('/admin/workforce/time'));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [setError]);

  useEffect(() => {
    load();
  }, [load]);

  const totalMinutes = (Number(form.hours || 0) * 60) + Number(form.minutes || 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold text-primary">Log time</h2>
        <select aria-label="Employee" className="h-12 w-full rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })}>
          <option value="">Choose employee</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.fullName}</option>)}
        </select>
        <Input aria-label="Work date" type="date" max={TODAY} value={form.workDate} onChange={(e) => setForm({ ...form, workDate: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <Input aria-label="Hours" type="number" min={0} max={24} placeholder="Hours" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} />
          <Input aria-label="Minutes" type="number" min={0} max={59} placeholder="Minutes" value={form.minutes} onChange={(e) => setForm({ ...form, minutes: e.target.value })} />
        </div>
        <Input aria-label="Note (optional)" placeholder="What was the work? (optional)" maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        <Button className="w-full" disabled={busy || !form.employeeId || totalMinutes < 1 || totalMinutes > 1440}
          onClick={() => act(async () => {
            await adminApi('/admin/workforce/time', { method: 'POST', body: { employeeId: Number(form.employeeId), workDate: form.workDate, minutes: totalMinutes, note: form.note || undefined } });
            setForm({ ...form, hours: '', minutes: '', note: '' });
            await load();
          }, 'Time logged')}>
          Log {totalMinutes > 0 ? `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m` : 'time'}
        </Button>
        <p className="text-xs text-secondary">A day cannot total more than 24 hours. Future dates are refused.</p>
      </Card>

      <section aria-labelledby="time-heading" className="space-y-3">
        <h2 id="time-heading" className="text-lg font-semibold text-primary">Recent entries</h2>
        <div className="overflow-x-auto rounded-3xl border border-subtle">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface/60 text-xs uppercase tracking-wide text-secondary">
              <tr><th className="p-3">Date</th><th className="p-3">Person</th><th className="p-3">Time</th><th className="p-3">Note</th></tr>
            </thead>
            <tbody>
              {rows.slice(0, 100).map((r) => (
                <tr key={r.id} className="border-t border-subtle">
                  <td className="p-3 text-secondary">{formatDate(r.workDate)}</td>
                  <td className="p-3 text-primary">{r.employeeName}</td>
                  <td className="p-3 text-secondary">{Math.floor(r.minutes / 60)}h {r.minutes % 60}m</td>
                  <td className="p-3 text-secondary">{r.note ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="p-4 text-sm text-secondary">No time logged yet.</p>}
        </div>
      </section>
    </div>
  );
}

/* ---------- Workload ---------- */

function WorkloadTab({ setError }: { setError: (m: string) => void }) {
  const [week, setWeek] = useState(TODAY);
  const [data, setData] = useState<Workload | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await adminApi<Workload>(`/admin/workforce/workload?week=${week}`));
    } catch (err) {
      setError(errorMessage(err));
    }
    setLoading(false);
  }, [week, setError]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <section aria-labelledby="workload-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="workload-heading" className="text-lg font-semibold text-primary">Workload</h2>
          {data && <p className="text-sm text-secondary">Week of {formatDate(data.weekStart)} to {formatDate(data.weekEnd)}</p>}
        </div>
        <label className="text-sm text-secondary">
          Any day in the week
          <Input className="mt-1 h-10 w-44" type="date" value={week} onChange={(e) => setWeek(e.target.value)} />
        </label>
      </div>

      {loading || !data ? <Loader2 className="animate-spin text-secondary" aria-label="Loading workload" /> : (
        <div className="overflow-x-auto rounded-3xl border border-subtle">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface/60 text-xs uppercase tracking-wide text-secondary">
              <tr><th className="p-4">Person</th><th className="p-4">Capacity</th><th className="p-4">Leave days</th><th className="p-4">Logged</th><th className="p-4">Utilisation</th><th className="p-4">Status</th></tr>
            </thead>
            <tbody>
              {data.people.map((p) => {
                const pct = p.utilisationPct ?? 0;
                return (
                  <tr key={p.employeeId} className="border-t border-subtle">
                    <td className="p-4"><p className="font-medium text-primary">{p.fullName}</p><p className="text-xs text-secondary">{p.jobTitle}</p></td>
                    <td className="p-4 text-secondary">{p.capacityHours} h</td>
                    <td className="p-4 text-secondary">{p.leaveDays}</td>
                    <td className="p-4 text-secondary">{(p.loggedMinutes / 60).toFixed(1)} h</td>
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="h-2 w-32 overflow-hidden rounded-full bg-surface" role="img" aria-label={p.utilisationPct === null ? 'No capacity this week' : `${p.utilisationPct}% utilised`}>
                          <div className={`h-full ${p.flag === 'over' ? 'bg-brand-danger-fill' : 'bg-brand'}`} style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                        <span className="text-xs text-secondary">{p.utilisationPct === null ? '—' : `${p.utilisationPct}%`}</span>
                      </div>
                    </td>
                    <td className="p-4"><span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${FLAG_STYLE[p.flag]}`}>{FLAG_LABEL[p.flag]}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data.people.length === 0 && <p className="p-4 text-sm text-secondary">No active people yet.</p>}
        </div>
      )}
      <p className="text-xs text-secondary">Capacity drops by one fifth for each approved leave day that week (five-day working week). Pending leave is not counted.</p>
    </section>
  );
}

/* ---------- Announcements ---------- */

function AnnouncementsTab({ busy, act, setError }: { busy: boolean; act: ActFn; setError: (m: string) => void }) {
  const [rows, setRows] = useState<Announcement[]>([]);
  const [form, setForm] = useState({ title: '', body: '', pinned: false });

  const load = useCallback(async () => {
    try {
      setRows(await adminApi<Announcement[]>('/admin/workforce/announcements'));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [setError]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold text-primary">Post announcement</h2>
        <Input aria-label="Title" placeholder="Title" maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <Textarea aria-label="Message" placeholder="Message to the team" maxLength={5000} rows={6} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
        <label className="flex items-center gap-2 text-sm text-primary"><input type="checkbox" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} /> Pin to top</label>
        <Button className="w-full" disabled={busy || form.title.length < 3 || form.body.trim().length < 1}
          onClick={() => act(async () => {
            await adminApi('/admin/workforce/announcements', { method: 'POST', body: form });
            setForm({ title: '', body: '', pinned: false });
            await load();
          }, 'Announcement posted')}>
          Post
        </Button>
      </Card>

      <ul className="space-y-3">
        {rows.map((a) => (
          <li key={a.id}>
            <Card className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium text-primary">{a.title}</p>
                {a.pinned && <Badge>Pinned</Badge>}
              </div>
              <p className="whitespace-pre-wrap text-sm text-secondary">{a.body}</p>
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-secondary">{a.author} · {formatDate(a.createdAt)}</p>
                <Button size="sm" variant="ghost" disabled={busy}
                  onClick={() => act(() => adminApi(`/admin/workforce/announcements/${a.id}/pin`, { method: 'POST', body: { pinned: !a.pinned } }), a.pinned ? 'Unpinned' : 'Pinned')}>
                  {a.pinned ? 'Unpin' : 'Pin'}
                </Button>
              </div>
            </Card>
          </li>
        ))}
        {rows.length === 0 && <p className="text-sm text-secondary">No announcements yet.</p>}
      </ul>
    </div>
  );
}
