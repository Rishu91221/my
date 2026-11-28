'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { portalApi } from '@/lib/portal-api';
import { errorMessage, formatInr } from '@/lib/admin-api';

type Quote = { id: number; status: string };
type Invoice = { id: number; status: string; balanceMinor: number };
type Project = { id: number; name: string; status: string };
type Ticket = { id: number; status: string };

export default function PortalOverview() {
  const [data, setData] = useState<{ quotes: Quote[]; invoices: Invoice[]; projects: Project[]; tickets: Ticket[] } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      portalApi<Quote[]>('/portal/quotes'),
      portalApi<Invoice[]>('/portal/invoices'),
      portalApi<Project[]>('/portal/projects'),
      portalApi<Ticket[]>('/portal/tickets'),
    ])
      .then(([quotes, invoices, projects, tickets]) => setData({ quotes, invoices, projects, tickets }))
      .catch((err) => setError(errorMessage(err)));
  }, []);

  if (error) return <main className="mx-auto max-w-6xl px-4 py-10 text-brand-danger">{error}</main>;
  if (!data) return <main className="mx-auto max-w-6xl px-4 py-10 text-secondary">Loading your workspace…</main>;

  const awaitingQuotes = data.quotes.filter((q) => q.status === 'sent').length;
  const outstanding = data.invoices.reduce((s, i) => s + Math.max(0, i.balanceMinor), 0);
  const openTickets = data.tickets.filter((t) => t.status === 'open' || t.status === 'pending').length;

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-10">
      <h1 className="text-3xl font-bold text-primary">Welcome back</h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/portal/projects"><Card interactive className="p-5"><p className="text-xs uppercase tracking-wide text-secondary">Active projects</p><p className="mt-2 text-3xl font-bold text-primary">{data.projects.filter((p) => p.status !== 'done').length}</p></Card></Link>
        <Link href="/portal/quotes"><Card interactive className="p-5"><p className="text-xs uppercase tracking-wide text-secondary">Quotes to review</p><p className="mt-2 text-3xl font-bold text-primary">{awaitingQuotes}</p></Card></Link>
        <Link href="/portal/invoices"><Card interactive className="p-5"><p className="text-xs uppercase tracking-wide text-secondary">Balance due</p><p className="mt-2 text-3xl font-bold text-primary">{formatInr(outstanding)}</p></Card></Link>
        <Link href="/portal/support"><Card interactive className="p-5"><p className="text-xs uppercase tracking-wide text-secondary">Open support requests</p><p className="mt-2 text-3xl font-bold text-primary">{openTickets}</p></Card></Link>
      </div>
    </main>
  );
}
