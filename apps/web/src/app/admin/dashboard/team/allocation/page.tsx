'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';
import { utilisationPercent } from '@/lib/workload';

type Person = {
  employeeId: number;
  fullName: string;
  jobTitle: string | null;
  capacityHours: number;
  leaveDays: number;
  loggedMinutes: number;
};
type Workload = { weekStart: string; weekEnd: string; people: Person[] };


export default function AllocationPage() {
  const [data, setData] = useState<Workload | null>(null);
  const [error, setError] = useState('');
  const [week, setWeek] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    setError('');
    setData(null);
    adminApi<Workload>(`/admin/workforce/workload?week=${encodeURIComponent(week)}`)
      .then(setData)
      .catch((err) => setError(errorMessage(err)));
  }, [week]);

  return (
    <div className="container-page py-10">
      <Link href="/admin/dashboard/team" className="text-sm text-secondary hover:text-primary inline-flex items-center gap-2 mb-6">
        <ArrowLeft className="h-4 w-4" /> Team
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-h2 mb-1">Resource allocation</h1>
          {data && (
            <p className="text-secondary">
              Week of {formatDate(data.weekStart)} to {formatDate(data.weekEnd)}
            </p>
          )}
        </div>
        <label className="text-sm">
          Week containing
          <input
            type="date"
            className="ml-2 rounded-md border border-subtle px-3 py-2"
            value={week}
            onChange={(e) => e.target.value && setWeek(e.target.value)}
          />
        </label>
      </div>

      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
      {!data && !error && <Loader2 className="h-5 w-5 animate-spin text-secondary" />}

      {data && (
        <Card className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-secondary border-b border-subtle">
              <tr>
                <th className="px-4 py-3">Person</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3 text-right">Capacity (h)</th>
                <th className="px-4 py-3 text-right">Logged (h)</th>
                <th className="px-4 py-3 text-right">Leave (days)</th>
                <th className="px-4 py-3 text-right">Utilisation</th>
              </tr>
            </thead>
            <tbody>
              {data.people.map((p) => {
                const pct = utilisationPercent(p.loggedMinutes, p.capacityHours);
                return (
                  <tr key={p.employeeId} className="border-b border-subtle last:border-0">
                    <td className="px-4 py-3 font-medium">{p.fullName}</td>
                    <td className="px-4 py-3 text-secondary">{p.jobTitle ?? '—'}</td>
                    <td className="px-4 py-3 text-right">{p.capacityHours}</td>
                    <td className="px-4 py-3 text-right">{(p.loggedMinutes / 60).toFixed(1)}</td>
                    <td className="px-4 py-3 text-right">{p.leaveDays}</td>
                    <td className="px-4 py-3 text-right">
                      {pct === null ? '—' : <Badge>{pct}%</Badge>}
                    </td>
                  </tr>
                );
              })}
              {data.people.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-secondary">
                    No active team members.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
