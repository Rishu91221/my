'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, Plus, Trash2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';
import {
  LIMITS, WORKFLOW_ACTIONS, WORKFLOW_OPS, WORKFLOW_TRIGGERS, buildWorkflow,
  type ActionDraft, type ConditionDraft,
} from '@/lib/forms';

type Workflow = {
  id: number; name: string; trigger: string; enabled: boolean; createdBy: string; createdAt: string;
  definition: { conditions?: unknown[]; actions?: unknown[] };
};
type Run = { id: number; workflowId: number; status: string; lastError: string | null; updatedAt: string };

const emptyCondition = (): ConditionDraft => ({ field: '', op: 'eq', value: '' });
const emptyAction = (): ActionDraft => ({ type: 'notify', to: '', title: '', subject: '', body: '', assignee: '' });
const ACTION_LABELS: Record<string, string> = { notify: 'Notify a team member', create_task: 'Create a task', send_email: 'Send an email' };

export default function WorkflowsPage() {
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [totp, setTotp] = useState('');
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<string>(WORKFLOW_TRIGGERS[0]);
  const [conditions, setConditions] = useState<ConditionDraft[]>([]);
  const [actions, setActions] = useState<ActionDraft[]>([emptyAction()]);
  const [problems, setProblems] = useState<string[]>([]);

  const load = useCallback(async () => {
    const [w, r] = await Promise.all([adminApi<Workflow[]>('/admin/workflows'), adminApi<Run[]>('/admin/workflows/runs')]);
    setWorkflows(w);
    setRuns(r);
  }, []);

  useEffect(() => {
    load()
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, [load]);

  async function act(fn: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      setNotice(success);
      setTotp('');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  function create() {
    const built = buildWorkflow({ name, trigger, conditions, actions });
    if (!built.ok) {
      setProblems(built.errors);
      return;
    }
    setProblems([]);
    act(async () => {
      await adminApi('/admin/workflows', { method: 'POST', body: { name: built.name, definition: built.definition, totpCode: totp } });
      setName('');
      setConditions([]);
      setActions([emptyAction()]);
    }, 'Workflow created and switched on');
  }

  const updateAction = (i: number, patch: Partial<ActionDraft>) => setActions(actions.map((a, n) => (n === i ? { ...a, ...patch } : a)));
  const updateCondition = (i: number, patch: Partial<ConditionDraft>) => setConditions(conditions.map((c, n) => (n === i ? { ...c, ...patch } : c)));

  if (loading) return <main className="flex min-h-screen items-center justify-center"><Loader2 className="animate-spin text-secondary" aria-label="Loading workflows" /></main>;

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-6 max-w-6xl space-y-1">
        <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary"><ArrowLeft size={16} /> Dashboard</Link>
        <h1 className="text-2xl font-bold text-primary">Workflows</h1>
        <p className="text-sm text-secondary">When an event happens, run the steps below in order. Each event runs a workflow once. Failed steps retry with a back-off, up to five attempts.</p>
      </header>

      <div className="mx-auto max-w-6xl space-y-6">
        {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-primary">{notice}</p>}

        <Card className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <p className="text-sm text-secondary">Creating or switching a workflow changes what runs automatically, so each change needs a 2FA code.</p>
          <Input aria-label="2FA code" placeholder="2FA code" inputMode="numeric" maxLength={20} className="h-10 w-40" value={totp} onChange={(e) => setTotp(e.target.value)} />
        </Card>

        {/* Existing workflows */}
        <Card className="space-y-4">
          <h2 className="text-lg font-semibold text-primary">Existing workflows</h2>
          {workflows.length === 0 && <p className="text-sm text-secondary">No workflows yet.</p>}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-subtle text-left text-xs text-secondary">
                  <th scope="col" className="py-2 pr-3 font-semibold">Name</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Trigger</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Steps</th>
                  <th scope="col" className="py-2 pr-3 font-semibold">Created</th>
                  <th scope="col" className="py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {workflows.map((w) => (
                  <tr key={w.id} className="border-b border-subtle last:border-b-0">
                    <td className="py-2 pr-3 font-medium text-primary">{w.name}</td>
                    <td className="py-2 pr-3 text-secondary"><code>{w.trigger}</code></td>
                    <td className="py-2 pr-3 text-secondary">{w.definition.conditions?.length ?? 0} condition(s), {w.definition.actions?.length ?? 0} action(s)</td>
                    <td className="py-2 pr-3 text-secondary">{formatDate(w.createdAt)} by {w.createdBy}</td>
                    <td className="py-2">
                      <Button size="sm" variant={w.enabled ? 'outline' : 'ghost'} disabled={busy || totp.trim().length < 6}
                        aria-label={`${w.enabled ? 'Switch off' : 'Switch on'} ${w.name}`}
                        onClick={() => act(() => adminApi(`/admin/workflows/${w.id}/enabled`, { method: 'POST', body: { enabled: !w.enabled, totpCode: totp } }), w.enabled ? 'Workflow switched off' : 'Workflow switched on')}>
                        {w.enabled ? 'On · switch off' : 'Off · switch on'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* New workflow */}
        <Card className="space-y-5">
          <h2 className="text-lg font-semibold text-primary">New workflow</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1 text-sm text-secondary">Name
              <Input aria-label="Workflow name" maxLength={LIMITS.nameMax} placeholder="e.g. Chase invoices 30 days late" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="space-y-1 text-sm text-secondary">When this happens
              <select aria-label="Trigger" className="h-12 w-full rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={trigger} onChange={(e) => setTrigger(e.target.value)}>
                {WORKFLOW_TRIGGERS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
          </div>

          <section aria-labelledby="conditions-heading" className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 id="conditions-heading" className="font-semibold text-primary">Only if (all must be true)</h3>
              <Button size="sm" variant="ghost" disabled={conditions.length >= LIMITS.conditionsMax} onClick={() => setConditions([...conditions, emptyCondition()])}><Plus size={14} /> Add condition</Button>
            </div>
            {conditions.length === 0 && <p className="text-xs text-secondary">No conditions: the steps run every time the trigger fires.</p>}
            {conditions.map((c, i) => (
              <div key={i} className="grid gap-2 md:grid-cols-[1fr_140px_1fr_auto]">
                <Input aria-label={`Condition ${i + 1} field`} placeholder="field, e.g. lead.score" maxLength={LIMITS.fieldMax} value={c.field} onChange={(e) => updateCondition(i, { field: e.target.value })} />
                <select aria-label={`Condition ${i + 1} operator`} className="h-12 rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={c.op} onChange={(e) => updateCondition(i, { op: e.target.value })}>
                  {WORKFLOW_OPS.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
                <Input aria-label={`Condition ${i + 1} value`} placeholder={c.op === 'in' ? 'comma separated' : 'value'} value={c.value} onChange={(e) => updateCondition(i, { value: e.target.value })} />
                <Button size="sm" variant="ghost" aria-label={`Remove condition ${i + 1}`} onClick={() => setConditions(conditions.filter((_, n) => n !== i))}><Trash2 size={16} /></Button>
              </div>
            ))}
          </section>

          <section aria-labelledby="actions-heading" className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 id="actions-heading" className="font-semibold text-primary">Then do (in order)</h3>
              <Button size="sm" variant="ghost" disabled={actions.length >= LIMITS.actionsMax} onClick={() => setActions([...actions, emptyAction()])}><Plus size={14} /> Add step</Button>
            </div>
            {actions.map((a, i) => (
              <div key={i} className="space-y-2 rounded-xl border border-subtle p-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-secondary">Step {i + 1}</span>
                  <select aria-label={`Step ${i + 1} action`} className="h-10 flex-1 rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={a.type} onChange={(e) => updateAction(i, { type: e.target.value })}>
                    {WORKFLOW_ACTIONS.map((t) => <option key={t} value={t}>{ACTION_LABELS[t]}</option>)}
                  </select>
                  <Button size="sm" variant="ghost" aria-label={`Remove step ${i + 1}`} disabled={actions.length === 1} onClick={() => setActions(actions.filter((_, n) => n !== i))}><Trash2 size={16} /></Button>
                </div>
                {a.type === 'notify' && (
                  <div className="grid gap-2 md:grid-cols-2">
                    <Input aria-label={`Step ${i + 1} notification title`} placeholder="Notification title" maxLength={LIMITS.titleMax} value={a.title} onChange={(e) => updateAction(i, { title: e.target.value })} />
                    <Input aria-label={`Step ${i + 1} recipient`} placeholder="Recipient (blank = owner)" maxLength={80} value={a.to} onChange={(e) => updateAction(i, { to: e.target.value })} />
                  </div>
                )}
                {a.type === 'create_task' && (
                  <div className="grid gap-2 md:grid-cols-2">
                    <Input aria-label={`Step ${i + 1} task title`} placeholder="Task title" maxLength={LIMITS.titleMax} value={a.title} onChange={(e) => updateAction(i, { title: e.target.value })} />
                    <Input aria-label={`Step ${i + 1} assignee`} placeholder="Assignee (optional)" maxLength={80} value={a.assignee} onChange={(e) => updateAction(i, { assignee: e.target.value })} />
                  </div>
                )}
                {a.type === 'send_email' && (
                  <div className="grid gap-2 md:grid-cols-2">
                    <Input aria-label={`Step ${i + 1} recipient email`} type="email" placeholder="Recipient email" value={a.to} onChange={(e) => updateAction(i, { to: e.target.value })} />
                    <Input aria-label={`Step ${i + 1} subject`} placeholder="Subject" maxLength={200} value={a.subject} onChange={(e) => updateAction(i, { subject: e.target.value })} />
                    <textarea aria-label={`Step ${i + 1} body`} placeholder="Message body" rows={3} maxLength={5000} className="rounded-xl border border-subtle bg-base/70 p-3 text-primary md:col-span-2" value={a.body} onChange={(e) => updateAction(i, { body: e.target.value })} />
                  </div>
                )}
              </div>
            ))}
          </section>

          {problems.length > 0 && (
            <div role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">
              <p className="mb-1 font-semibold">Fix these before saving:</p>
              <ul className="list-disc space-y-1 pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
            </div>
          )}

          <div className="flex justify-end">
            <Button disabled={busy || totp.trim().length < 6} onClick={create}>Create workflow</Button>
          </div>
        </Card>

        {/* Recent runs */}
        <Card className="space-y-4">
          <h2 className="text-lg font-semibold text-primary">Recent runs</h2>
          {runs.length === 0 && <p className="text-sm text-secondary">No runs yet. They appear when a trigger fires.</p>}
          {runs.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-subtle text-left text-xs text-secondary">
                    <th scope="col" className="py-2 pr-3 font-semibold">Run</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">Workflow</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">Status</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">Last error</th>
                    <th scope="col" className="py-2 font-semibold">Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((r) => (
                    <tr key={r.id} className="border-b border-subtle last:border-b-0">
                      <td className="py-2 pr-3 text-secondary">#{r.id}</td>
                      <td className="py-2 pr-3 text-primary">{workflows.find((w) => w.id === r.workflowId)?.name ?? `#${r.workflowId}`}</td>
                      <td className="py-2 pr-3"><Badge className={r.status === 'failed' ? 'border-brand-danger/50 text-brand-danger' : ''}>{r.status}</Badge></td>
                      <td className="py-2 pr-3 text-xs text-secondary">{r.lastError ?? '—'}</td>
                      <td className="py-2 text-secondary">{formatDate(r.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}
