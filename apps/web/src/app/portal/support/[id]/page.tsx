'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { portalApi } from '@/lib/portal-api';
import { errorMessage, formatDate } from '@/lib/admin-api';

type Note = { id: number; author: string; kind: string; body: string; createdAt: string };
type Ticket = { id: number; number: string; subject: string; status: string; createdAt: string; resolvedAt: string | null; csatScore: number | null; notes: Note[] };

export default function PortalTicketPage({ params }: { params: { id: string } }) {
  const id = Number(params.id);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setTicket(await portalApi<Ticket>(`/portal/tickets/${id}`));
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function send() {
    setBusy(true);
    setError('');
    try {
      await portalApi(`/portal/tickets/${id}/replies`, { method: 'POST', body: { body: reply } });
      setReply('');
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  if (!ticket) return <main className="mx-auto max-w-3xl px-4 py-10 text-secondary">{error || 'Loading…'}</main>;
  const closed = ticket.status === 'closed';

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <Link href="/portal/support" className="text-sm text-secondary hover:text-primary">← All requests</Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-primary">{ticket.subject}</h1>
          <p className="text-xs text-secondary">{ticket.number} · opened {formatDate(ticket.createdAt)}</p>
        </div>
        <Badge>{ticket.status}</Badge>
      </div>

      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}

      <ol className="space-y-3">
        {ticket.notes.map((n) => (
          <li key={n.id} className={`rounded-xl p-4 text-sm ${n.kind === 'system' ? 'bg-surface/60 text-secondary' : n.author.startsWith('client:') ? 'bg-brand/5' : 'bg-surface'}`}>
            <p className="text-xs text-secondary">{n.kind === 'system' ? 'Update' : n.author.startsWith('client:') ? 'You' : 'Nova Horizon team'} · {formatDate(n.createdAt)}</p>
            <p className="mt-1 whitespace-pre-wrap text-primary">{n.body}</p>
          </li>
        ))}
      </ol>

      {ticket.status === 'resolved' && ticket.csatScore === null && (
        <p className="rounded-xl border border-subtle p-4 text-sm text-secondary">This request is marked resolved. Replying will reopen it. Your feedback survey link arrives by email.</p>
      )}

      {closed ? (
        <p className="text-sm text-secondary">This request is closed. Open a new one if you still need help.</p>
      ) : (
        <Card className="space-y-3">
          <Textarea aria-label="Your reply" placeholder="Reply to the team" maxLength={5000} rows={4} value={reply} onChange={(e) => setReply(e.target.value)} />
          <div className="flex justify-end">
            <Button disabled={busy || !reply.trim()} onClick={send}>Send reply</Button>
          </div>
        </Card>
      )}
    </main>
  );
}
