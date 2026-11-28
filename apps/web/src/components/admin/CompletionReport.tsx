'use client';

import { useState } from 'react';
import { Download, Loader2, Printer, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { adminApi, downloadCsv, errorMessage, formatInr } from '@/lib/admin-api';

type Report = {
  project: { id: number; name: string; status: string; startDate: string | null; plannedDueDate: string | null };
  delivery: { deliveredOn: string | null; plannedDueDate: string | null; daysVsPlan: number | null; plannedDurationDays: number | null };
  milestones: { total: number; complete: number; rows: { title: string; status: string; dueDate: string | null; approvedOn: string | null }[] };
  deliverables: { total: number; accepted: number; rows: { title: string; status: string; version: number }[] };
  tasks: { total: number; done: number; open: number; overdue: number };
  time: { totalMinutes: number };
  budget: { rows: { category: string; budgetMinor: number; spentMinor: number; remainingMinor: number; overspent: boolean }[]; totalBudgetMinor: number; totalSpentMinor: number };
  overdue: { milestones: number; tasks: number; total: number };
  readyToClose: boolean;
  generatedOn: string;
};

const hours = (minutes: number) => `${(minutes / 60).toFixed(1)} h`;
const rupees = (minor: number) => formatInr(minor);

function delayText(days: number | null): string {
  if (days === null) return 'Not delivered yet';
  if (days === 0) return 'Delivered on the planned date';
  return days > 0 ? `${days} day${days === 1 ? '' : 's'} after the planned date` : `${-days} day${days === -1 ? '' : 's'} early`;
}

/**
 * Completion report for one project (blueprint section 9). Figures come from the server, so the page shows
 * exactly what the CSV contains. Print uses a print stylesheet that shows only the report.
 */
export function CompletionReport({ projectId }: { projectId: number }) {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      setReport(await adminApi<Report>(`/admin/projects/${projectId}/completion-report`));
    } catch (err) {
      setError(errorMessage(err));
    }
    setLoading(false);
  }

  async function download() {
    setDownloading(true);
    setError('');
    try {
      const r = await adminApi<{ filename: string; csv: string }>(`/admin/projects/${projectId}/completion-report?format=csv`);
      downloadCsv(r.filename, r.csv);
    } catch (err) {
      setError(errorMessage(err));
    }
    setDownloading(false);
  }

  return (
    <Card id="completion-report" className="space-y-4">
      <style>{`@media print {
        body * { visibility: hidden !important; }
        #completion-report, #completion-report * { visibility: visible !important; }
        #completion-report { position: absolute; left: 0; top: 0; width: 100%; box-shadow: none; border: 0; }
        #completion-report .no-print { display: none !important; }
      }`}</style>

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-primary">Completion report</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} {report ? 'Refresh' : 'Build report'}
          </Button>
          <Button variant="secondary" size="sm" onClick={download} disabled={downloading}>
            {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Download CSV
          </Button>
          <Button variant="secondary" size="sm" onClick={() => window.print()} disabled={!report}>
            <Printer size={14} /> Print
          </Button>
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-primary">{error}</p>}

      {!report && !loading && <p className="no-print text-sm text-secondary">Build the report to see delivery, milestones, tasks, time and budget for this project.</p>}

      {report && (
        <div className="space-y-5 text-sm">
          <p className="text-xs text-secondary">
            Generated {report.generatedOn}. {report.readyToClose ? 'Ready to close.' : 'Not ready to close yet.'}
          </p>

          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div><dt className="text-xs uppercase tracking-wide text-secondary">Delivery</dt><dd className="font-medium text-primary">{delayText(report.delivery.daysVsPlan)}</dd></div>
            <div><dt className="text-xs uppercase tracking-wide text-secondary">Milestones</dt><dd className="font-medium text-primary">{report.milestones.complete} of {report.milestones.total} complete</dd></div>
            <div><dt className="text-xs uppercase tracking-wide text-secondary">Tasks</dt><dd className="font-medium text-primary">{report.tasks.done} of {report.tasks.total} done</dd></div>
            <div><dt className="text-xs uppercase tracking-wide text-secondary">Overdue items</dt><dd className="font-medium text-primary">{report.overdue.total}</dd></div>
            <div><dt className="text-xs uppercase tracking-wide text-secondary">Time logged</dt><dd className="font-medium text-primary">{hours(report.time.totalMinutes)}</dd></div>
            <div><dt className="text-xs uppercase tracking-wide text-secondary">Deliverables accepted</dt><dd className="font-medium text-primary">{report.deliverables.accepted} of {report.deliverables.total}</dd></div>
            <div><dt className="text-xs uppercase tracking-wide text-secondary">Planned due date</dt><dd className="font-medium text-primary">{report.delivery.plannedDueDate ?? 'Not set'}</dd></div>
            <div><dt className="text-xs uppercase tracking-wide text-secondary">Delivered on</dt><dd className="font-medium text-primary">{report.delivery.deliveredOn ?? 'Not yet'}</dd></div>
          </dl>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <h3 className="mb-2 font-medium text-primary">Milestones</h3>
              {report.milestones.rows.length === 0 ? <p className="text-secondary">No milestones.</p> : (
                <ul className="space-y-1 text-secondary">
                  {report.milestones.rows.map((m) => (
                    <li key={m.title}>{m.title}: {m.status}{m.dueDate ? `, due ${m.dueDate}` : ''}{m.approvedOn ? `, approved ${m.approvedOn}` : ''}</li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="mb-2 font-medium text-primary">Deliverables</h3>
              {report.deliverables.rows.length === 0 ? <p className="text-secondary">No deliverables.</p> : (
                <ul className="space-y-1 text-secondary">
                  {report.deliverables.rows.map((d) => <li key={`${d.title}-${d.version}`}>{d.title} (v{d.version}): {d.status}</li>)}
                </ul>
              )}
            </div>
          </div>

          <div>
            <h3 className="mb-2 font-medium text-primary">Budget against spend</h3>
            {report.budget.rows.length === 0 ? <p className="text-secondary">No budget or spend recorded.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-secondary">
                  <thead>
                    <tr className="text-xs uppercase tracking-wide">
                      <th scope="col" className="py-2 pr-4">Category</th>
                      <th scope="col" className="py-2 pr-4 text-right">Budget</th>
                      <th scope="col" className="py-2 pr-4 text-right">Spent</th>
                      <th scope="col" className="py-2 text-right">Remaining</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.budget.rows.map((b) => (
                      <tr key={b.category} className="border-t border-border">
                        <td className="py-2 pr-4 capitalize">{b.category.replace(/_/g, ' ')}{b.overspent ? ' (over budget)' : ''}</td>
                        <td className="py-2 pr-4 text-right">{rupees(b.budgetMinor)}</td>
                        <td className="py-2 pr-4 text-right">{rupees(b.spentMinor)}</td>
                        <td className="py-2 text-right">{rupees(b.remainingMinor)}</td>
                      </tr>
                    ))}
                    <tr className="border-t border-border font-medium text-primary">
                      <td className="py-2 pr-4">Total</td>
                      <td className="py-2 pr-4 text-right">{rupees(report.budget.totalBudgetMinor)}</td>
                      <td className="py-2 pr-4 text-right">{rupees(report.budget.totalSpentMinor)}</td>
                      <td className="py-2 text-right">{rupees(report.budget.totalBudgetMinor - report.budget.totalSpentMinor)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
