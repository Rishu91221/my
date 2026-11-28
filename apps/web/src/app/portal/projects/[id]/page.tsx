'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { portalApi } from '@/lib/portal-api';
import { errorMessage, formatDate } from '@/lib/admin-api';

type Milestone = { id: number; title: string; status: string; dueDate: string | null };
type Deliverable = { id: number; title: string; fileUrl: string; version: number; status: string; feedback: string | null };
type Message = { id: number; authorType: 'admin' | 'client'; authorName: string; body: string; createdAt: string };
type Project = { id: number; name: string; status: string; dueDate: string | null; milestones: Milestone[]; deliverables: Deliverable[]; messages: Message[] };
type Task = { id: number; title: string; status: string; dueDate: string | null; milestoneId: number | null };

const TASK_LABEL: Record<string, string> = { todo: 'Not started', doing: 'In progress', blocked: 'Blocked', done: 'Done' };

export default function PortalProjectPage({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [feedback, setFeedback] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    try {
      const [p, t] = await Promise.all([portalApi<Project>(`/portal/projects/${id}`), portalApi<Task[]>(`/portal/projects/${id}/tasks`)]);
      setProject(p);
      setTasks(t);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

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

  if (!project) return <main className="mx-auto max-w-4xl px-4 py-10 text-secondary">{error || 'Loading project…'}</main>;

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-4 py-10">
      <div className="space-y-1">
        <Link href="/portal/projects" className="text-sm text-secondary hover:text-primary">← All projects</Link>
        <h1 className="text-3xl font-bold text-primary">{project.name}</h1>
        <p className="text-sm text-secondary">Status {project.status.replace('_', ' ')} · due {formatDate(project.dueDate)}</p>
      </div>

      {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-primary">{notice}</p>}

      <section aria-labelledby="milestones" className="space-y-3">
        <h2 id="milestones" className="text-xl font-semibold text-primary">Milestones</h2>
        {project.milestones.length === 0 && <p className="text-sm text-secondary">No milestones yet.</p>}
        {project.milestones.map((m) => (
          <Card key={m.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-medium text-primary">{m.title}</p>
              <p className="text-xs text-secondary">Due {formatDate(m.dueDate)}</p>
            </div>
            {m.status === 'approved' ? <Badge>Approved</Badge> : m.status === 'awaiting_approval' ? (
              <Button size="sm" disabled={busy} onClick={() => act(() => portalApi(`/portal/milestones/${m.id}/approve`, { method: 'POST' }), 'Milestone approved')}>Approve milestone</Button>
            ) : <Badge>{m.status.replace('_', ' ')}</Badge>}
          </Card>
        ))}
      </section>

      <section aria-labelledby="deliverables" className="space-y-3">
        <h2 id="deliverables" className="text-xl font-semibold text-primary">Deliverables</h2>
        {project.deliverables.length === 0 && <p className="text-sm text-secondary">Nothing to review yet.</p>}
        {project.deliverables.map((d) => (
          <Card key={d.id} className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <a href={d.fileUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-brand hover:underline">{d.title}</a>
                <p className="text-xs text-secondary">Version {d.version}</p>
              </div>
              <Badge>{d.status.replace('_', ' ')}</Badge>
            </div>
            {d.feedback && <p className="text-sm text-secondary">Your feedback: {d.feedback}</p>}
            {d.status === 'submitted' && (
              <div className="space-y-2">
                <Textarea aria-label="Feedback for changes" placeholder="What should change? (needed to request changes)" maxLength={2000} value={feedback[d.id] ?? ''} onChange={(e) => setFeedback({ ...feedback, [d.id]: e.target.value })} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy} onClick={() => act(() => portalApi(`/portal/deliverables/${d.id}/decision`, { method: 'POST', body: { decision: 'approve' } }), 'Deliverable approved')}>Approve</Button>
                  <Button size="sm" variant="secondary" disabled={busy || !(feedback[d.id] ?? '').trim()}
                    onClick={() => act(() => portalApi(`/portal/deliverables/${d.id}/decision`, { method: 'POST', body: { decision: 'request_changes', feedback: feedback[d.id] } }), 'Changes requested')}>
                    Request changes
                  </Button>
                </div>
              </div>
            )}
          </Card>
        ))}
      </section>

      <section aria-labelledby="tasks" className="space-y-3">
        <h2 id="tasks" className="text-xl font-semibold text-primary">Work in progress</h2>
        {tasks.length === 0 && <p className="text-sm text-secondary">The team has not published tasks yet.</p>}
        <ul className="divide-y divide-subtle rounded-2xl border border-subtle">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 p-4 text-sm">
              <span className="text-primary">{t.title}</span>
              <span className="text-secondary">{TASK_LABEL[t.status] ?? t.status}{t.dueDate ? ` · due ${formatDate(t.dueDate)}` : ''}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="messages" className="space-y-3">
        <h2 id="messages" className="text-xl font-semibold text-primary">Messages</h2>
        <ul className="space-y-2">
          {project.messages.map((m) => (
            <li key={m.id} className={`rounded-xl p-3 text-sm ${m.authorType === 'client' ? 'bg-brand/5' : 'bg-surface'}`}>
              <p className="text-xs text-secondary">{m.authorType === 'client' ? 'You' : 'Nova Horizon team'} · {formatDate(m.createdAt)}</p>
              <p className="mt-1 whitespace-pre-wrap text-primary">{m.body}</p>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <Input aria-label="Message to the team" placeholder="Write a message to the team" maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} />
          <Button disabled={busy || !message.trim()} onClick={() => act(async () => { await portalApi(`/portal/projects/${id}/messages`, { method: 'POST', body: { body: message } }); setMessage(''); }, 'Message sent')}>Send</Button>
        </div>
      </section>
    </main>
  );
}
