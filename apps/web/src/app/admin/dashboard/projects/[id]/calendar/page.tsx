'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { adminApi, errorMessage } from '@/lib/admin-api';
import { monthGrid, type CalendarItem } from '@/lib/calendar';

type TimelineRow = { id: number; title: string; status: string; start: string | null; end: string | null; overdue: boolean };
type Timeline = { rows: TimelineRow[]; milestones: { id: number; title: string; dueDate: string | null; status: string }[] };
type Project = { id: number; name: string };

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MAX_ITEMS_PER_CELL = 3;
const TODAY = new Date().toISOString().slice(0, 10);

export default function ProjectCalendarPage({ params }: { params: { id: string } }) {
  const projectId = Number(params.id);
  const now = new Date();
  const [year, setYear] = useState(now.getUTCFullYear());
  const [month, setMonth] = useState(now.getUTCMonth());
  const [project, setProject] = useState<Project | null>(null);
  const [timeline, setTimeline] = useState<Timeline | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [p, t] = await Promise.all([
          adminApi<Project>(`/admin/projects/${projectId}`),
          adminApi<Timeline>(`/admin/projects/${projectId}/timeline`),
        ]);
        if (!cancelled) {
          setProject(p);
          setTimeline(t);
          setError('');
        }
      } catch (err) {
        if (!cancelled) setError(errorMessage(err));
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const items = useMemo<CalendarItem[]>(() => {
    if (!timeline) return [];
    const taskItems: CalendarItem[] = timeline.rows
      .filter((r) => r.start && r.end)
      .map((r) => ({ kind: 'task', id: r.id, title: r.title, start: r.start!, end: r.end!, status: r.status, overdue: r.overdue }));
    const milestoneItems: CalendarItem[] = timeline.milestones
      .filter((m) => m.dueDate)
      .map((m) => ({ kind: 'milestone', id: m.id, title: m.title, start: m.dueDate!, end: m.dueDate!, status: m.status, overdue: false }));
    return [...taskItems, ...milestoneItems];
  }, [timeline]);

  const weeks = useMemo(() => monthGrid(year, month, items, TODAY), [year, month, items]);
  const monthName = new Date(Date.UTC(year, month, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  function shift(delta: number) {
    const d = new Date(Date.UTC(year, month + delta, 1));
    setYear(d.getUTCFullYear());
    setMonth(d.getUTCMonth());
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-secondary" aria-label="Loading calendar" />
      </main>
    );
  }
  if (!project || !timeline) return <main className="p-8 text-secondary">{error || 'Calendar not found.'}</main>;

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-6 max-w-7xl space-y-1">
        <Link href={`/admin/dashboard/projects/${projectId}`} className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
          <ArrowLeft size={16} /> Back to board
        </Link>
        <h1 className="text-2xl font-bold text-primary">{project.name}: calendar</h1>
      </header>

      <div className="mx-auto max-w-7xl space-y-6">
        {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}

        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" aria-label="Previous month" onClick={() => shift(-1)}><ChevronLeft size={16} /></Button>
              <Button size="sm" variant="outline" aria-label="Next month" onClick={() => shift(1)}><ChevronRight size={16} /></Button>
              <Button size="sm" variant="ghost" onClick={() => { setYear(now.getUTCFullYear()); setMonth(now.getUTCMonth()); }}>Today</Button>
            </div>
            <h2 className="text-lg font-semibold text-primary" aria-live="polite">{monthName}</h2>
          </div>

          {items.length === 0 ? (
            <p className="text-sm text-secondary">Nothing is dated yet. Add start and due dates on the board to see them here.</p>
          ) : null}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] table-fixed border-collapse text-sm">
              <caption className="sr-only">Tasks and milestones for {monthName}</caption>
              <thead>
                <tr>
                  {WEEKDAYS.map((d) => (
                    <th key={d} scope="col" className="border border-subtle bg-surface/60 px-2 py-2 text-left text-xs font-semibold text-secondary">{d}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weeks.map((row, wi) => (
                  <tr key={wi}>
                    {row.map((cell) => {
                      const shown = cell.items.slice(0, MAX_ITEMS_PER_CELL);
                      const extra = cell.items.length - shown.length;
                      return (
                        <td
                          key={cell.iso}
                          aria-label={`${cell.iso}${cell.items.length ? `, ${cell.items.length} item${cell.items.length > 1 ? 's' : ''}` : ''}`}
                          className={`h-28 align-top border border-subtle p-1.5 ${cell.inMonth ? 'bg-base/40' : 'bg-base/10 text-muted'}`}
                        >
                          <div className="mb-1 flex items-center justify-between">
                            <span className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs ${cell.isToday ? 'bg-brand-danger-fill font-semibold text-white' : 'text-secondary'}`}>
                              {cell.dayOfMonth}
                            </span>
                          </div>
                          <ul className="space-y-1">
                            {shown.map((it) => (
                              <li key={`${it.kind}-${it.id}`} className="truncate text-xs" title={`${it.title} (${it.status.replace('_', ' ')}${it.overdue ? ', overdue' : ''})`}>
                                {it.kind === 'milestone' ? (
                                  <span className="text-primary">◆ {it.title}</span>
                                ) : (
                                  <span className={it.overdue ? 'text-brand-danger' : it.status === 'done' ? 'text-emerald-600 line-through' : 'text-primary'}>
                                    {it.title}
                                  </span>
                                )}
                              </li>
                            ))}
                            {extra > 0 && <li className="text-xs text-secondary">+{extra} more</li>}
                          </ul>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-secondary">◆ marks a milestone. Red titles are overdue. Struck-through titles are done.</p>
        </Card>
      </div>
    </main>
  );
}
