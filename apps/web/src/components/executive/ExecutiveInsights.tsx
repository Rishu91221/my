'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { adminApi, errorMessage, formatInr } from '@/lib/admin-api';

type Retention = {
  days: number;
  previousClients: number;
  currentClients: number;
  retainedClients: number;
  churnedClients: number;
  newClients: number;
  retentionPct: number | null;
  currentRevenueMinor: number;
  repeatRevenueMinor: number;
  repeatRevenueSharePct: number | null;
};

type DepartmentRow = {
  departmentId: number;
  name: string;
  headcount: number;
  loggedHours: number;
  projects: number;
  hoursPerHead: number | null;
  onTimeDeliveryPct: number | null;
};

const pct = (v: number | null) => (v === null ? '—' : `${v}%`);

/** Retention and department performance for the executive dashboard (blueprint section 11). Each card loads on its own. */
export function ExecutiveInsights() {
  const [retention, setRetention] = useState<Retention | null>(null);
  const [departments, setDepartments] = useState<DepartmentRow[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [r, d] = await Promise.all([
          adminApi<Retention>('/admin/executive/retention'),
          adminApi<{ rows: DepartmentRow[] }>('/admin/executive/departments'),
        ]);
        if (!alive) return;
        setRetention(r);
        setDepartments(d.rows);
      } catch (err) {
        if (alive) setError(errorMessage(err));
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (error) {
    return <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>;
  }
  if (!retention || !departments) {
    return <Loader2 className="mx-auto animate-spin text-secondary" aria-label="Loading retention and departments" />;
  }

  return (
    <section aria-labelledby="insights-heading" className="space-y-4">
      <h2 id="insights-heading" className="text-lg font-semibold text-primary">Client retention and departments</h2>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wide text-secondary">Client retention</p>
          <p className="mt-2 text-2xl font-bold text-primary">{pct(retention.retentionPct)}</p>
          <p className="mt-1 text-xs text-secondary">
            {retention.retainedClients} of {retention.previousClients} clients paid again in the last {retention.days} days
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wide text-secondary">Repeat revenue</p>
          <p className="mt-2 text-2xl font-bold text-primary">{pct(retention.repeatRevenueSharePct)}</p>
          <p className="mt-1 text-xs text-secondary">
            {formatInr(retention.repeatRevenueMinor)} of {formatInr(retention.currentRevenueMinor)} came from returning clients
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wide text-secondary">Churned clients</p>
          <p className="mt-2 text-2xl font-bold text-primary">{retention.churnedClients}</p>
          <p className="mt-1 text-xs text-secondary">Paid in the previous {retention.days} days, not in the latest</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wide text-secondary">New clients</p>
          <p className="mt-2 text-2xl font-bold text-primary">{retention.newClients}</p>
          <p className="mt-1 text-xs text-secondary">First payment in the latest {retention.days} days</p>
        </Card>
      </div>

      <Card className="overflow-x-auto p-0">
        {departments.length === 0 ? (
          <p className="p-5 text-sm text-secondary">No departments yet. Add them on the team page.</p>
        ) : (
          <table className="w-full min-w-[560px] text-left text-sm">
            <caption className="px-5 pt-4 text-left font-semibold text-primary">
              Department performance, last {retention.days} days
            </caption>
            <thead className="border-b border-subtle text-secondary">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Department</th>
                <th scope="col" className="px-4 py-3 font-medium">Headcount</th>
                <th scope="col" className="px-4 py-3 font-medium">Logged hours</th>
                <th scope="col" className="px-4 py-3 font-medium">Hours per person</th>
                <th scope="col" className="px-4 py-3 font-medium">Projects</th>
                <th scope="col" className="px-4 py-3 font-medium">On-time delivery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle">
              {departments.map((d) => (
                <tr key={d.departmentId}>
                  <th scope="row" className="px-4 py-3 font-medium text-primary">{d.name}</th>
                  <td className="px-4 py-3">{d.headcount}</td>
                  <td className="px-4 py-3">{d.loggedHours} h</td>
                  <td className="px-4 py-3">{d.hoursPerHead === null ? '—' : `${d.hoursPerHead} h`}</td>
                  <td className="px-4 py-3">{d.projects}</td>
                  <td className="px-4 py-3">{pct(d.onTimeDeliveryPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </section>
  );
}
