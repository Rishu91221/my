'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { adminApi, errorMessage } from '@/lib/admin-api';
import { ExternalSyncPanel } from '@/components/admin/ExternalSyncPanel';

type Status = { id: string; name: string; note: string; ready: boolean; missingRequired: string[]; missingOptional: string[] };

export default function IntegrationsPage() {
  const [items, setItems] = useState<Status[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    adminApi<Status[]>('/admin/integrations/status').then(setItems).catch((err) => setError(errorMessage(err)));
  }, []);

  const ready = items.filter((i) => i.ready).length;

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <h1 className="text-3xl font-semibold text-primary">Integrations</h1>
      <p className="text-secondary">
        Which connections are configured on this server. Each row names the settings still missing. Values are never shown here; set them in the server environment.
      </p>
      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
      {items.length > 0 && <p className="text-sm text-secondary">{ready} of {items.length} ready</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((i) => (
          <Card key={i.id} className="space-y-2 p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-primary">{i.name}</h2>
              <span className={i.ready ? 'text-sm text-primary' : 'text-sm text-brand-warning'}>{i.ready ? 'Ready' : 'Not configured'}</span>
            </div>
            <p className="text-xs text-secondary">{i.note}</p>
            {!i.ready && (
              <p className="text-xs text-secondary">Missing: {i.missingRequired.join(', ')}</p>
            )}
            {i.missingOptional.length > 0 && (
              <p className="text-xs text-muted">Optional, not set: {i.missingOptional.join(', ')}</p>
            )}
          </Card>
        ))}
      </div>
      <ExternalSyncPanel />
    </main>
  );
}
