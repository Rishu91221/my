'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { portalApi } from '@/lib/portal-api';
import { errorMessage, formatDate } from '@/lib/admin-api';

type Meeting = { id: number; title: string; startsAt: string; endsAt: string; location: string | null };

/** Upcoming and recent meetings for the signed-in client's company. Read-only. */
export default function PortalMeetingsPage() {
  const [rows, setRows] = useState<Meeting[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    portalApi<Meeting[]>('/portal/meetings')
      .then(setRows)
      .catch((err) => setError(errorMessage(err)));
  }, []);

  return (
    <div className="container-page py-10">
      <h1 className="text-h2 mb-6">Meetings</h1>
      {error && <p className="text-sm text-red-600 mb-4">{error}</p>}
      {!rows && !error && <p className="text-secondary">Loading…</p>}
      {rows && rows.length === 0 && <EmptyState title="No meetings scheduled" description="Meetings your team arranges with Nova Horizon appear here." />}
      {rows && rows.length > 0 && (
        <div className="space-y-4">
          {rows.map((m) => (
            <Card key={m.id} className="p-6">
              <h2 className="text-h4 mb-1">{m.title}</h2>
              <p className="text-secondary text-sm">
                {formatDate(m.startsAt)} to {formatDate(m.endsAt)}
              </p>
              {m.location && <p className="text-sm mt-2">{m.location}</p>}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
