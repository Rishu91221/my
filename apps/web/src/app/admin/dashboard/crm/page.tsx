'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

type Stage = 'new' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';
type LeadStatus = 'new' | 'contacted' | 'qualified' | 'disqualified' | 'converted';

type StageSummary = { stage: Stage; count: number; valueMinor: number; probability: number };
type Pipeline = { stages: StageSummary[]; forecastMinor: number };

type Opportunity = {
  id: number;
  title: string;
  stage: Stage;
  valueMinor: number;
  owner: string | null;
  source: string | null;
  lostReason: string | null;
};

type Lead = {
  id: number;
  name: string;
  status: LeadStatus;
  owner: string | null;
  score: number;
  source: string | null;
  createdAt: string;
};

type DueTask = { id: number; body: string | null; dueAt: string | null; opportunityId: number | null };

const STAGES: Stage[] = ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
const LEAD_STATUSES: LeadStatus[] = ['new', 'contacted', 'qualified', 'disqualified', 'converted'];

const STAGE_LABEL: Record<Stage, string> = {
  new: 'New',
  qualified: 'Qualified',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
};

// Money is stored as integer paise. Format only for display.
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const formatPaise = (paise: number) => inr.format(paise / 100);

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    cache: 'no-store',
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (res.status === 401) {
    window.location.href = '/admin';
    throw new Error('Session expired');
  }
  const data = (await res.json().catch(() => ({}))) as { message?: string | string[] } & T;
  if (!res.ok) {
    const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
    throw new Error(msg || 'Something went wrong. Please try again.');
  }
  return data as T;
}

export default function CrmPage() {
  const [pipeline, setPipeline] = useState<Pipeline | null>(null);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [dueTasks, setDueTasks] = useState<DueTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyKey, setBusyKey] = useState('');

  const [leadFilter, setLeadFilter] = useState<LeadStatus | ''>('');
  const [assigningId, setAssigningId] = useState<number | null>(null);
  const [ownerDraft, setOwnerDraft] = useState('');

  const [losingId, setLosingId] = useState<number | null>(null);
  const [lostReason, setLostReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const [p, o, l, t] = await Promise.all([
        api<Pipeline>('/admin/crm/pipeline'),
        api<Opportunity[]>('/admin/crm/opportunities'),
        api<Lead[]>(`/admin/crm/leads${leadFilter ? `?status=${leadFilter}` : ''}`),
        api<DueTask[]>('/admin/crm/tasks/due'),
      ]);
      setPipeline(p);
      setOpportunities(o);
      setLeads(l);
      setDueTasks(t);
    } catch (err) {
      if (err instanceof Error && err.message !== 'Session expired') {
        setPageError('Could not load the CRM. Check your connection and refresh.');
      }
    }
    setLoading(false);
  }, [leadFilter]);

  useEffect(() => {
    load();
  }, [load]);

  // Runs a write, shows its error inline, then refreshes the screen from the server.
  async function run(key: string, fn: () => Promise<unknown>) {
    setBusyKey(key);
    setActionError('');
    try {
      await fn();
      await load();
    } catch (err) {
      if (err instanceof Error && err.message !== 'Session expired') setActionError(err.message);
    }
    setBusyKey('');
  }

  const opportunitiesByStage = useMemo(() => {
    const map: Record<Stage, Opportunity[]> = { new: [], qualified: [], proposal: [], negotiation: [], won: [], lost: [] };
    for (const opp of opportunities) map[opp.stage].push(opp);
    return map;
  }, [opportunities]);

  function moveStage(opp: Opportunity, stage: Stage) {
    if (stage === opp.stage) return;
    if (stage === 'lost') {
      setLosingId(opp.id);
      setLostReason('');
      return;
    }
    run(`deal-${opp.id}`, () => api(`/admin/crm/opportunities/${opp.id}/stage`, { method: 'POST', body: JSON.stringify({ stage }) }));
  }

  function confirmLost(opp: Opportunity) {
    const reason = lostReason.trim();
    if (reason.length < 3) {
      setActionError('Add a short reason for losing this deal (at least 3 characters).');
      return;
    }
    run(`deal-${opp.id}`, async () => {
      await api(`/admin/crm/opportunities/${opp.id}/stage`, {
        method: 'POST',
        body: JSON.stringify({ stage: 'lost', lostReason: reason }),
      });
      setLosingId(null);
    });
  }

  function saveOwner(lead: Lead) {
    const owner = ownerDraft.trim();
    if (!owner) return;
    run(`lead-${lead.id}`, async () => {
      await api(`/admin/crm/leads/${lead.id}/assign`, { method: 'POST', body: JSON.stringify({ owner }) });
      setAssigningId(null);
      setOwnerDraft('');
    });
  }

  function changeLeadStatus(lead: Lead, status: LeadStatus) {
    if (status === lead.status) return;
    run(`lead-${lead.id}`, () => api(`/admin/crm/leads/${lead.id}/status`, { method: 'POST', body: JSON.stringify({ status }) }));
  }

  function convertLead(lead: Lead) {
    run(`lead-${lead.id}`, () => api(`/admin/crm/leads/${lead.id}/convert`, { method: 'POST' }));
  }

  function completeTask(task: DueTask) {
    run(`task-${task.id}`, () => api(`/admin/crm/tasks/${task.id}/complete`, { method: 'POST' }));
  }

  if (loading && !pipeline) {
    return (
      <main className="min-h-screen flex items-center justify-center text-secondary">
        <Loader2 className="animate-spin" aria-label="Loading CRM" />
      </main>
    );
  }

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-8 flex max-w-7xl flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft size={16} /> Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-primary">CRM</h1>
        </div>
        <div className="flex items-center gap-3">
          <Badge>Open forecast {formatPaise(pipeline?.forecastMinor ?? 0)}</Badge>
          <Button variant="secondary" size="sm" onClick={load} disabled={loading} aria-label="Refresh">
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Refresh
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-10">
        {pageError && (
          <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">
            {pageError}
          </p>
        )}
        {actionError && (
          <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">
            {actionError}
          </p>
        )}

        {/* Due tasks */}
        <section aria-labelledby="due-heading">
          <h2 id="due-heading" className="mb-4 text-lg font-semibold text-primary">
            Follow-ups due ({dueTasks.length})
          </h2>
          {dueTasks.length === 0 ? (
            <p className="text-sm text-secondary">Nothing due. Nice work.</p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {dueTasks.map((task) => (
                <li key={task.id}>
                  <Card className="flex items-center justify-between gap-4 p-4">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-primary">{task.body || 'Follow-up'}</p>
                      <p className="text-xs text-secondary">
                        Due {task.dueAt ? new Date(task.dueAt).toLocaleString('en-IN') : 'now'}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => completeTask(task)}
                      disabled={busyKey === `task-${task.id}`}
                    >
                      Mark done
                    </Button>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Pipeline board */}
        <section aria-labelledby="pipeline-heading">
          <h2 id="pipeline-heading" className="mb-4 text-lg font-semibold text-primary">Pipeline</h2>
          <div className="grid gap-4 overflow-x-auto pb-2 md:grid-cols-3 xl:grid-cols-6">
            {STAGES.map((stage) => {
              const summary = pipeline?.stages.find((s) => s.stage === stage);
              return (
                <div key={stage} className="flex min-w-[220px] flex-col gap-3">
                  <div className="px-1">
                    <p className="font-semibold text-primary">{STAGE_LABEL[stage]}</p>
                    <p className="text-xs text-secondary">
                      {summary?.count ?? 0} deals · {formatPaise(summary?.valueMinor ?? 0)}
                    </p>
                  </div>
                  {opportunitiesByStage[stage].length === 0 && (
                    <p className="rounded-2xl border border-dashed border-subtle p-4 text-center text-xs text-muted">
                      No deals here
                    </p>
                  )}
                  {opportunitiesByStage[stage].map((opp) => (
                    <Card key={opp.id} className="space-y-3 p-4">
                      <div>
                        <p className="font-medium text-primary">{opp.title}</p>
                        <p className="text-xs text-secondary">
                          {formatPaise(opp.valueMinor)}
                          {opp.owner ? ` · ${opp.owner}` : ''}
                        </p>
                        {opp.lostReason && <p className="mt-1 text-xs text-secondary">Lost: {opp.lostReason}</p>}
                      </div>

                      {losingId === opp.id ? (
                        <div className="space-y-2">
                          <Input
                            value={lostReason}
                            onChange={(e) => setLostReason(e.target.value)}
                            placeholder="Why was this lost?"
                            aria-label="Reason for losing this deal"
                            maxLength={300}
                          />
                          <div className="flex gap-2">
                            <Button size="sm" variant="danger" onClick={() => confirmLost(opp)} disabled={busyKey === `deal-${opp.id}`}>
                              Mark lost
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => setLosingId(null)}>
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <label className="block text-xs text-secondary">
                          Move to
                          <select
                            className="mt-1 h-9 w-full rounded-lg border border-subtle bg-base/70 px-2 text-sm text-primary"
                            value={opp.stage}
                            disabled={busyKey === `deal-${opp.id}`}
                            onChange={(e) => moveStage(opp, e.target.value as Stage)}
                          >
                            {STAGES.map((s) => (
                              <option key={s} value={s}>
                                {STAGE_LABEL[s]}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </Card>
                  ))}
                </div>
              );
            })}
          </div>
        </section>

        {/* Lead inbox */}
        <section aria-labelledby="leads-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="leads-heading" className="text-lg font-semibold text-primary">Lead inbox</h2>
            <label className="text-sm text-secondary">
              Status{' '}
              <select
                className="ml-2 h-9 rounded-lg border border-subtle bg-base/70 px-2 text-primary"
                value={leadFilter}
                onChange={(e) => setLeadFilter(e.target.value as LeadStatus | '')}
              >
                <option value="">All</option>
                {LEAD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {leads.length === 0 ? (
            <p className="text-sm text-secondary">No leads match this filter.</p>
          ) : (
            <div className="overflow-x-auto rounded-3xl border border-subtle">
              <table className="w-full text-left text-sm">
                <thead className="bg-surface/60 text-xs uppercase tracking-wide text-secondary">
                  <tr>
                    <th className="p-4">Name</th>
                    <th className="p-4">Score</th>
                    <th className="p-4">Source</th>
                    <th className="p-4">Owner</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((lead) => {
                    const rowBusy = busyKey === `lead-${lead.id}`;
                    return (
                      <tr key={lead.id} className="border-t border-subtle align-top">
                        <td className="p-4 font-medium text-primary">{lead.name}</td>
                        <td className="p-4 text-secondary">{lead.score}</td>
                        <td className="p-4 text-secondary">{lead.source ?? '—'}</td>
                        <td className="p-4 text-secondary">
                          {assigningId === lead.id ? (
                            <div className="flex gap-2">
                              <Input
                                className="h-9 w-36"
                                value={ownerDraft}
                                onChange={(e) => setOwnerDraft(e.target.value)}
                                placeholder="Owner"
                                aria-label="Owner name"
                                maxLength={80}
                              />
                              <Button size="sm" onClick={() => saveOwner(lead)} disabled={rowBusy}>
                                Save
                              </Button>
                            </div>
                          ) : (
                            <button
                              className="underline-offset-4 hover:underline"
                              onClick={() => {
                                setAssigningId(lead.id);
                                setOwnerDraft(lead.owner ?? '');
                              }}
                            >
                              {lead.owner ?? 'Assign'}
                            </button>
                          )}
                        </td>
                        <td className="p-4">
                          <select
                            className="h-9 rounded-lg border border-subtle bg-base/70 px-2 text-primary"
                            value={lead.status}
                            disabled={rowBusy || lead.status === 'converted'}
                            onChange={(e) => changeLeadStatus(lead, e.target.value as LeadStatus)}
                            aria-label={`Status for ${lead.name}`}
                          >
                            {LEAD_STATUSES.map((s) => (
                              <option key={s} value={s} disabled={s === 'converted'}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-4">
                          {lead.status === 'converted' ? (
                            <Badge>Converted</Badge>
                          ) : (
                            <Button size="sm" variant="outline" onClick={() => convertLead(lead)} disabled={rowBusy}>
                              Convert to deal
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
