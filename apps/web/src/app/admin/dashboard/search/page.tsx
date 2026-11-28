'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, Search } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { adminApi, errorMessage } from '@/lib/admin-api';

type Hit = { id: number; label: string; sublabel: string; href: string };
type Groups = Record<'contacts' | 'companies' | 'projects' | 'quotes' | 'invoices' | 'tickets' | 'leads', Hit[]>;
type SearchResponse = { query: string; total: number; groups: Groups };

const GROUP_LABELS: Record<keyof Groups, string> = {
  contacts: 'Contacts',
  companies: 'Companies',
  projects: 'Projects',
  quotes: 'Quotes',
  invoices: 'Invoices',
  tickets: 'Support tickets',
  leads: 'Enquiries',
};

export default function SearchPage() {
  const [q, setQ] = useState('');
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(term: string) {
    setBusy(true);
    setError(null);
    try {
      const r = await adminApi<SearchResponse>(`/admin/search?q=${encodeURIComponent(term)}`);
      setResult(r);
      window.history.replaceState(null, '', `?q=${encodeURIComponent(term)}`);
    } catch (err) {
      setResult(null);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  // Runs a search when the page is opened with ?q=, so a search can be bookmarked or shared within the team.
  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('q') ?? '';
    if (initial.trim()) {
      setQ(initial);
      void run(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void run(q);
  }

  return (
    <main className="min-h-screen px-4 py-8 md:px-8">
      <header className="mx-auto mb-8 flex max-w-4xl items-center gap-4">
        <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
          <ArrowLeft size={16} /> Dashboard
        </Link>
        <h1 className="text-2xl font-bold text-primary">Search records</h1>
      </header>

      <div className="mx-auto max-w-4xl space-y-6">
        <form onSubmit={submit} role="search" className="flex gap-2">
          <Input
            aria-label="Search contacts, companies, projects, quotes, invoices, tickets and enquiries"
            placeholder="Name, email, company, quote or invoice number, ticket…"
            maxLength={80}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-11"
          />
          <Button type="submit" disabled={busy || q.trim().length < 2} className="h-11">
            {busy ? <Loader2 className="animate-spin" size={16} aria-label="Searching" /> : <Search size={16} />}
            <span className="ml-2">Search</span>
          </Button>
        </form>
        <p className="text-xs text-secondary">Contact emails are matched exactly and are not shown in results.</p>

        {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 px-4 py-3 text-sm text-primary">{error}</p>}

        {result && result.total === 0 && <p className="text-sm text-secondary">No records match “{result.query}”.</p>}

        {result && result.total > 0 && (
          <div className="space-y-6">
            {(Object.keys(GROUP_LABELS) as (keyof Groups)[]).map((group) => {
              const hits = result.groups[group];
              if (hits.length === 0) return null;
              return (
                <section key={group} aria-labelledby={`group-${group}`} className="space-y-2">
                  <h2 id={`group-${group}`} className="text-sm font-semibold uppercase tracking-wide text-secondary">{GROUP_LABELS[group]}</h2>
                  <ul className="grid gap-2 md:grid-cols-2">
                    {hits.map((hit) => (
                      <li key={`${group}-${hit.id}`}>
                        <Link href={hit.href} className="block rounded-2xl">
                          <Card className="p-4 hover:border-primary/40">
                            <p className="font-medium text-primary">{hit.label}</p>
                            <p className="text-xs text-secondary">{hit.sublabel}</p>
                          </Card>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
