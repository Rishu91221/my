'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';

type Session = { id: number; status: string; handledBy: string | null; createdAt: string; lastMessageAt: string };
type Msg = { id: number; author: 'visitor' | 'agent'; body: string; createdAt: string };

/** The live chat inbox. Visitors' messages arrive every few seconds while a conversation is open. */
export default function ChatInbox() {
  const [filter, setFilter] = useState<'open' | 'closed' | ''>('open');
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [reply, setReply] = useState('');
  const [hours, setHours] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      setSessions(await adminApi<Session[]>(`/admin/chat/sessions${filter ? `?status=${filter}` : ''}`));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [filter]);

  useEffect(() => {
    void loadSessions();
    const t = setInterval(() => void loadSessions(), 8000);
    adminApi<{ withinHours: boolean }>('/admin/chat/hours').then((h) => setHours(h.withinHours)).catch(() => setHours(null));
    return () => clearInterval(t);
  }, [loadSessions]);

  const loadMessages = useCallback(async () => {
    if (selected === null) return;
    try {
      const data = await adminApi<{ messages: Msg[] }>(`/admin/chat/sessions/${selected}/messages`);
      setMessages(data.messages);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [selected]);

  useEffect(() => {
    if (selected === null) return;
    void loadMessages();
    const t = setInterval(() => void loadMessages(), 4000);
    return () => clearInterval(t);
  }, [selected, loadMessages]);

  const send = async () => {
    if (selected === null || !reply.trim()) return;
    setBusy(true);
    setError('');
    try {
      await adminApi(`/admin/chat/sessions/${selected}/messages`, { method: 'POST', body: { message: reply } });
      setReply('');
      void loadMessages();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const close = async () => {
    if (selected === null) return;
    setBusy(true);
    try {
      await adminApi(`/admin/chat/sessions/${selected}/close`, { method: 'POST' });
      void loadSessions();
      void loadMessages();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="container-page space-y-8 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-2 text-sm text-muted hover:text-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Dashboard
          </Link>
          <h1 className="mt-2 text-h2">Live chat</h1>
          <p className="text-secondary">
            {hours === null ? '' : hours ? 'Inside working hours (Mon–Fri 10:00–18:00 IST).' : 'Outside working hours. Visitors are told when you will reply.'}
          </p>
        </div>
        <div role="group" aria-label="Filter conversations" className="flex gap-2">
          {(['open', 'closed', ''] as const).map((f) => (
            <Button key={f || 'all'} size="sm" variant={filter === f ? 'primary' : 'outline'} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f === '' ? 'All' : f === 'open' ? 'Open' : 'Closed'}
            </Button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 p-4 text-sm text-primary">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <Card className="space-y-2 p-4">
          {!sessions ? (
            <Loader2 className="h-5 w-5 animate-spin text-muted" aria-label="Loading" />
          ) : sessions.length === 0 ? (
            <p className="text-secondary">No conversations.</p>
          ) : (
            <ul className="space-y-2">
              {sessions.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(s.id)}
                    aria-current={selected === s.id ? 'true' : undefined}
                    className={`w-full rounded-xl px-3 py-2 text-left text-sm ${selected === s.id ? 'bg-brand/10 text-primary' : 'text-secondary hover:bg-surface'}`}
                  >
                    <span className="font-semibold">Conversation #{s.id}</span>
                    <span className="block text-xs text-muted">{s.status} · last message {formatDate(s.lastMessageAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="flex min-h-[420px] flex-col gap-4 p-6">
          {selected === null ? (
            <p className="text-secondary">Choose a conversation.</p>
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto">
                {messages.map((m) => (
                  <div key={m.id} className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${m.author === 'agent' ? 'ml-auto bg-brand/10 text-primary' : 'bg-surface text-primary'}`}>
                    <p className="text-xs text-muted">{m.author === 'agent' ? 'Team' : 'Visitor'} · {formatDate(m.createdAt)}</p>
                    <p className="whitespace-pre-wrap">{m.body}</p>
                  </div>
                ))}
              </div>
              <Textarea aria-label="Reply to the visitor" rows={3} maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} />
              <div className="flex flex-wrap gap-3">
                <Button onClick={send} disabled={busy || !reply.trim()}>Send reply</Button>
                <Button variant="secondary" onClick={close} disabled={busy}>Close conversation</Button>
              </div>
            </>
          )}
        </Card>
      </div>
    </main>
  );
}
