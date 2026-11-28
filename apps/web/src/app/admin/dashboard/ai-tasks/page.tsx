'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { adminApi, errorMessage } from '@/lib/admin-api';

const TASKS: Array<{ kind: string; label: string; subject: 'lead' | 'project' | 'ticket' | 'none'; field: 'text' | 'question' | 'none' }> = [
  { kind: 'lead_qualification', label: 'Qualify a lead', subject: 'lead', field: 'none' },
  { kind: 'project_brief', label: 'Project brief', subject: 'project', field: 'none' },
  { kind: 'project_risk', label: 'Project risks', subject: 'project', field: 'none' },
  { kind: 'resource_recommendation', label: 'Rebalance work', subject: 'project', field: 'none' },
  { kind: 'analytics_question', label: 'Ask about the numbers', subject: 'none', field: 'question' },
  { kind: 'seo_assist', label: 'Meta title and description', subject: 'none', field: 'text' },
  { kind: 'content_assist', label: 'Improve a draft', subject: 'none', field: 'text' },
  { kind: 'report_generation', label: 'Draft a report', subject: 'none', field: 'text' },
  { kind: 'support_reply', label: 'Draft a support reply', subject: 'ticket', field: 'none' },
];

type Result = { id: number; status: string; output: string | null; kind: string };

export default function AiTasksPage() {
  const [kind, setKind] = useState(TASKS[0].kind);
  const [subjectId, setSubjectId] = useState('');
  const [text, setText] = useState('');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);

  const task = TASKS.find((t) => t.kind === kind) ?? TASKS[0];

  async function run() {
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const body: Record<string, unknown> = { kind };
      if (task.subject !== 'none') body.subjectId = Number(subjectId);
      if (task.field === 'text') body.text = text;
      if (task.field === 'question') body.question = question;
      setResult(await adminApi<Result>('/admin/ai/tasks', { method: 'POST', body }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const waiting = result?.status === 'pending_approval';

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <h1 className="text-3xl font-semibold text-primary">AI tasks</h1>
      <p className="text-secondary">
        Personal details are removed before anything is sent to the model. Every task waits for a second admin to approve it before it runs.
      </p>

      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}

      <Card className="space-y-3 p-4">
        <label className="block text-xs text-secondary">Task
          <select aria-label="Task" value={kind} onChange={(e) => setKind(e.target.value)} className="mt-1 block h-9 w-full rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary">
            {TASKS.map((t) => <option key={t.kind} value={t.kind}>{t.label}</option>)}
          </select>
        </label>
        {task.subject !== 'none' && (
          <label className="block text-xs text-secondary">{task.subject === 'lead' ? 'Lead' : task.subject === 'project' ? 'Project' : 'Ticket'} ID
            <input inputMode="numeric" aria-label="Subject ID" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="mt-1 block h-9 w-40 rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
          </label>
        )}
        {task.field === 'text' && (
          <label className="block text-xs text-secondary">Text
            <textarea aria-label="Text" value={text} onChange={(e) => setText(e.target.value)} rows={6} className="mt-1 block w-full rounded-lg border border-subtle bg-bg-elevated px-2 py-1 text-sm text-primary" />
          </label>
        )}
        {task.field === 'question' && (
          <label className="block text-xs text-secondary">Question
            <input aria-label="Question" value={question} onChange={(e) => setQuestion(e.target.value)} className="mt-1 block h-9 w-full rounded-lg border border-subtle bg-bg-elevated px-2 text-sm text-primary" />
          </label>
        )}
        <Button onClick={run} disabled={busy || (task.subject !== 'none' && subjectId === '') || (task.field === 'text' && text.trim() === '') || (task.field === 'question' && question.trim() === '')}>
          Request task
        </Button>
      </Card>

      {result && (
        <Card className="space-y-2 p-4">
          <p className="text-sm text-primary">Request {result.id}: {result.status.replace('_', ' ')}</p>
          {waiting && <p className="text-sm text-secondary">Waiting for a second admin to approve it, in AI requests.</p>}
          {result.output && <pre className="whitespace-pre-wrap text-sm text-primary">{result.output}</pre>}
        </Card>
      )}
    </main>
  );
}
