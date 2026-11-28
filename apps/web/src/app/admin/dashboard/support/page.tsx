'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { adminApi, downloadCsv, errorMessage, formatDate } from '@/lib/admin-api';

type Status = 'open' | 'pending' | 'resolved' | 'closed';
type Priority = 'low' | 'normal' | 'high' | 'urgent';
type Sla = 'breached' | 'at_risk' | 'on_track' | 'done';

type Ticket = {
  id: number;
  number: string;
  subject: string;
  category: string;
  priority: Priority;
  status: Status;
  assignee: string | null;
  resolutionDueAt: string;
  firstResponseDueAt: string;
  firstResponseAt: string | null;
  resolvedAt: string | null;
  escalatedAt: string | null;
  surveyToken: string | null;
  csatScore: number | null;
  createdAt: string;
};

type Note = { id: number; author: string; kind: 'internal' | 'reply' | 'system'; body: string; createdAt: string };
type TicketDetail = Ticket & { notes: Note[]; contact: { id: number; name: string } | null };

type Summary = { total: number; byStatus: Record<string, number>; sla: { breached: number; at_risk: number; on_track: number } };
type Article = { id: number; slug: string; title: string; category: string; published: boolean; body?: string; updatedAt: string };

const CATEGORIES = ['general', 'billing', 'bug', 'feature', 'access', 'project'];
const PRIORITIES: Priority[] = ['low', 'normal', 'high', 'urgent'];
const STATUSES: Status[] = ['open', 'pending', 'resolved', 'closed'];

const SLA_STYLE: Record<Sla, string> = {
  breached: 'border-brand-danger/50 text-brand-danger',
  at_risk: 'border-amber-500/50 text-amber-600',
  on_track: 'border-emerald-500/40 text-emerald-600',
  done: '',
};
const SLA_LABEL: Record<Sla, string> = { breached: 'Breached', at_risk: 'At risk', on_track: 'On track', done: 'Done' };

function slaOf(t: Ticket, now: number): Sla {
  if (t.status === 'resolved' || t.status === 'closed') return 'done';
  if (t.escalatedAt || new Date(t.resolutionDueAt).getTime() < now) return 'breached';
  const created = new Date(t.createdAt).getTime();
  const due = new Date(t.resolutionDueAt).getTime();
  return (due - now) / Math.max(1, due - created) < 0.25 ? 'at_risk' : 'on_track';
}

export default function SupportPage() {
  const [tab, setTab] = useState<'queue' | 'kb'>('queue');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [filterStatus, setFilterStatus] = useState<Status | ''>('');
  const [filterPriority, setFilterPriority] = useState<Priority | ''>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const [replyBody, setReplyBody] = useState('');
  const [noteKind, setNoteKind] = useState<'internal' | 'reply'>('internal');
  const [assigneeDraft, setAssigneeDraft] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [newTicket, setNewTicket] = useState({ subject: '', body: '', category: 'general', priority: 'normal' as Priority, contactId: '', assignee: '' });

  const [articles, setArticles] = useState<Article[]>([]);
  const [editingArticle, setEditingArticle] = useState<Partial<Article> & { id?: number; bodyDraft?: string } | null>(null);

  const loadQueue = useCallback(async () => {
    const params = new URLSearchParams();
    if (filterStatus) params.set('status', filterStatus);
    if (filterPriority) params.set('priority', filterPriority);
    if (search.trim()) params.set('q', search.trim());
    try {
      const [s, t] = await Promise.all([
        adminApi<Summary>('/admin/support/summary'),
        adminApi<Ticket[]>(`/admin/support/tickets?${params.toString()}`),
      ]);
      setSummary(s);
      setTickets(t);
      setNow(Date.now());
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
    setLoading(false);
  }, [filterStatus, filterPriority, search]);

  const loadDetail = useCallback(async (id: number) => {
    try {
      const d = await adminApi<TicketDetail>(`/admin/support/tickets/${id}`);
      setDetail(d);
      setAssigneeDraft(d.assignee ?? '');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  const loadArticles = useCallback(async () => {
    try {
      setArticles(await adminApi<Article[]>('/admin/support/kb'));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    if (tab === 'queue') loadQueue();
    else loadArticles();
  }, [tab, loadQueue, loadArticles]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  // Runs one write, reports success or the server's refusal, then refreshes the open views.
  async function act(fn: () => Promise<unknown>, success?: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      if (success) setNotice(success);
      await Promise.all([loadQueue(), selectedId ? loadDetail(selectedId) : Promise.resolve()]);
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  function sendNote() {
    if (!selectedId || replyBody.trim().length === 0) return;
    act(async () => {
      await adminApi(`/admin/support/tickets/${selectedId}/notes`, { method: 'POST', body: { kind: noteKind, body: replyBody } });
      setReplyBody('');
    }, noteKind === 'reply' ? 'Reply saved' : 'Internal note saved');
  }

  function createTicket() {
    const contactId = newTicket.contactId.trim() ? Number(newTicket.contactId) : undefined;
    act(async () => {
      const created = await adminApi<Ticket>('/admin/support/tickets', {
        method: 'POST',
        body: {
          subject: newTicket.subject,
          body: newTicket.body,
          category: newTicket.category,
          priority: newTicket.priority,
          contactId,
          assignee: newTicket.assignee.trim() || undefined,
        },
      });
      setNewTicket({ subject: '', body: '', category: 'general', priority: 'normal', contactId: '', assignee: '' });
      setShowNew(false);
      setSelectedId(created.id);
    }, 'Ticket created');
  }

  async function runEscalation() {
    setBusy(true);
    setError('');
    try {
      const result = await adminApi<{ checked: number; escalated: number }>('/admin/support/escalate', { method: 'POST' });
      setNotice(`Checked ${result.checked} open tickets. Escalated ${result.escalated}.`);
      await loadQueue();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  function saveArticle() {
    if (!editingArticle) return;
    const payload = {
      slug: editingArticle.slug ?? '',
      title: editingArticle.title ?? '',
      category: editingArticle.category ?? 'general',
      body: editingArticle.bodyDraft ?? editingArticle.body ?? '',
      published: Boolean(editingArticle.published),
    };
    act(async () => {
      if (editingArticle.id) await adminApi(`/admin/support/kb/${editingArticle.id}`, { method: 'PUT', body: payload });
      else await adminApi('/admin/support/kb', { method: 'POST', body: payload });
      setEditingArticle(null);
      await loadArticles();
    }, 'Article saved');
  }

  function openArticle(a: Article) {
    setEditingArticle({ ...a, bodyDraft: a.body ?? '' });
  }

  async function exportTickets() {
    try {
      const r = await adminApi<{ filename: string; csv: string }>('/admin/analytics/report?name=tickets');
      downloadCsv(r.filename, r.csv);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const surveyUrl = (token: string) => `${window.location.origin}/survey/${token}`;

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-6 flex max-w-7xl flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft size={16} /> Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-primary">Support centre</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setTab('queue')} aria-pressed={tab === 'queue'}>Queue</Button>
          <Button variant="secondary" size="sm" onClick={() => setTab('kb')} aria-pressed={tab === 'kb'}>Knowledge base</Button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6">
        {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-primary">{notice}</p>}

        {tab === 'queue' && (
          <>
            {summary && (
              <div className="flex flex-wrap gap-3">
                <Badge>Open {summary.byStatus.open}</Badge>
                <Badge>Pending {summary.byStatus.pending}</Badge>
                <Badge>Resolved {summary.byStatus.resolved}</Badge>
                <Badge className="border-brand-danger/50 text-brand-danger">Breached {summary.sla.breached}</Badge>
                <Badge className="border-amber-500/50 text-amber-600">At risk {summary.sla.at_risk}</Badge>
                <div className="ml-auto flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={runEscalation} disabled={busy}>Run SLA check</Button>
                  <Button variant="secondary" size="sm" onClick={exportTickets}>Export CSV</Button>
                  <Button size="sm" onClick={() => setShowNew((v) => !v)}>{showNew ? 'Close' : 'New ticket'}</Button>
                </div>
              </div>
            )}

            {showNew && (
              <Card className="grid gap-3 md:grid-cols-2">
                <Input placeholder="Subject" aria-label="Subject" value={newTicket.subject} maxLength={160} onChange={(e) => setNewTicket({ ...newTicket, subject: e.target.value })} />
                <Input placeholder="Contact ID (optional)" aria-label="Contact ID" value={newTicket.contactId} inputMode="numeric" onChange={(e) => setNewTicket({ ...newTicket, contactId: e.target.value.replace(/\D/g, '') })} />
                <Textarea className="md:col-span-2" placeholder="What the customer wrote" aria-label="Customer message" value={newTicket.body} maxLength={5000} onChange={(e) => setNewTicket({ ...newTicket, body: e.target.value })} />
                <select aria-label="Category" className="h-12 rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={newTicket.category} onChange={(e) => setNewTicket({ ...newTicket, category: e.target.value })}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select aria-label="Priority" className="h-12 rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={newTicket.priority} onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value as Priority })}>
                  {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                <Input placeholder="Assignee (optional)" aria-label="Assignee" value={newTicket.assignee} maxLength={80} onChange={(e) => setNewTicket({ ...newTicket, assignee: e.target.value })} />
                <div className="flex justify-end md:col-span-2">
                  <Button onClick={createTicket} disabled={busy || newTicket.subject.length < 3 || newTicket.body.trim().length < 1}>Create ticket</Button>
                </div>
              </Card>
            )}

            <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
              {/* Queue */}
              <section aria-labelledby="queue-heading" className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <h2 id="queue-heading" className="sr-only">Ticket queue</h2>
                  <Input className="h-10 max-w-xs" placeholder="Search subject or number" aria-label="Search tickets" value={search} onChange={(e) => setSearch(e.target.value)} />
                  <select aria-label="Filter by status" className="h-10 rounded-lg border border-subtle bg-base/70 px-2 text-primary" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value as Status | '')}>
                    <option value="">All statuses</option>
                    {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <select aria-label="Filter by priority" className="h-10 rounded-lg border border-subtle bg-base/70 px-2 text-primary" value={filterPriority} onChange={(e) => setFilterPriority(e.target.value as Priority | '')}>
                    <option value="">All priorities</option>
                    {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                  <Button variant="ghost" size="sm" onClick={loadQueue} aria-label="Refresh queue"><RefreshCw size={16} /></Button>
                </div>

                {loading ? (
                  <Loader2 className="animate-spin text-secondary" aria-label="Loading tickets" />
                ) : tickets.length === 0 ? (
                  <p className="text-sm text-secondary">No tickets match these filters.</p>
                ) : (
                  <ul className="space-y-2">
                    {tickets.map((t) => {
                      const sla = slaOf(t, now);
                      return (
                        <li key={t.id}>
                          <button
                            onClick={() => setSelectedId(t.id)}
                            aria-current={selectedId === t.id ? 'true' : undefined}
                            className={`w-full rounded-2xl border p-4 text-left transition-colors ${selectedId === t.id ? 'border-brand bg-brand/5' : 'border-subtle hover:border-strong'}`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-xs text-secondary">{t.number}</span>
                              {sla !== 'done' && <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${SLA_STYLE[sla]}`}>{SLA_LABEL[sla]}</span>}
                            </div>
                            <p className="mt-1 font-medium text-primary">{t.subject}</p>
                            <p className="mt-1 text-xs text-secondary">
                              {t.priority} · {t.category} · {t.status}{t.assignee ? ` · ${t.assignee}` : ''} · due {formatDate(t.resolutionDueAt)}
                            </p>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {/* Detail */}
              <section aria-labelledby="detail-heading">
                {!detail ? (
                  <p className="text-sm text-secondary">Select a ticket to see its conversation.</p>
                ) : (
                  <Card className="space-y-5">
                    <div>
                      <p className="text-xs text-secondary">{detail.number} · opened {formatDate(detail.createdAt)}</p>
                      <h2 id="detail-heading" className="text-xl font-semibold text-primary">{detail.subject}</h2>
                      <p className="text-sm text-secondary">{detail.contact ? `Contact: ${detail.contact.name}` : 'No linked contact'}</p>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-3">
                      <label className="text-xs text-secondary">
                        Status
                        <select className="mt-1 h-10 w-full rounded-lg border border-subtle bg-base/70 px-2 text-primary" value={detail.status} disabled={busy}
                          onChange={(e) => act(() => adminApi(`/admin/support/tickets/${detail.id}/status`, { method: 'POST', body: { status: e.target.value } }), 'Status updated')}>
                          {STATUSES.map((s) => <option key={s} value={s} disabled={s === 'closed' && detail.status !== 'resolved'}>{s}</option>)}
                        </select>
                      </label>
                      <label className="text-xs text-secondary">
                        Priority
                        <select className="mt-1 h-10 w-full rounded-lg border border-subtle bg-base/70 px-2 text-primary" value={detail.priority} disabled={busy}
                          onChange={(e) => act(() => adminApi(`/admin/support/tickets/${detail.id}/priority`, { method: 'POST', body: { priority: e.target.value } }), 'Priority updated')}>
                          {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                        </select>
                      </label>
                      <div className="text-xs text-secondary">
                        Resolve by
                        <p className="mt-2 text-sm text-primary">{formatDate(detail.resolutionDueAt)}</p>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <Input className="h-10" aria-label="Assignee" placeholder="Assignee" value={assigneeDraft} maxLength={80} onChange={(e) => setAssigneeDraft(e.target.value)} />
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(() => adminApi(`/admin/support/tickets/${detail.id}/assign`, { method: 'POST', body: { assignee: assigneeDraft.trim() || null } }), 'Assignee saved')}>Assign</Button>
                    </div>

                    {detail.status === 'resolved' && detail.surveyToken && (
                      <p className="rounded-xl border border-subtle p-3 text-xs text-secondary">
                        Send this survey link to the customer. It works once.{' '}
                        <span className="break-all font-mono text-primary">{surveyUrl(detail.surveyToken)}</span>
                        {detail.csatScore !== null && <span className="block pt-1">Answered: {detail.csatScore} of 5</span>}
                      </p>
                    )}

                    <ol className="max-h-[420px] space-y-3 overflow-y-auto pr-1" aria-label="Conversation">
                      {detail.notes.map((n) => (
                        <li key={n.id} className={`rounded-xl p-3 text-sm ${n.kind === 'internal' ? 'bg-amber-500/10' : n.kind === 'system' ? 'bg-surface/60 text-secondary' : 'bg-surface'}`}>
                          <p className="text-xs text-secondary">{n.author} · {n.kind} · {formatDate(n.createdAt)}</p>
                          <p className="mt-1 whitespace-pre-wrap text-primary">{n.body}</p>
                        </li>
                      ))}
                    </ol>

                    <div className="space-y-2">
                      <div className="flex gap-2 text-sm">
                        <label className="flex items-center gap-1"><input type="radio" checked={noteKind === 'internal'} onChange={() => setNoteKind('internal')} /> Internal note</label>
                        <label className="flex items-center gap-1"><input type="radio" checked={noteKind === 'reply'} onChange={() => setNoteKind('reply')} /> Reply to customer</label>
                      </div>
                      <Textarea aria-label="Note or reply" value={replyBody} maxLength={5000} onChange={(e) => setReplyBody(e.target.value)} placeholder={noteKind === 'reply' ? 'Write the reply the customer will see' : 'Visible to the team only'} />
                      <div className="flex justify-end">
                        <Button onClick={sendNote} disabled={busy || replyBody.trim().length === 0 || detail.status === 'closed'}>
                          {noteKind === 'reply' ? 'Save reply' : 'Save note'}
                        </Button>
                      </div>
                    </div>
                  </Card>
                )}
              </section>
            </div>
          </>
        )}

        {tab === 'kb' && (
          <section aria-labelledby="kb-heading" className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 id="kb-heading" className="text-lg font-semibold text-primary">Knowledge base</h2>
              <Button size="sm" onClick={() => setEditingArticle({ title: '', slug: '', category: 'general', bodyDraft: '', published: false })}>New article</Button>
            </div>

            {editingArticle && (
              <Card className="grid gap-3 md:grid-cols-2">
                <Input aria-label="Title" placeholder="Title" value={editingArticle.title ?? ''} maxLength={160} onChange={(e) => setEditingArticle({ ...editingArticle, title: e.target.value })} />
                <Input aria-label="Slug" placeholder="url-slug" value={editingArticle.slug ?? ''} maxLength={80} onChange={(e) => setEditingArticle({ ...editingArticle, slug: e.target.value.toLowerCase() })} />
                <Input aria-label="Category" placeholder="Category" value={editingArticle.category ?? ''} maxLength={60} onChange={(e) => setEditingArticle({ ...editingArticle, category: e.target.value })} />
                <label className="flex items-center gap-2 text-sm text-primary">
                  <input type="checkbox" checked={Boolean(editingArticle.published)} onChange={(e) => setEditingArticle({ ...editingArticle, published: e.target.checked })} /> Published
                </label>
                <Textarea className="md:col-span-2" rows={10} aria-label="Article body" value={editingArticle.bodyDraft ?? ''} maxLength={50000} onChange={(e) => setEditingArticle({ ...editingArticle, bodyDraft: e.target.value })} />
                <div className="flex justify-end gap-2 md:col-span-2">
                  <Button variant="ghost" onClick={() => setEditingArticle(null)}>Cancel</Button>
                  <Button onClick={saveArticle} disabled={busy}>Save article</Button>
                </div>
              </Card>
            )}

            <ul className="grid gap-3 md:grid-cols-2">
              {articles.map((a) => (
                <li key={a.id}>
                  <Card className="flex items-center justify-between gap-4 p-4">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-primary">{a.title}</p>
                      <p className="text-xs text-secondary">{a.category} · {a.published ? 'Published' : 'Draft'} · updated {formatDate(a.updatedAt)}</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => openArticle(a)}>Edit</Button>
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
