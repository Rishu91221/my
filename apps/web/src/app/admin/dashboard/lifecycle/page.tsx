'use client';

import { useCallback, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';

/** Must match STAGES in apps/api/src/lifecycle/lifecycle.rules.ts. */
const STAGES = ['discover', 'explore', 'consult', 'qualify', 'propose', 'contract', 'onboard', 'execute', 'approve', 'deliver', 'support', 'grow'] as const;
type Stage = (typeof STAGES)[number];

const SUBJECTS = [
  { value: 'lead', label: 'Lead' },
  { value: 'contact', label: 'Contact' },
  { value: 'client', label: 'Client' },
] as const;
type SubjectType = (typeof SUBJECTS)[number]['value'];

const STAGE_LABEL: Record<Stage, string> = {
  discover: 'Discover',
  explore: 'Explore',
  consult: 'Consult',
  qualify: 'Qualify',
  propose: 'Propose',
  contract: 'Contract',
  onboard: 'Onboard',
  execute: 'Execute',
  approve: 'Approve',
  deliver: 'Deliver',
  support: 'Support',
  grow: 'Grow',
};

type HistoryEntry = { from: Stage; to: Stage; reason: string | null; actor: string; at: string };

type LifecycleRecord = {
  id: number;
  subjectType: SubjectType;
  subjectId: number;
  stage: Stage;
  history: HistoryEntry[];
  updatedAt: string;
};

const NO_RECORD = 'No lifecycle record for this subject';

export default function LifecyclePage() {
  const [subjectType, setSubjectType] = useState<SubjectType>('lead');
  const [subjectIdText, setSubjectIdText] = useState('');
  const [record, setRecord] = useState<LifecycleRecord | null>(null);
  const [missing, setMissing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [backTo, setBackTo] = useState<Stage | ''>('');
  const [reason, setReason] = useState('');
  const [totp, setTotp] = useState('');

  const subjectId = () => {
    const n = Number(subjectIdText);
    return Number.isInteger(n) && n > 0 ? n : null;
  };

  const load = useCallback(async (type: SubjectType, id: number) => {
    setError('');
    setBackTo('');
    setReason('');
    try {
      const row = await adminApi<LifecycleRecord>(`/admin/lifecycle/${type}/${id}`);
      setRecord(row);
      setMissing(false);
    } catch (err) {
      const message = errorMessage(err);
      setRecord(null);
      if (message === NO_RECORD) setMissing(true);
      else setError(message);
    } finally {
      setLoaded(true);
    }
  }, []);

  const open = async (e: FormEvent) => {
    e.preventDefault();
    const id = subjectId();
    if (id === null) return setError('Enter the numeric ID of the lead, contact or client.');
    await load(subjectType, id);
  };

  const start = async () => {
    const id = subjectId();
    if (id === null) return;
    setBusy(true);
    setError('');
    try {
      const row = await adminApi<LifecycleRecord>(`/admin/lifecycle/${subjectType}/${id}/start`, { method: 'POST' });
      setRecord(row);
      setMissing(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const advance = async (to: Stage, isBackward: boolean) => {
    if (!record) return;
    setError('');
    if (!/^\d{6}$/.test(totp.trim())) return setError('Enter your 6-digit 2FA code to move a customer through the lifecycle.');
    if (isBackward && reason.trim().length < 5) return setError('Moving backward needs a reason of at least 5 characters.');
    setBusy(true);
    try {
      const row = await adminApi<LifecycleRecord>(`/admin/lifecycle/${record.subjectType}/${record.subjectId}/advance`, {
        method: 'POST',
        body: { to, reason: reason.trim() || undefined, totpCode: totp.trim() },
      });
      setRecord(row);
      setBackTo('');
      setReason('');
      setTotp('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const currentIndex = record ? STAGES.indexOf(record.stage) : -1;
  const nextStage = currentIndex >= 0 && currentIndex < STAGES.length - 1 ? STAGES[currentIndex + 1] : null;
  const earlier = currentIndex > 0 ? STAGES.slice(0, currentIndex) : [];

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="mb-8">
        <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
          <ArrowLeft className="h-4 w-4" /> Dashboard
        </Link>
        <h1 className="mt-2 text-3xl font-bold text-primary">Customer journey</h1>
        <p className="text-secondary">
          Follow one lead, contact or client through the twelve stages from discovery to growth. Each move is recorded with who made it and why.
        </p>
      </div>

      <Card className="p-6 mb-8">
        <form onSubmit={open} className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm text-secondary">
            Type
            <select
              aria-label="Subject type"
              className="h-10 rounded-lg border border-subtle bg-surface px-3 text-primary"
              value={subjectType}
              onChange={(e) => setSubjectType(e.target.value as SubjectType)}
            >
              {SUBJECTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm text-secondary">
            ID
            <Input aria-label="Subject ID" inputMode="numeric" placeholder="ID from the CRM" className="w-44" value={subjectIdText} onChange={(e) => setSubjectIdText(e.target.value.replace(/\D/g, ''))} />
          </label>
          <Button type="submit" variant="secondary">Open journey</Button>
        </form>
      </Card>

      {error && <p role="alert" className="mb-6 text-sm text-brand-danger">{error}</p>}

      {loaded && missing && subjectId() !== null && (
        <Card className="p-6">
          <p className="text-secondary mb-4">This {subjectType} has no journey yet. Start one at the discover stage.</p>
          <Button onClick={start} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Start journey
          </Button>
        </Card>
      )}

      {record && (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Card className="p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-lg font-semibold text-primary">
                {SUBJECTS.find((s) => s.value === record.subjectType)?.label} #{record.subjectId}
              </h2>
              <Badge>{STAGE_LABEL[record.stage]}</Badge>
            </div>

            <ol className="grid gap-2 mb-6" aria-label="Stages">
              {STAGES.map((s, i) => {
                const reached = i <= currentIndex;
                return (
                  <li key={s} className="flex items-center gap-3 text-sm">
                    <span
                      className={`inline-block h-2.5 w-2.5 rounded-full ${reached ? 'bg-brand' : 'bg-subtle'}`}
                      aria-hidden="true"
                    />
                    <span className={i === currentIndex ? 'font-semibold text-primary' : reached ? 'text-primary' : 'text-secondary'}>
                      {STAGE_LABEL[s]}
                      {i === currentIndex ? ' (current)' : ''}
                    </span>
                  </li>
                );
              })}
            </ol>

            <div className="grid gap-4">
              {nextStage && (
                <div className="grid gap-2">
                  <p className="text-sm text-secondary">Next stage: {STAGE_LABEL[nextStage]}</p>
                  <Input aria-label="2FA code" placeholder="2FA code" inputMode="numeric" maxLength={20} value={totp} onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))} />
                  <Button disabled={busy} onClick={() => advance(nextStage, false)}>
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />} Move to {STAGE_LABEL[nextStage]}
                  </Button>
                </div>
              )}
              {!nextStage && <p className="text-sm text-secondary">This customer is at the last stage.</p>}

              {earlier.length > 0 && (
                <div className="grid gap-2 border-t border-subtle pt-4">
                  <p className="text-sm text-secondary">Move back (a reason is required and kept in the history)</p>
                  <select
                    aria-label="Move back to"
                    className="h-10 rounded-lg border border-subtle bg-surface px-3 text-primary"
                    value={backTo}
                    onChange={(e) => setBackTo(e.target.value as Stage | '')}
                  >
                    <option value="">Choose a stage</option>
                    {earlier.map((s) => (
                      <option key={s} value={s}>
                        {STAGE_LABEL[s]}
                      </option>
                    ))}
                  </select>
                  <Input aria-label="Reason for moving back" placeholder="Why this move is needed" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
                  <Button variant="outline" disabled={busy || backTo === ''} onClick={() => backTo && advance(backTo, true)}>
                    Move back
                  </Button>
                </div>
              )}
            </div>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-primary mb-4">History</h2>
            {record.history.length === 0 && <p className="text-secondary">No moves yet.</p>}
            <ol className="grid gap-3">
              {[...record.history].reverse().map((h, i) => (
                <li key={`${h.at}-${i}`} className="text-sm border-b border-subtle pb-3 last:border-0">
                  <p className="text-primary">
                    {STAGE_LABEL[h.from]} → {STAGE_LABEL[h.to]}
                  </p>
                  <p className="text-secondary">
                    {formatDate(h.at)} by {h.actor}
                  </p>
                  {h.reason && <p className="text-secondary">Reason: {h.reason}</p>}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}
    </main>
  );
}
