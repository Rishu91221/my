'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';

type ProjectRow = {
  id: number;
  name: string;
  status: 'planning' | 'active' | 'on_hold' | 'done';
  contactId: number;
  dueDate: string | null;
  progressPct: number;
  taskCount: number;
  openTasks: number;
  overdueTasks: number;
  blockedTasks: number;
  loggedMinutes: number;
  milestonesApproved: number;
  milestoneCount: number;
};

const STATUSES = ['planning', 'active', 'on_hold', 'done'] as const;

export default function ProjectsPage() {
  const [rows, setRows] = useState<ProjectRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ contactId: '', name: '', dueDate: '' });

  const load = useCallback(async () => {
    try {
      setRows(await adminApi<ProjectRow[]>('/admin/projects'));
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
    setLoading(false);
  }, []);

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

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-8 flex max-w-7xl flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft size={16} /> Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-primary">Projects</h1>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[1fr_320px]">
        <section className="space-y-4" aria-label="Project list">
          {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}
          {notice && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-primary">{notice}</p>}

          {loading ? <Loader2 className="animate-spin text-secondary" aria-label="Loading projects" /> : rows.length === 0 ? (
            <p className="text-sm text-secondary">No projects yet. Projects start from accepted quotes or a contact.</p>
          ) : (
            rows.map((p) => (
              <Card key={p.id} className="space-y-4 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Link href={`/admin/dashboard/projects/${p.id}`} className="text-lg font-semibold text-primary hover:underline">{p.name}</Link>
                    <p className="text-xs text-secondary">Due {formatDate(p.dueDate)} · {p.taskCount} tasks · {(p.loggedMinutes / 60).toFixed(1)} h logged</p>
                  </div>
                  <select aria-label={`Status for ${p.name}`} className="h-9 rounded-lg border border-subtle bg-base/70 px-2 text-sm text-primary" value={p.status} disabled={busy}
                    onChange={(e) => act(() => adminApi(`/admin/projects/${p.id}`, { method: 'PATCH', body: { status: e.target.value } }), 'Status updated')}>
                    {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                  </select>
                </div>

                <div className="flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface" role="img" aria-label={`${p.progressPct}% of tasks done`}>
                    <div className="h-full bg-brand" style={{ width: `${p.progressPct}%` }} />
                  </div>
                  <span className="w-12 text-right text-sm text-secondary">{p.progressPct}%</span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Badge>{p.milestonesApproved} of {p.milestoneCount} milestones approved</Badge>
                  {p.overdueTasks > 0 && <Badge className="border-brand-danger/50 text-brand-danger">{p.overdueTasks} overdue</Badge>}
                  {p.blockedTasks > 0 && <Badge className="border-amber-500/50 text-amber-600">{p.blockedTasks} blocked</Badge>}
                </div>
              </Card>
            ))
          )}
        </section>

        <aside>
          <Card className="space-y-3">
            <h2 className="text-lg font-semibold text-primary">New project</h2>
            <Input aria-label="Contact ID" placeholder="Contact ID" inputMode="numeric" value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value.replace(/\D/g, '') })} />
            <Input aria-label="Project name" placeholder="Project name" maxLength={160} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <Input aria-label="Due date" type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
            <p className="text-xs text-secondary">Start a project from an accepted quote in the sales screen to keep the price and scope linked.</p>
            <Button className="w-full" disabled={busy || !form.contactId || form.name.trim().length < 2}
              onClick={() => act(async () => {
                await adminApi('/admin/projects', { method: 'POST', body: { contactId: Number(form.contactId), name: form.name.trim(), dueDate: form.dueDate || undefined } });
                setForm({ contactId: '', name: '', dueDate: '' });
              }, 'Project created')}>
              Create project
            </Button>
          </Card>
        </aside>
      </div>
    </main>
  );
}
