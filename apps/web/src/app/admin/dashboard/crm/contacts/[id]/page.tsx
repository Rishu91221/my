'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { ErrorState } from '@/components/ui/ErrorState';
import { adminApi, errorMessage, formatDate, formatInr } from '@/lib/admin-api';

type Profile = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  createdAt: string;
  company: { id: number; name: string; industry: string | null; domain: string | null } | null;
  deals: { id: number; title: string; stage: string; valueMinor: number; source: string | null; lostReason: string | null; updatedAt: string }[];
  activities: { id: number; kind: string; body: string | null; dueAt: string | null; doneAt: string | null; actor: string | null; createdAt: string }[];
};

const STAGE_LABEL: Record<string, string> = { new: 'New', qualified: 'Qualified', proposal: 'Proposal', negotiation: 'Negotiation', won: 'Won', lost: 'Lost' };

export default function CustomerProfilePage({ params }: { params: { id: string } }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    adminApi<Profile>(`/admin/crm/contacts/${encodeURIComponent(params.id)}`)
      .then(setProfile)
      .catch((err) => setError(errorMessage(err)));
  }, [params.id]);

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <Link href="/admin/dashboard/crm" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
        <ArrowLeft size={16} aria-hidden /> CRM
      </Link>

      {error && <div className="mt-6"><ErrorState /></div>}
      {error && <p role="alert" className="mt-3 text-sm text-brand-danger">{error}</p>}
      {!profile && !error && <p className="mt-6 text-secondary">Loading customer…</p>}

      {profile && (
        <div className="mt-6 grid gap-8 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-1">
            <Card className="space-y-3 p-6">
              <h1 className="text-2xl font-bold text-primary">{profile.name}</h1>
              {profile.company ? (
                <p className="text-sm text-secondary">
                  {profile.company.name}
                  {profile.company.industry && ` · ${profile.company.industry}`}
                </p>
              ) : (
                <p className="text-sm text-secondary">No company linked</p>
              )}
              <p className="text-sm"><a className="underline" href={`mailto:${profile.email}`}>{profile.email}</a></p>
              {profile.phone && <p className="text-sm"><a className="underline" href={`tel:${profile.phone}`}>{profile.phone}</a></p>}
              <p className="text-xs text-secondary">Customer since {formatDate(profile.createdAt)}</p>
            </Card>
          </div>

          <div className="space-y-6 lg:col-span-2">
            <section aria-labelledby="deals-h" className="space-y-3">
              <h2 id="deals-h" className="text-xl font-semibold text-primary">Deals</h2>
              {profile.deals.length === 0 && <p className="text-secondary">No deals for this customer yet.</p>}
              {profile.deals.map((d) => (
                <Card key={d.id} className="space-y-1 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium text-primary">{d.title}</p>
                    <Badge>{STAGE_LABEL[d.stage] ?? d.stage}</Badge>
                  </div>
                  <p className="text-sm text-secondary">
                    {formatInr(d.valueMinor)}
                    {d.source && ` · from ${d.source}`}
                    {d.stage === 'lost' && d.lostReason && ` · lost: ${d.lostReason}`}
                  </p>
                </Card>
              ))}
            </section>

            <section aria-labelledby="activity-h" className="space-y-3">
              <h2 id="activity-h" className="text-xl font-semibold text-primary">Recent activity</h2>
              {profile.activities.length === 0 && <p className="text-secondary">No activity logged yet.</p>}
              <ul className="space-y-2">
                {profile.activities.map((a) => (
                  <li key={a.id} className="rounded-xl border border-subtle p-3 text-sm">
                    <p className="text-secondary">
                      <span className="font-medium capitalize text-primary">{a.kind}</span> · {new Date(a.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                      {a.actor && ` · ${a.actor}`}
                    </p>
                    {a.body && <p className="mt-1 whitespace-pre-wrap text-primary">{a.body}</p>}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}
    </main>
  );
}
