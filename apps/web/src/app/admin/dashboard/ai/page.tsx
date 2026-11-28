'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';

type Status = 'pending_approval' | 'approved' | 'rejected' | 'completed' | 'failed';
type AiRequest = {
  id: number;
  kind: string;
  risk: 'low' | 'sensitive';
  status: Status;
  requestedBy: string;
  approvedBy: string | null;
  input: { prompt?: string } | null;
  output: string | null;
  model: string | null;
  costMicros: number;
  createdAt: string;
  decidedAt: string | null;
};

/** Kinds the server knows about. Anything else is treated as sensitive, so it waits for a second person. */
const KNOWN_KINDS: { kind: string; risk: 'low' | 'sensitive' }[] = [
  { kind: 'draft_proposal', risk: 'low' },
  { kind: 'summarise_meeting', risk: 'low' },
  { kind: 'categorise_ticket', risk: 'low' },
  { kind: 'generate_report', risk: 'low' },
  { kind: 'send_email', risk: 'sensitive' },
  { kind: 'change_price', risk: 'sensitive' },
  { kind: 'issue_refund', risk: 'sensitive' },
  { kind: 'delete_record', risk: 'sensitive' },
  { kind: 'publish_content', risk: 'sensitive' },
];

const STATUS_LABEL: Record<Status, string> = {
  pending_approval: 'Waiting for approval',
  approved: 'Approved',
  rejected: 'Rejected',
  completed: 'Completed',
  failed: 'Failed',
};

const usd = (micros: number) => `$${(micros / 1_000_000).toFixed(4)}`;

export default function AiRequestsPage() {
  const [rows, setRows] = useState<AiRequest[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [kind, setKind] = useState('draft_proposal');
  const [prompt, setPrompt] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [totp, setTotp] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rowError, setRowError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setRows(await adminApi<AiRequest[]>('/admin/ai/requests'));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const knownRisk = KNOWN_KINDS.find((k) => k.kind === kind.trim())?.risk;
  const willWait = knownRisk !== 'low';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const k = kind.trim();
    if (!/^[a-z_]{2,60}$/.test(k)) return setFormError('Use lowercase letters and underscores for the kind, for example draft_proposal.');
    if (prompt.trim().length === 0) return setFormError('Write the instruction for the assistant.');
    setSubmitting(true);
    try {
      await adminApi('/admin/ai/requests', { method: 'POST', body: { kind: k, prompt: prompt.trim() } });
      setPrompt('');
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const decide = async (id: number, approve: boolean) => {
    setRowError('');
    if (!/^\d{6}$/.test(totp.trim())) return setRowError('Enter the 6-digit code from your authenticator app to decide.');
    setBusyId(id);
    try {
      await adminApi(`/admin/ai/requests/${id}/decision`, { method: 'POST', body: { approve, totpCode: totp.trim() } });
      setTotp('');
      await load();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const pending = (rows ?? []).filter((r) => r.status === 'pending_approval');
  const history = (rows ?? []).filter((r) => r.status !== 'pending_approval');

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft size={16} aria-hidden /> Dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-primary">AI requests</h1>
          <p className="text-secondary">
            Low-risk requests run at once. Sensitive requests wait for a second admin, who cannot be the person who asked, and a 2FA code.
          </p>
        </div>
        <Button variant="secondary" onClick={load}>
          <RefreshCw size={16} aria-hidden /> Refresh
        </Button>
      </div>

      <Card className="mb-10 space-y-4 p-6">
        <h2 className="text-xl font-semibold text-primary">New request</h2>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1">
            <label htmlFor="ai-kind" className="text-sm font-medium text-primary">Kind of task</label>
            <Input id="ai-kind" list="ai-kinds" value={kind} onChange={(e) => setKind(e.target.value)} />
            <datalist id="ai-kinds">
              {KNOWN_KINDS.map((k) => <option key={k.kind} value={k.kind} />)}
            </datalist>
            <p className="text-xs text-secondary">
              {knownRisk === undefined && kind.trim() ? 'Unknown kinds are treated as sensitive and wait for approval.' : willWait ? 'This kind is sensitive and will wait for a second admin.' : 'This kind is low risk and runs straight away.'}
            </p>
          </div>
          <div className="space-y-1">
            <label htmlFor="ai-prompt" className="text-sm font-medium text-primary">Instruction</label>
            <Textarea id="ai-prompt" value={prompt} maxLength={8000} onChange={(e) => setPrompt(e.target.value)} />
            <p className="text-xs text-secondary">Email addresses, card numbers and phone numbers are removed before the text is stored or sent.</p>
          </div>
          {formError && <p role="alert" className="text-sm text-brand-danger">{formError}</p>}
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Submitting…' : 'Submit request'}
          </Button>
        </form>
      </Card>

      {loadError && <p role="alert" className="mb-4 text-brand-danger">{loadError}</p>}
      {rowError && <p role="alert" className="mb-4 text-brand-danger">{rowError}</p>}

      {rows === null && !loadError && (
        <p className="flex items-center gap-2 text-secondary"><Loader2 className="animate-spin" size={16} aria-hidden /> Loading requests…</p>
      )}

      {pending.length > 0 && (
        <section aria-labelledby="pending-heading" className="mb-10 space-y-4">
          <h2 id="pending-heading" className="text-xl font-semibold text-primary">Waiting for a decision</h2>
          <div className="space-y-2">
            <label htmlFor="ai-totp" className="text-sm font-medium text-primary">Your 2FA code (needed to approve or reject)</label>
            <Input id="ai-totp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="max-w-[12rem]" value={totp} onChange={(e) => setTotp(e.target.value)} />
          </div>
          {pending.map((r) => (
            <Card key={r.id} className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-primary">#{r.id} · {r.kind}</p>
                <Badge>{STATUS_LABEL[r.status]}</Badge>
              </div>
              <p className="text-sm text-secondary">Asked by {r.requestedBy} on {formatDate(r.createdAt)}</p>
              <p className="whitespace-pre-wrap rounded-xl bg-surface p-3 text-sm text-primary">{r.input?.prompt ?? '—'}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busyId !== null} onClick={() => decide(r.id, true)}>
                  {busyId === r.id ? 'Saving…' : 'Approve'}
                </Button>
                <Button size="sm" variant="secondary" disabled={busyId !== null} onClick={() => decide(r.id, false)}>
                  Reject
                </Button>
              </div>
            </Card>
          ))}
        </section>
      )}

      {rows !== null && history.length === 0 && pending.length === 0 && (
        <p className="text-secondary">No AI requests yet.</p>
      )}

      {history.length > 0 && (
        <section aria-labelledby="history-heading" className="space-y-4">
          <h2 id="history-heading" className="text-xl font-semibold text-primary">Recent requests</h2>
          {history.map((r) => (
            <Card key={r.id} className="space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-primary">#{r.id} · {r.kind} <span className="text-sm font-normal text-secondary">({r.risk})</span></p>
                <Badge>{STATUS_LABEL[r.status]}</Badge>
              </div>
              <p className="text-sm text-secondary">
                Asked by {r.requestedBy}
                {r.approvedBy && ` · decided by ${r.approvedBy}`}
                {r.decidedAt && ` on ${formatDate(r.decidedAt)}`}
              </p>
              {r.input?.prompt && <p className="whitespace-pre-wrap rounded-xl bg-surface p-3 text-sm text-primary">{r.input.prompt}</p>}
              {r.output && (
                <div className="space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wide text-secondary">{r.status === 'failed' ? 'Reason' : 'Output'}</p>
                  <p className="whitespace-pre-wrap text-sm text-primary">{r.output}</p>
                </div>
              )}
              {(r.model || r.costMicros > 0) && (
                <p className="text-xs text-secondary">{r.model ?? 'Model not recorded'} · cost {usd(r.costMicros)}</p>
              )}
            </Card>
          ))}
        </section>
      )}
    </main>
  );
}
