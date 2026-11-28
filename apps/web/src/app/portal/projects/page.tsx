'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { portalApi } from '@/lib/portal-api';
import { errorMessage, formatDate } from '@/lib/admin-api';

type Project = { id: number; name: string; status: string; startDate: string | null; dueDate: string | null };

export default function PortalProjectsPage() {
  const [rows, setRows] = useState<Project[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    portalApi<Project[]>('/portal/projects').then(setRows).catch((err) => setError(errorMessage(err)));
  }, []);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <h1 className="text-3xl font-bold text-primary">Projects</h1>
      {error && <p role="alert" className="text-brand-danger">{error}</p>}
      {rows.length === 0 && !error && <p className="text-secondary">No projects yet. They start once a quote is accepted.</p>}
      {rows.map((p) => (
        <Link key={p.id} href={`/portal/projects/${p.id}`}>
          <Card interactive className="flex items-center justify-between gap-4 p-5">
            <div>
              <p className="text-lg font-semibold text-primary">{p.name}</p>
              <p className="text-xs text-secondary">Start {formatDate(p.startDate)} · due {formatDate(p.dueDate)}</p>
            </div>
            <Badge>{p.status.replace('_', ' ')}</Badge>
          </Card>
        </Link>
      ))}
    </main>
  );
}
