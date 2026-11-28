'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage } from '@/lib/admin-api';
import { formatIst } from '@/lib/booking';

type Status = 'requested' | 'confirmed' | 'completed' | 'cancelled';
type Booking = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  topic: string | null;
  startsAt: string;
  status: Status;
  createdAt: string;
};

const LABEL: Record<Status, string> = { requested: 'Requested', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled' };

/** Moves allowed by the API. Mirrors canTransition in consultations.rules.ts. */
const NEXT: Record<Status, { to: Status; label: string }[]> = {
  requested: [
    { to: 'confirmed', label: 'Confirm' },
    { to: 'cancelled', label: 'Cancel booking' },
  ],
  confirmed: [
    { to: 'completed', label: 'Mark completed' },
    { to: 'cancelled', label: 'Cancel booking' },
  ],
  completed: [],
  cancelled: [],
};

export default function ConsultationsAdminPage() {
  const [rows, setRows] = useState<Booking[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState<Status | 'all'>('requested');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rowError, setRowError] = useState('');
  // Cancelling needs a second click, so a stray tap cannot cancel a booking.
  const [cancelArmed, setCancelArmed] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setRows(await adminApi<Booking[]>('/admin/consultations'));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<Status, number> = { requested: 0, confirmed: 0, completed: 0, cancelled: 0 };
    for (const r of rows ?? []) c[r.status] += 1;
    return c;
  }, [rows]);

  const visible = (rows ?? []).filter((r) => filter === 'all' || r.status === filter);

  const move = async (id: number, to: Status) => {
    setRowError('');
    setBusyId(id);
    try {
      await adminApi(`/admin/consultations/${id}/status`, { method: 'PATCH', body: { status: to } });
      setCancelArmed(null);
      await load();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft size={16} aria-hidden /> Dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-primary">Consultations</h1>
          <p className="text-secondary">Bookings from the public form. Times are shown in India time.</p>
        </div>
        <Button variant="secondary" onClick={load}>
          <RefreshCw size={16} aria-hidden /> Refresh
        </Button>
      </div>

      <div role="tablist" aria-label="Filter by status" className="mb-6 flex flex-wrap gap-2">
        {(['requested', 'confirmed', 'completed', 'cancelled', 'all'] as const).map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={filter === s}
            onClick={() => setFilter(s)}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${filter === s ? 'bg-brand text-white' : 'text-secondary hover:bg-surface hover:text-primary'}`}
          >
            {s === 'all' ? 'All' : LABEL[s]}
            {s !== 'all' && <span className="ml-2 opacity-80">{counts[s]}</span>}
          </button>
        ))}
      </div>

      {loadError && <p role="alert" className="mb-4 text-brand-danger">{loadError}</p>}
      {rowError && <p role="alert" className="mb-4 text-brand-danger">{rowError}</p>}

      {rows === null && !loadError && (
        <p className="flex items-center gap-2 text-secondary"><Loader2 className="animate-spin" size={16} aria-hidden /> Loading bookings…</p>
      )}
      {rows !== null && visible.length === 0 && (
        <p className="text-secondary">No bookings in this view.</p>
      )}

      <div className="space-y-4">
        {visible.map((b) => (
          <Card key={b.id} className="space-y-3 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-primary">{b.name}</p>
                <p className="text-sm text-secondary">{formatIst(b.startsAt)}</p>
              </div>
              <Badge>{LABEL[b.status]}</Badge>
            </div>
            {b.topic && <p className="whitespace-pre-wrap text-sm text-primary">{b.topic}</p>}
            <p className="text-sm text-secondary">
              {b.email && <a className="underline" href={`mailto:${b.email}`}>{b.email}</a>}
              {b.email && b.phone && ' · '}
              {b.phone && <a className="underline" href={`tel:${b.phone}`}>{b.phone}</a>}
              {!b.email && !b.phone && 'No contact details could be read.'}
            </p>
            <p className="text-xs text-secondary">Requested {new Date(b.createdAt).toLocaleString('en-IN')}</p>

            {NEXT[b.status].length > 0 && (
              <div className="flex flex-wrap gap-2 border-t border-subtle pt-3">
                {NEXT[b.status].map((action) => {
                  if (action.to === 'cancelled' && cancelArmed !== b.id) {
                    return (
                      <Button key={action.to} variant="danger" size="sm" disabled={busyId !== null} onClick={() => setCancelArmed(b.id)}>
                        {action.label}
                      </Button>
                    );
                  }
                  if (action.to === 'cancelled') {
                    return (
                      <span key={action.to} className="flex flex-wrap items-center gap-2">
                        <span className="text-sm text-secondary">Cancel this booking?</span>
                        <Button variant="danger" size="sm" disabled={busyId !== null} onClick={() => move(b.id, 'cancelled')}>
                          {busyId === b.id ? 'Cancelling…' : 'Yes, cancel'}
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setCancelArmed(null)}>Keep it</Button>
                      </span>
                    );
                  }
                  return (
                    <Button key={action.to} variant="outline" size="sm" disabled={busyId !== null} onClick={() => move(b.id, action.to)}>
                      {busyId === b.id ? 'Saving…' : action.label}
                    </Button>
                  );
                })}
              </div>
            )}
          </Card>
        ))}
      </div>

      <p className="mt-8 text-xs text-secondary">Showing the 100 most recent bookings.</p>
    </main>
  );
}
