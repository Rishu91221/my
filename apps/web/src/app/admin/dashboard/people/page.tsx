'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { EmployeeSchedule } from '@/components/admin/EmployeeSchedule';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';

type Employee = { id: number; fullName: string; jobTitle: string; status: 'onboarding' | 'active' | 'offboarded'; endDate: string | null };

type Attendance = { days: Record<string, number>; punches: number };

type Review = {
  id: number;
  period: string;
  rating: number;
  strengths: string | null;
  growthAreas: string | null;
  reviewer: string;
  createdAt: string;
};

type Offboarding = {
  items: string[];
  completed: Array<{ item: string; completedBy: string; completedAt: string }>;
  missing: string[];
};

const ITEM_LABELS: Record<string, string> = {
  access_revoked: 'Access revoked',
  equipment_returned: 'Equipment returned',
  handover_done: 'Handover done',
  final_timesheet_submitted: 'Final timesheet submitted',
  final_pay_calculated: 'Final pay calculated',
  exit_interview_done: 'Exit interview done',
};

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const hm = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;

const monthStart = () => {
  const d = new Date();
  return isoDay(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)));
};

export default function PeoplePage() {
  const [employees, setEmployees] = useState<Employee[] | null>(null);
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const [loadError, setLoadError] = useState('');
  const [totp, setTotp] = useState('');
  const [busy, setBusy] = useState(false);

  // Attendance
  const [attendance, setAttendance] = useState<Attendance | null>(null);
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(() => isoDay(new Date()));
  const [attendanceError, setAttendanceError] = useState('');

  // Reviews
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewForm, setReviewForm] = useState({ period: '', rating: '3', strengths: '', growthAreas: '' });
  const [reviewError, setReviewError] = useState('');

  // Offboarding
  const [offboarding, setOffboarding] = useState<Offboarding | null>(null);
  const [endDate, setEndDate] = useState('');
  const [offboardError, setOffboardError] = useState('');

  const selected = useMemo(() => employees?.find((e) => e.id === employeeId) ?? null, [employees, employeeId]);

  const loadEmployees = useCallback(async () => {
    setLoadError('');
    try {
      const list = await adminApi<Employee[]>('/admin/workforce/employees');
      setEmployees(list);
      setEmployeeId((current) => current ?? list[0]?.id ?? null);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  const loadAttendance = useCallback(async (id: number, f: string, t: string) => {
    setAttendanceError('');
    try {
      // The end of the range is the end of the chosen day, so punches later that day are included.
      const qs = `from=${encodeURIComponent(`${f}T00:00:00.000Z`)}&to=${encodeURIComponent(`${t}T23:59:59.999Z`)}`;
      setAttendance(await adminApi<Attendance>(`/admin/people/${id}/attendance?${qs}`));
    } catch (err) {
      setAttendanceError(errorMessage(err));
    }
  }, []);

  const loadEmployee = useCallback(
    async (id: number) => {
      setLoadError('');
      try {
        const [rv, ob] = await Promise.all([
          adminApi<Review[]>(`/admin/people/${id}/reviews`),
          adminApi<Offboarding>(`/admin/people/${id}/offboarding`),
        ]);
        setReviews(rv);
        setOffboarding(ob);
      } catch (err) {
        setLoadError(errorMessage(err));
      }
      await loadAttendance(id, from, to);
    },
    [loadAttendance, from, to],
  );

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  useEffect(() => {
    if (employeeId !== null) loadEmployee(employeeId);
  }, [employeeId, loadEmployee]);

  const reload = () => (employeeId !== null ? loadEmployee(employeeId) : undefined);

  const code = (): string | null => {
    if (!/^\d{6}$/.test(totp.trim())) return null;
    return totp.trim();
  };

  const punch = async (kind: 'in' | 'out') => {
    if (employeeId === null) return;
    setAttendanceError('');
    setBusy(true);
    try {
      await adminApi(`/admin/people/${employeeId}/attendance`, { method: 'POST', body: { kind } });
      await loadAttendance(employeeId, from, to);
    } catch (err) {
      setAttendanceError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const addReview = async (e: FormEvent) => {
    e.preventDefault();
    setReviewError('');
    if (employeeId === null) return;
    if (!/^\d{4}(-H[12]|-Q[1-4])?$/.test(reviewForm.period.trim())) return setReviewError('Period must look like 2026, 2026-H1 or 2026-Q3.');
    const rating = Number(reviewForm.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return setReviewError('Rating must be 1 to 5.');
    const c = code();
    if (!c) return setReviewError('Enter your 6-digit 2FA code. Reviews are sensitive.');
    setBusy(true);
    try {
      await adminApi(`/admin/people/${employeeId}/reviews`, {
        method: 'POST',
        body: {
          period: reviewForm.period.trim(),
          rating,
          strengths: reviewForm.strengths.trim() || undefined,
          growthAreas: reviewForm.growthAreas.trim() || undefined,
          totpCode: c,
        },
      });
      setReviewForm({ period: '', rating: '3', strengths: '', growthAreas: '' });
      setTotp('');
      await reload();
    } catch (err) {
      setReviewError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const completeItem = async (item: string) => {
    if (employeeId === null) return;
    setOffboardError('');
    setBusy(true);
    try {
      setOffboarding(await adminApi<Offboarding>(`/admin/people/${employeeId}/offboarding/items`, { method: 'POST', body: { item } }));
    } catch (err) {
      setOffboardError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const offboard = async () => {
    if (employeeId === null) return;
    setOffboardError('');
    if (!offboarding || offboarding.missing.length > 0) return setOffboardError('Finish every checklist item before offboarding.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return setOffboardError('Pick the last working day.');
    const c = code();
    if (!c) return setOffboardError('Enter your 6-digit 2FA code to offboard.');
    setBusy(true);
    try {
      await adminApi(`/admin/people/${employeeId}/offboard`, { method: 'POST', body: { endDate, totpCode: c } });
      setTotp('');
      await loadEmployees();
      await reload();
    } catch (err) {
      setOffboardError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const days = attendance ? Object.entries(attendance.days).sort(([a], [b]) => (a < b ? 1 : -1)) : [];
  const offboarded = selected?.status === 'offboarded';

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-primary">People</h1>
          <p className="text-secondary">Attendance, performance reviews and the offboarding checklist for each employee.</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            aria-label="Employee"
            className="h-10 rounded-lg border border-subtle bg-surface px-3 text-primary"
            value={employeeId ?? ''}
            onChange={(e) => setEmployeeId(Number(e.target.value))}
            disabled={!employees || employees.length === 0}
          >
            {employees?.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName} · {emp.status}
              </option>
            ))}
          </select>
          <Button variant="secondary" size="sm" onClick={() => { loadEmployees(); reload(); }} aria-label="Refresh people">
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      {loadError && <p role="alert" className="mb-6 text-sm text-brand-danger">{loadError}</p>}
      {employees && employees.length === 0 && <p className="text-secondary">No employees yet. Add them from the Team screen.</p>}

      {selected && <EmployeeSchedule key={selected.id} employeeId={selected.id} />}
      {selected && (
        <div className="grid gap-8 lg:grid-cols-2">
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-lg font-semibold text-primary">Attendance</h2>
                <p className="text-sm text-secondary">{selected.fullName} · {selected.jobTitle}</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" disabled={busy || offboarded} onClick={() => punch('in')}>Punch in</Button>
                <Button size="sm" variant="outline" disabled={busy || offboarded} onClick={() => punch('out')}>Punch out</Button>
              </div>
            </div>
            <form
              className="flex flex-wrap items-end gap-3 mb-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (employeeId !== null) loadAttendance(employeeId, from, to);
              }}
            >
              <label className="grid gap-1 text-sm text-secondary">
                From
                <Input type="date" aria-label="From date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label className="grid gap-1 text-sm text-secondary">
                To
                <Input type="date" aria-label="To date" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
              <Button type="submit" variant="secondary" size="sm">Show</Button>
            </form>
            {attendanceError && <p role="alert" className="mb-3 text-sm text-brand-danger">{attendanceError}</p>}
            {attendance && (
              <>
                <p className="text-sm text-secondary mb-3">{attendance.punches} punch{attendance.punches === 1 ? '' : 'es'} in this range</p>
                {days.length === 0 && <p className="text-secondary">No time recorded in this range.</p>}
                <ul className="divide-y divide-subtle text-sm">
                  {days.map(([day, minutes]) => (
                    <li key={day} className="py-2 flex justify-between">
                      <span className="text-primary">{formatDate(day)}</span>
                      <span className="text-secondary">{hm(minutes)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-primary mb-4">Performance reviews</h2>
            {reviews.length === 0 && <p className="text-secondary mb-4">No reviews yet.</p>}
            <ul className="divide-y divide-subtle mb-6">
              {reviews.map((r) => (
                <li key={r.id} className="py-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-medium text-primary">{r.period}</p>
                    <Badge>Rating {r.rating}/5</Badge>
                  </div>
                  <p className="text-xs text-secondary">By {r.reviewer} on {formatDate(r.createdAt)}</p>
                  {r.strengths && <p className="text-sm text-secondary mt-1">Strengths: {r.strengths}</p>}
                  {r.growthAreas && <p className="text-sm text-secondary">Growth: {r.growthAreas}</p>}
                </li>
              ))}
            </ul>
            <form onSubmit={addReview} className="grid gap-3" noValidate>
              <div className="grid grid-cols-2 gap-3">
                <Input aria-label="Review period" placeholder="Period, e.g. 2026-H1" maxLength={20} value={reviewForm.period} onChange={(e) => setReviewForm({ ...reviewForm, period: e.target.value })} />
                <select aria-label="Rating" className="h-10 rounded-lg border border-subtle bg-surface px-3 text-primary" value={reviewForm.rating} onChange={(e) => setReviewForm({ ...reviewForm, rating: e.target.value })}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
                </select>
              </div>
              <Textarea aria-label="Strengths" placeholder="Strengths (optional)" maxLength={2000} value={reviewForm.strengths} onChange={(e) => setReviewForm({ ...reviewForm, strengths: e.target.value })} />
              <Textarea aria-label="Growth areas" placeholder="Growth areas (optional)" maxLength={2000} value={reviewForm.growthAreas} onChange={(e) => setReviewForm({ ...reviewForm, growthAreas: e.target.value })} />
              {reviewError && <p role="alert" className="text-sm text-brand-danger">{reviewError}</p>}
              <div className="flex flex-wrap items-center gap-3">
                <Input className="max-w-[12rem]" aria-label="2FA code" placeholder="2FA code" inputMode="numeric" maxLength={20} value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))} />
                <Button type="submit" disabled={busy || offboarded}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save review
                </Button>
              </div>
            </form>
          </Card>

          <Card className="p-6 lg:col-span-2">
            <h2 className="text-lg font-semibold text-primary mb-2">Offboarding checklist</h2>
            {offboarded && <p className="text-sm text-secondary mb-4">Offboarded{selected.endDate ? ` on ${formatDate(selected.endDate)}` : ''}.</p>}
            {!offboarding && <p className="text-secondary">Loading…</p>}
            {offboarding && (
              <>
                <ul className="grid gap-2 sm:grid-cols-2 mb-4">
                  {offboarding.items.map((item) => {
                    const done = offboarding.completed.find((c) => c.item === item);
                    return (
                      <li key={item} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-subtle px-3 py-2 text-sm">
                        <span className={done ? 'text-secondary line-through' : 'text-primary'}>{ITEM_LABELS[item] ?? item}</span>
                        {done ? (
                          <span className="text-xs text-secondary">Done by {done.completedBy} on {formatDate(done.completedAt)}</span>
                        ) : (
                          <Button size="sm" variant="outline" disabled={busy || offboarded} onClick={() => completeItem(item)}>
                            Mark done
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {offboardError && <p role="alert" className="mb-3 text-sm text-brand-danger">{offboardError}</p>}
                {!offboarded && (
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="grid gap-1 text-sm text-secondary">
                      Last working day
                      <Input type="date" aria-label="Last working day" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                    </label>
                    <Button variant="outline" disabled={busy || offboarding.missing.length > 0} onClick={offboard}>
                      Offboard employee
                    </Button>
                    {offboarding.missing.length > 0 && (
                      <p className="text-sm text-secondary">{offboarding.missing.length} item{offboarding.missing.length === 1 ? '' : 's'} still open</p>
                    )}
                  </div>
                )}
              </>
            )}
          </Card>
        </div>
      )}
    </main>
  );
}
