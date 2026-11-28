'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { portalApi } from '@/lib/portal-api';
import { errorMessage, formatDate } from '@/lib/admin-api';

type Ticket = { id: number; number: string; subject: string; status: string; createdAt: string };
const CATEGORIES = [['general', 'General question'], ['billing', 'Billing'], ['bug', 'Something is not working'], ['feature', 'Feature request'], ['access', 'Access or login'], ['project', 'Our project']];

export default function PortalSupportPage() {
  const router = useRouter();
  const [rows, setRows] = useState<Ticket[]>([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ subject: '', category: 'general', body: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    portalApi<Ticket[]>('/portal/tickets').then(setRows).catch((err) => setError(errorMessage(err)));
  }, []);

  async function open() {
    setBusy(true);
    setError('');
    try {
      const created = await portalApi<{ id: number }>('/portal/tickets', { method: 'POST', body: form });
      router.push(`/portal/support/${created.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid max-w-5xl gap-8 px-4 py-10 md:grid-cols-[1fr_1fr]">
      <section className="space-y-4">
        <h1 className="text-3xl font-bold text-primary">Support</h1>
        {error && <p role="alert" className="text-brand-danger">{error}</p>}
        {rows.length === 0 && <p className="text-secondary">No requests yet.</p>}
        {rows.map((t) => (
          <Link key={t.id} href={`/portal/support/${t.id}`}>
            <Card interactive className="space-y-1 p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="font-medium text-primary">{t.subject}</p>
                <Badge>{t.status}</Badge>
              </div>
              <p className="text-xs text-secondary">{t.number} · opened {formatDate(t.createdAt)}</p>
            </Card>
          </Link>
        ))}
      </section>

      <Card className="space-y-3 self-start">
        <h2 className="text-lg font-semibold text-primary">Ask us something</h2>
        <Input aria-label="Subject" placeholder="Subject" maxLength={160} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
        <select aria-label="Category" className="h-12 w-full rounded-xl border border-subtle bg-base/70 px-3 text-primary" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
          {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Textarea aria-label="Details" placeholder="Tell us what you need" maxLength={5000} rows={6} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
        <Button className="w-full" disabled={busy || form.subject.trim().length < 3 || !form.body.trim()} onClick={open}>Send request</Button>
      </Card>
    </main>
  );
}
