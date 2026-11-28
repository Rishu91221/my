'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { portalApi } from '@/lib/portal-api';
import { errorMessage } from '@/lib/admin-api';
import { visibleNotifications, type NotificationFilter, type PortalNotification } from '@/lib/portal-notifications';

export default function PortalNotificationsPage() {
  const [rows, setRows] = useState<PortalNotification[] | null>(null);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      setRows(await portalApi<PortalNotification[]>('/portal/notifications'));
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const markRead = async (id: number) => {
    setBusy(true);
    setError('');
    try {
      // The server keeps the first read time, so the value it returns is the one we show.
      const res = await portalApi<{ id: number; readAt: string | null }>(`/portal/notifications/${id}/read`, { method: 'POST' });
      setRows((current) => current?.map((n) => (n.id === id ? { ...n, readAt: res.readAt } : n)) ?? null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const markAll = async () => {
    setBusy(true);
    setError('');
    try {
      await portalApi<{ updated: number }>('/portal/notifications/read-all', { method: 'POST' });
      await load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const unread = rows?.filter((n) => !n.readAt).length ?? 0;
  const shown = rows ? visibleNotifications(rows, filter) : [];

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold text-primary">Notifications</h1>
        {rows && <Badge>{unread} unread</Badge>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2" role="group" aria-label="Filter notifications">
          {(['all', 'unread'] as const).map((f) => (
            <Button key={f} size="sm" variant={filter === f ? 'primary' : 'secondary'} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All' : 'Unread'}
            </Button>
          ))}
        </div>
        <Button size="sm" variant="secondary" disabled={busy || unread === 0} onClick={markAll}>
          Mark all as read
        </Button>
      </div>

      {error && <p role="alert" className="text-brand-danger">{error}</p>}
      {rows === null && !error && <p className="text-secondary">Loading notifications…</p>}

      {rows !== null && shown.length === 0 && (
        <EmptyState
          title={filter === 'unread' ? 'Nothing unread' : 'No notifications yet'}
          description="Updates on your quotes, invoices, projects and support tickets will appear here."
        />
      )}

      <ul className="space-y-3">
        {shown.map((n) => (
          <li key={n.id}>
            <Card className={`flex flex-wrap items-start justify-between gap-4 p-5 ${n.readAt ? 'opacity-80' : ''}`}>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold text-primary">
                  {!n.readAt && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-brand align-middle" aria-label="Unread" />}
                  {n.title}
                </p>
                {n.body && <p className="text-sm text-secondary">{n.body}</p>}
                <p className="text-xs text-secondary">
                  {new Date(n.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                </p>
              </div>
              {!n.readAt && (
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => markRead(n.id)}>
                  Mark as read
                </Button>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </main>
  );
}
