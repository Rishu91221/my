'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';
import { layoutGantt, type GanttTask, type GanttMilestone } from '@/lib/gantt';

type TimelineRow = GanttTask & { parentTaskId: number | null };
type Timeline = { rows: TimelineRow[]; milestones: GanttMilestone[]; warnings: string[] };
type Project = { id: number; name: string; status: string };

const TRACK_MIN_WIDTH_PX = 720;
const LABEL_WIDTH_CLASS = 'w-56 shrink-0';

/** Bar colour follows status. Overdue wins so late work stands out even when it is still in progress. */
function barClass(status: string, overdue: boolean): string {
  if (overdue) return 'bg-brand-danger/80';
  if (status === 'done') return 'bg-emerald-500/70';
  if (status === 'blocked') return 'bg-amber-500/80';
  if (status === 'doing') return 'bg-sky-500/70';
  return 'bg-primary/30';
}

export default function ProjectTimelinePage({ params }: { params: { id: string } }) {
  const projectId = Number(params.id);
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

  const layout = useMemo(() => {
    if (!timeline) return null;
    const tasks: GanttTask[] = timeline.rows.map((r) => ({
      id: r.id,
      title: r.title,
      status: r.status,
      start: r.start,
      end: r.end,
      dependsOn: r.dependsOn,
      overdue: r.overdue,
    }));
    return layoutGantt(tasks, timeline.milestones, new Date().toISOString().slice(0, 10));
  }, [timeline]);

  const titleOf = (id: number) => timeline?.rows.find((r) => r.id === id)?.title ?? `Task ${id}`;

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Loader2 className="animate-spin text-secondary" aria-label="Loading timeline" />
      </main>
    );
  }
  if (!project || !timeline || !layout) {
    return <main className="p-8 text-secondary">{error || 'Timeline not found.'}</main>;
  }

  const hasChart = layout.bars.length > 0 || layout.milestones.length > 0;

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-6 max-w-7xl space-y-1">
        <Link href={`/admin/dashboard/projects/${projectId}`} className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
          <ArrowLeft size={16} /> Back to board
        </Link>
        <h1 className="text-2xl font-bold text-primary">{project.name}: timeline</h1>
        {layout.rangeStart && layout.rangeEnd && (
          <p className="text-sm text-secondary">
            {formatDate(layout.rangeStart)} to {formatDate(layout.rangeEnd)} · {layout.days} days
          </p>
        )}
      </header>

      <div className="mx-auto max-w-7xl space-y-6">
        {error && (
          <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">
            {error}
          </p>
        )}

        {timeline.warnings.length > 0 && (
          <Card className="space-y-2">
            <h2 className="font-semibold text-primary">Schedule warnings</h2>
            <ul className="space-y-1 text-sm text-amber-600">
              {timeline.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </Card>
        )}

        {!hasChart ? (
          <Card>
            <p className="text-sm text-secondary">No dated tasks or milestones yet. Add start and due dates on the board to see the timeline.</p>
          </Card>
        ) : (
          <Card className="overflow-x-auto p-0">
            <div style={{ minWidth: TRACK_MIN_WIDTH_PX + 224 }} className="relative">
              {/* Milestone row */}
              {layout.milestones.length > 0 && (
                <div className="flex items-center border-b border-subtle">
                  <div className={`${LABEL_WIDTH_CLASS} px-4 py-3 text-sm font-semibold text-primary`}>Milestones</div>
                  <div className="relative h-12 flex-1 border-l border-subtle">
                    {layout.milestones.map((m) => (
                      <div
                        key={m.id}
                        className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
                        style={{ left: `${m.leftPct}%` }}
                        title={`${m.title}: ${formatDate(m.dueDate)}${m.approved ? ' (approved)' : ''}`}
                      >
                        <span
                          role="img"
                          aria-label={`${m.title}, due ${formatDate(m.dueDate)}${m.approved ? ', approved by client' : ''}`}
                          className={`block h-3.5 w-3.5 rotate-45 border ${m.approved ? 'border-emerald-600 bg-emerald-500' : 'border-primary bg-surface'}`}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Task rows */}
              {layout.bars.map((b) => {
                const row = timeline.rows.find((r) => r.id === b.id);
                const waitingOn = (row?.dependsOn ?? []).filter((d) => timeline.rows.find((r) => r.id === d)?.status !== 'done');
                return (
                  <div key={b.id} className="flex items-center border-b border-subtle last:border-b-0">
                    <div className={`${LABEL_WIDTH_CLASS} px-4 py-3`}>
                      <p className="truncate text-sm font-medium text-primary" title={b.title}>
                        {row?.parentTaskId ? '↳ ' : ''}
                        {b.title}
                      </p>
                      <p className="text-xs text-secondary">
                        {b.status === 'todo' ? 'To do' : b.status === 'doing' ? 'In progress' : b.status === 'blocked' ? 'Blocked' : 'Done'}
                        {b.overdue && <Badge className="ml-2 border-brand-danger/50 text-brand-danger">Overdue</Badge>}
                      </p>
                      {waitingOn.length > 0 && (
                        <p className="truncate text-xs text-amber-600" title={waitingOn.map(titleOf).join(', ')}>
                          Waiting on {waitingOn.length} task{waitingOn.length > 1 ? 's' : ''}
                        </p>
                      )}
                    </div>
                    <div className="relative h-12 flex-1 border-l border-subtle">
                      <div
                        role="img"
                        aria-label={`${b.title}: ${formatDate(b.start)} to ${formatDate(b.end)}${b.overdue ? ', overdue' : ''}`}
                        className={`absolute top-1/2 h-5 -translate-y-1/2 rounded-md ${barClass(b.status, b.overdue)}`}
                        style={{ left: `${b.leftPct}%`, width: `max(${b.widthPct}%, 6px)` }}
                      />
                    </div>
                  </div>
                );
              })}

              {/* Today marker across every row */}
              {layout.todayPct !== null && (
                <div
                  aria-label="Today"
                  className="pointer-events-none absolute bottom-0 top-0 border-l-2 border-dashed border-brand-danger/70"
                  style={{ left: `calc(224px + (100% - 224px) * ${layout.todayPct / 100})` }}
                />
              )}
            </div>
          </Card>
        )}

        {layout.unscheduled.length > 0 && (
          <Card className="space-y-3">
            <h2 className="text-lg font-semibold text-primary">Not scheduled</h2>
            <p className="text-sm text-secondary">These tasks need a start and a due date before they appear on the chart.</p>
            <ul className="space-y-1 text-sm text-primary">
              {layout.unscheduled.map((t) => (
                <li key={t.id}>{t.title}</li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </main>
  );
}
