'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';
import { adjacentStatus, dropCheck } from '@/lib/kanban-drop';
import { CompletionReport } from '@/components/admin/CompletionReport';

type TaskStatus = 'todo' | 'doing' | 'blocked' | 'done';
type Task = {
  id: number;
  title: string;
  status: TaskStatus;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  assignee: string | null;
  dueDate: string | null;
  milestoneId: number | null;
  parentTaskId: number | null;
  dependsOn: number[];
};
type Milestone = { id: number; title: string; status: string; dueDate: string | null };
type Project = { id: number; name: string; status: string; milestones: Milestone[]; deliverables: { id: number; title: string; version: number; status: string }[] };
type Person = { id: number; fullName: string };

const COLUMNS: { key: TaskStatus; label: string }[] = [
  { key: 'todo', label: 'To do' },
  { key: 'doing', label: 'In progress' },
  { key: 'blocked', label: 'Blocked' },
  { key: 'done', label: 'Done' },
];
const MILESTONE_STATUSES = ['pending', 'in_progress', 'awaiting_approval'];
const TODAY = new Date().toISOString().slice(0, 10);

export default function ProjectBoardPage({ params }: { params: { id: string } }) {
  const projectId = Number(params.id);
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({ title: '', priority: 'normal', dueDate: '', milestoneId: '', parentTaskId: '' });
  const [timeFor, setTimeFor] = useState<{ taskId: number; employeeId: string; hours: string; minutes: string; workDate: string } | null>(null);
  const [wip, setWip] = useState<Array<{ status: string; max: number | null; count: number }>>([]);
  const wipFor = (key: string) => wip.find((w) => w.status === key);
  const [dragId, setDragId] = useState<number | null>(null);
  const [blocks, setBlocks] = useState<Array<{ id: number; taskTitle: string; fromStatus: TaskStatus; toStatus: TaskStatus; limitAtBlock: number; countAtBlock: number; actor: string; createdAt: string }>>([]);
  const [dropHover, setDropHover] = useState<TaskStatus | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, t, e, w, b] = await Promise.all([
        adminApi<Project>(`/admin/projects/${projectId}`),
        adminApi<Task[]>(`/admin/projects/${projectId}/tasks`),
        adminApi<Person[]>('/admin/workforce/employees?status=active').catch(() => [] as Person[]),
        adminApi<Array<{ status: string; max: number | null; count: number }>>(`/admin/projects/${projectId}/wip-limits`).catch(() => []),
        adminApi<typeof blocks>(`/admin/projects/${projectId}/wip-blocks`).catch(() => []),
      ]);
      setBlocks(b);
      setProject(p);
      setTasks(t);
      setPeople(e);
      setWip(w);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
    setLoading(false);
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  function moveTask(id: number, to: TaskStatus) {
    const task = tasks.find((t) => t.id === id);
    if (!task || task.status === to) return;
    const check = dropCheck({
      from: task.status,
      to,
      countInTarget: tasks.filter((t) => t.status === to).length,
      limit: wipFor(to)?.max ?? null,
      targetLabel: COLUMNS.find((c) => c.key === to)?.label ?? to,
    });
    if (!check.ok) {
      setError(check.message);
      return;
    }
    act(() => adminApi(`/admin/projects/tasks/${id}/status`, { method: 'POST', body: { status: to } }), 'Task moved');
  }

  async function act(fn: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      setNotice(success);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  const taskTitle = (id: number) => tasks.find((t) => t.id === id)?.title ?? `Task ${id}`;

  if (loading) return <main className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin text-secondary" aria-label="Loading project" /></main>;
  if (!project) return <main className="p-8 text-secondary">{error || 'Project not found.'}</main>;

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-6 max-w-7xl space-y-1">
        <Link href="/admin/dashboard/projects" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
          <ArrowLeft size={16} /> All projects
        </Link>
        <h1 className="text-2xl font-bold text-primary">{project.name}</h1>
        <p className="text-sm text-secondary">Status: {project.status.replace('_', ' ')}</p>
        <Link href={`/admin/dashboard/projects/${projectId}/timeline`} className="inline-block pt-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
          View timeline
        </Link>
        <Link href={`/admin/dashboard/projects/${projectId}/calendar`} className="ml-4 inline-block pt-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
          View calendar
        </Link>
        <Link href={`/admin/dashboard/projects/${projectId}/budget`} className="ml-4 inline-block pt-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
          Budget
        </Link>
      </header>

      <div className="mx-auto max-w-7xl space-y-6">
        {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-primary">{notice}</p>}

        {/* New task */}
        <Card className="grid gap-3 md:grid-cols-6">
          <Input className="md:col-span-2" aria-label="Task title" placeholder="New task" maxLength={200} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          <select aria-label="Priority" className="h-12 rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value })}>
            {['low', 'normal', 'high', 'urgent'].map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <Input aria-label="Due date" type="date" value={draft.dueDate} onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })} />
          <select aria-label="Milestone" className="h-12 rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={draft.milestoneId} onChange={(e) => setDraft({ ...draft, milestoneId: e.target.value })}>
            <option value="">No milestone</option>
            {project.milestones.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
          </select>
          <select aria-label="Parent task" className="h-12 rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={draft.parentTaskId} onChange={(e) => setDraft({ ...draft, parentTaskId: e.target.value })}>
            <option value="">Top-level task</option>
            {tasks.filter((t) => t.parentTaskId === null).map((t) => <option key={t.id} value={t.id}>Subtask of: {t.title}</option>)}
          </select>
          <div className="md:col-span-6 flex justify-end">
            <Button disabled={busy || draft.title.trim().length < 2}
              onClick={() => act(async () => {
                await adminApi(`/admin/projects/${projectId}/tasks`, {
                  method: 'POST',
                  body: {
                    title: draft.title,
                    priority: draft.priority,
                    dueDate: draft.dueDate || null,
                    milestoneId: draft.milestoneId ? Number(draft.milestoneId) : null,
                    parentTaskId: draft.parentTaskId ? Number(draft.parentTaskId) : null,
                  },
                });
                setDraft({ title: '', priority: 'normal', dueDate: '', milestoneId: '', parentTaskId: '' });
              }, 'Task added')}>
              Add task
            </Button>
          </div>
        </Card>

        {/* Refused moves: which task a WIP limit stopped, and why */}
        <Card className="space-y-3 p-4">
          <h2 className="font-semibold text-primary">Blocked moves</h2>
          <p className="text-xs text-secondary">Moves refused because the target column was at its WIP limit. Newest first.</p>
          {blocks.length === 0 ? (
            <p className="text-sm text-secondary">No blocked moves recorded for this project.</p>
          ) : (
            <ul className="space-y-2">
              {blocks.map((b) => (
                <li key={b.id} className="rounded-lg border border-subtle p-3 text-sm">
                  <span className="font-medium text-primary">{b.taskTitle}</span>
                  <span className="text-secondary"> could not move from {COLUMNS.find((c) => c.key === b.fromStatus)?.label ?? b.fromStatus} to {COLUMNS.find((c) => c.key === b.toStatus)?.label ?? b.toStatus}: the column held {b.countAtBlock} of {b.limitAtBlock}.</span>
                  <p className="text-xs text-secondary">{b.actor} · {new Date(b.createdAt).toLocaleString()}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Board */}
        <div className="grid gap-4 overflow-x-auto md:grid-cols-4">
          {COLUMNS.map((col) => {
            const inCol = tasks.filter((t) => t.status === col.key);
            return (
              <section key={col.key} aria-label={col.label}
                className={`flex min-w-[240px] flex-col gap-3 rounded-xl p-1 ${dropHover === col.key ? 'bg-bg-elevated' : ''}`}
                onDragOver={(e) => { if (dragId !== null && !busy) { e.preventDefault(); setDropHover(col.key); } }}
                onDragLeave={() => setDropHover(null)}
                onDrop={(e) => { e.preventDefault(); const id = dragId; setDragId(null); setDropHover(null); if (id !== null) moveTask(id, col.key); }}>
                <h2 className="px-1 font-semibold text-primary">
                  {col.label}{' '}
                  <span className={`text-sm font-normal ${wipFor(col.key)?.max && inCol.length > (wipFor(col.key)?.max ?? 0) ? 'text-brand-danger' : 'text-secondary'}`}>
                    ({inCol.length}{wipFor(col.key)?.max ? ` / ${wipFor(col.key)?.max}` : ''})
                  </span>
                </h2>
                <label className="flex items-center gap-2 px-1 text-xs text-secondary">
                  WIP limit
                  <input
                    type="number"
                    min={1}
                    max={200}
                    aria-label={`WIP limit for ${col.label}`}
                    key={`wip-${col.key}-${wipFor(col.key)?.max ?? 'none'}`}
                    defaultValue={wipFor(col.key)?.max ?? ''}
                    placeholder="none"
                    className="w-20 rounded-lg border border-subtle bg-bg-elevated px-2 py-1 text-primary"
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      const max = v === '' ? null : Number(v);
                      if (max !== null && (!Number.isInteger(max) || max < 1 || max > 200)) {
                        setError('WIP limit must be a whole number from 1 to 200');
                        return;
                      }
                      if (max === (wipFor(col.key)?.max ?? null)) return;
                      act(() => adminApi(`/admin/projects/${projectId}/wip-limits/${col.key}`, { method: 'PUT', body: { max } }), 'WIP limit saved');
                    }}
                  />
                </label>
                {inCol.map((t) => {
                  const overdue = t.status !== 'done' && t.dueDate !== null && t.dueDate < TODAY;
                  const blockedBy = t.dependsOn.filter((d) => tasks.find((x) => x.id === d)?.status !== 'done');
                  return (
                    <div key={t.id} draggable={!busy} data-testid={`task-card-${t.id}`}
                      onDragStart={() => setDragId(t.id)}
                      onDragEnd={() => { setDragId(null); setDropHover(null); }}
                      className={dragId === t.id ? 'opacity-50' : ''}>
                    <Card className="space-y-3 p-4">
                      <div>
                        <p className="font-medium text-primary">{t.parentTaskId ? '↳ ' : ''}{t.title}</p>
                        <p className="text-xs text-secondary">
                          {t.priority}{t.assignee ? ` · ${t.assignee}` : ''}{t.dueDate ? ` · due ${formatDate(t.dueDate)}` : ''}
                        </p>
                        {overdue && <Badge className="mt-1 border-brand-danger/50 text-brand-danger">Overdue</Badge>}
                        {blockedBy.length > 0 && (
                          <p className="mt-1 text-xs text-amber-600">Waiting on: {blockedBy.map(taskTitle).join(', ')}</p>
                        )}
                      </div>

                      <div className="flex gap-2">
                        <button type="button" aria-label={`Move ${t.title} left`} disabled={busy || !adjacentStatus(t.status, -1)}
                          className="h-9 flex-1 rounded-lg border border-subtle text-sm text-primary disabled:opacity-40"
                          onClick={() => { const to = adjacentStatus(t.status, -1); if (to) moveTask(t.id, to); }}>← Move left</button>
                        <button type="button" aria-label={`Move ${t.title} right`} disabled={busy || !adjacentStatus(t.status, 1)}
                          className="h-9 flex-1 rounded-lg border border-subtle text-sm text-primary disabled:opacity-40"
                          onClick={() => { const to = adjacentStatus(t.status, 1); if (to) moveTask(t.id, to); }}>Move right →</button>
                      </div>
                      <label className="block text-xs text-secondary">
                        Status
                        <select className="mt-1 h-9 w-full rounded-lg border border-subtle bg-base/70 px-2 text-sm text-primary" value={t.status} disabled={busy}
                          onChange={(e) => act(() => adminApi(`/admin/projects/tasks/${t.id}/status`, { method: 'POST', body: { status: e.target.value } }), 'Task moved')}>
                          {COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                        </select>
                      </label>

                      <details className="text-xs text-secondary">
                        <summary className="cursor-pointer text-primary">Details</summary>
                        <div className="mt-2 space-y-2">
                          <label className="block">Assignee
                            <select className="mt-1 h-9 w-full rounded-lg border border-subtle bg-base/70 px-2 text-sm text-primary" value={t.assignee ?? ''} disabled={busy}
                              onChange={(e) => act(() => adminApi(`/admin/projects/tasks/${t.id}`, { method: 'PATCH', body: { assignee: e.target.value || null } }), 'Assignee saved')}>
                              <option value="">Unassigned</option>
                              {people.map((p) => <option key={p.id} value={p.fullName}>{p.fullName}</option>)}
                            </select>
                          </label>
                          <label className="block">Depends on
                            <select className="mt-1 h-9 w-full rounded-lg border border-subtle bg-base/70 px-2 text-sm text-primary" value="" disabled={busy}
                              onChange={(e) => e.target.value && act(() => adminApi(`/admin/projects/tasks/${t.id}/dependencies`, { method: 'POST', body: { dependsOnId: Number(e.target.value) } }), 'Dependency added')}>
                              <option value="">Add a dependency…</option>
                              {tasks.filter((x) => x.id !== t.id && !t.dependsOn.includes(x.id)).map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
                            </select>
                          </label>
                          {t.dependsOn.map((d) => (
                            <div key={d} className="flex items-center justify-between">
                              <span>{taskTitle(d)}</span>
                              <button className="text-brand-danger hover:underline" disabled={busy}
                                onClick={() => act(() => adminApi(`/admin/projects/tasks/${t.id}/dependencies/${d}`, { method: 'DELETE' }), 'Dependency removed')}>remove</button>
                            </div>
                          ))}
                          {timeFor?.taskId === t.id ? (
                            <div className="space-y-2 rounded-lg border border-subtle p-2">
                              <select aria-label="Who worked on it" className="h-9 w-full rounded-lg border border-subtle bg-base/70 px-2 text-sm text-primary" value={timeFor.employeeId} onChange={(e) => setTimeFor({ ...timeFor, employeeId: e.target.value })}>
                                <option value="">Choose person</option>
                                {people.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
                              </select>
                              <div className="grid grid-cols-2 gap-2">
                                <Input className="h-9" type="number" min={0} max={24} aria-label="Hours" placeholder="Hours" value={timeFor.hours} onChange={(e) => setTimeFor({ ...timeFor, hours: e.target.value })} />
                                <Input className="h-9" type="number" min={0} max={59} aria-label="Minutes" placeholder="Minutes" value={timeFor.minutes} onChange={(e) => setTimeFor({ ...timeFor, minutes: e.target.value })} />
                              </div>
                              <Input className="h-9" type="date" max={TODAY} aria-label="Work date" value={timeFor.workDate} onChange={(e) => setTimeFor({ ...timeFor, workDate: e.target.value })} />
                              <div className="flex gap-2">
                                <Button size="sm" disabled={busy || !timeFor.employeeId || (Number(timeFor.hours || 0) * 60 + Number(timeFor.minutes || 0)) < 1}
                                  onClick={() => act(async () => {
                                    await adminApi(`/admin/projects/tasks/${t.id}/time`, {
                                      method: 'POST',
                                      body: {
                                        employeeId: Number(timeFor.employeeId),
                                        workDate: timeFor.workDate,
                                        minutes: Number(timeFor.hours || 0) * 60 + Number(timeFor.minutes || 0),
                                      },
                                    });
                                    setTimeFor(null);
                                  }, 'Time logged')}>Save time</Button>
                                <Button size="sm" variant="ghost" onClick={() => setTimeFor(null)}>Cancel</Button>
                              </div>
                            </div>
                          ) : (
                            <Button size="sm" variant="outline" onClick={() => setTimeFor({ taskId: t.id, employeeId: '', hours: '', minutes: '', workDate: TODAY })}>Log time</Button>
                          )}
                        </div>
                      </details>
                    </Card>
                    </div>
                  );
                })}
                {inCol.length === 0 && <p className="rounded-2xl border border-dashed border-subtle p-4 text-center text-xs text-muted">Nothing here</p>}
              </section>
            );
          })}
        </div>

        {/* Milestones and deliverables */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="space-y-3">
            <h2 className="text-lg font-semibold text-primary">Milestones</h2>
            {project.milestones.length === 0 && <p className="text-sm text-secondary">No milestones yet.</p>}
            {project.milestones.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-3 text-sm">
                <div>
                  <p className="text-primary">{m.title}</p>
                  <p className="text-xs text-secondary">Due {formatDate(m.dueDate)}</p>
                </div>
                {m.status === 'approved' ? <Badge>Approved by client</Badge> : (
                  <select aria-label={`Status for ${m.title}`} className="h-9 rounded-lg border border-subtle bg-base/70 px-2 text-sm text-primary" value={m.status} disabled={busy}
                    onChange={(e) => act(() => adminApi(`/admin/projects/milestones/${m.id}/status`, { method: 'POST', body: { status: e.target.value } }), 'Milestone updated')}>
                    {MILESTONE_STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                  </select>
                )}
              </div>
            ))}
          </Card>
          <Card className="space-y-3">
            <h2 className="text-lg font-semibold text-primary">Deliverables</h2>
            {project.deliverables.length === 0 && <p className="text-sm text-secondary">No deliverables yet.</p>}
            {project.deliverables.map((d) => (
              <p key={d.id} className="text-sm text-primary">{d.title} <span className="text-xs text-secondary">v{d.version} · {d.status.replace('_', ' ')}</span></p>
            ))}
          </Card>
        </div>
        <CompletionReport projectId={project.id} />
      </div>
    </main>
  );
}
