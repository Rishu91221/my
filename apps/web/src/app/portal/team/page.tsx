'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { portalApi } from '@/lib/portal-api';
import { errorMessage, formatDate } from '@/lib/admin-api';

type Member = { id: number; name: string; role: 'owner' | 'member' | 'viewer'; lastLoginAt: string | null; isYou: boolean };
type Team = { linked: boolean; members: Member[] };

const ROLE_HELP: Record<Member['role'], string> = {
  owner: 'Full access, including the company profile',
  member: 'Can approve and message',
  viewer: 'Can view only',
};

export default function PortalTeamPage() {
  const [team, setTeam] = useState<Team | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    portalApi<Team>('/portal/company/team').then(setTeam).catch((err) => setError(errorMessage(err)));
  }, []);

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <h1 className="text-3xl font-bold text-primary">Your team</h1>
      <p className="text-secondary">
        People from your company who can sign in to the client portal. To change someone&apos;s access, contact your Nova Horizon account manager.
      </p>

      {error && <p role="alert" className="text-brand-danger">{error}</p>}
      {!team && !error && <p className="text-secondary">Loading team…</p>}

      {team && !team.linked && (
        <EmptyState title="No company linked yet" description="Your login is not linked to a company, so there is no team to show. Your account manager can link it." />
      )}

      {team?.linked && (
        <ul className="space-y-3">
          {team.members.map((m) => (
            <li key={m.id}>
              <Card className="flex flex-wrap items-center justify-between gap-3 p-5">
                <div>
                  <p className="font-semibold text-primary">
                    {m.name}
                    {m.isYou && <span className="ml-2 text-sm font-normal text-secondary">(you)</span>}
                  </p>
                  <p className="text-sm text-secondary">{ROLE_HELP[m.role]}</p>
                </div>
                <div className="text-right">
                  <Badge>{m.role[0].toUpperCase() + m.role.slice(1)}</Badge>
                  <p className="mt-1 text-xs text-secondary">Last sign-in {m.lastLoginAt ? formatDate(m.lastLoginAt) : 'never'}</p>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
