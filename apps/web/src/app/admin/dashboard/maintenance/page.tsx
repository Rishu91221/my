'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { adminApi, errorMessage, formatDate, formatInr } from '@/lib/admin-api';

type Contract = {
  id: number;
  contactId: number;
  projectId: number | null;
  name: string;
  tier: 'basic' | 'standard' | 'premium';
  startDate: string;
  endDate: string;
  monthlyFeeMinor: number;
  hoursPerMonth: number;
  status: 'active' | 'cancelled';
};

type Form = {
  contactId: string;
  projectId: string;
  name: string;
  tier: Contract['tier'];
  startDate: string;
  endDate: string;
  monthlyFee: string;
  hoursPerMonth: string;
};

const TIERS: Contract['tier'][] = ['basic', 'standard', 'premium'];
const selectClass = 'h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary focus:outline-none focus:ring-2 focus:ring-brand/40';

const emptyForm = (): Form => ({
  contactId: '',
  projectId: '',
  name: '',
  tier: 'standard',
  startDate: '',
  endDate: '',
  monthlyFee: '',
  hoursPerMonth: '',
});

export default function MaintenancePage() {
  const [contracts, setContracts] = useState<Contract[] | null>(null);
  const [expiring, setExpiring] = useState<Contract[]>([]);
  const [loadError, setLoadError] = useState('');
  const [form, setForm] = useState<Form>(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [totp, setTotp] = useState('');
  const [rowError, setRowError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [all, soon] = await Promise.all([
        adminApi<Contract[]>('/admin/maintenance-contracts'),
        adminApi<Contract[]>('/admin/maintenance-contracts/expiring?days=60'),
      ]);
      setContracts(all);
      setExpiring(soon);
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    const contactId = Number(form.contactId);
    if (!Number.isInteger(contactId) || contactId <= 0) return setFormError('Enter the contact ID for the client.');
    if (form.name.trim().length < 2) return setFormError('Give the contract a name.');
    if (!form.startDate || !form.endDate) return setFormError('Pick a start and end date.');
    const fee = Number(form.monthlyFee);
    if (!Number.isFinite(fee) || fee < 0) return setFormError('Enter a monthly fee in rupees.');
    const hours = Number(form.hoursPerMonth);
    if (!Number.isInteger(hours) || hours < 0) return setFormError('Enter the hours included per month as a whole number.');

    const projectId = form.projectId ? Number(form.projectId) : undefined;
    setSaving(true);
    try {
      await adminApi('/admin/maintenance-contracts', {
        method: 'POST',
        body: {
          contactId,
          projectId,
          name: form.name.trim(),
          tier: form.tier,
          startDate: form.startDate,
          endDate: form.endDate,
          // Money is stored as integer paise. Convert once, here.
          monthlyFeeMinor: Math.round(fee * 100),
          hoursPerMonth: hours,
        },
      });
      setForm(emptyForm());
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const cancel = async (id: number) => {
    setRowError('');
    if (!/^\d{6}$/.test(totp.trim())) return setRowError('Enter the 6-digit code from your authenticator app.');
    setBusyId(id);
    try {
      await adminApi(`/admin/maintenance-contracts/${id}/cancel`, { method: 'POST', body: { totpCode: totp.trim() } });
      setCancelId(null);
      setTotp('');
      await load();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const activeCount = contracts?.filter((c) => c.status === 'active').length ?? 0;
  const monthlyTotal = contracts?.filter((c) => c.status === 'active').reduce((s, c) => s + c.monthlyFeeMinor, 0) ?? 0;

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-primary">Maintenance contracts</h1>
          <p className="text-secondary">Support and upkeep plans billed monthly. Cancelling stops billing and needs a 2FA code.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={load} aria-label="Refresh contracts">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3 mb-8">
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wide text-secondary">Active contracts</p>
          <p className="mt-2 text-2xl font-bold text-primary">{activeCount}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wide text-secondary">Monthly value (active)</p>
          <p className="mt-2 text-2xl font-bold text-primary">{formatInr(monthlyTotal)}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs uppercase tracking-wide text-secondary">Ending in 60 days</p>
          <p className="mt-2 text-2xl font-bold text-primary">{expiring.length}</p>
        </Card>
      </div>

      {loadError && <p role="alert" className="mb-6 text-sm text-brand-danger">{loadError}</p>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card className="p-6 h-fit">
          <h2 className="text-lg font-semibold text-primary mb-4">New contract</h2>
          <form onSubmit={create} className="grid gap-4" noValidate>
            <div className="grid grid-cols-2 gap-4">
              <Input aria-label="Client contact ID" placeholder="Contact ID" inputMode="numeric" value={form.contactId} onChange={(e) => setForm({ ...form, contactId: e.target.value.replace(/\D/g, '') })} />
              <Input aria-label="Project ID (optional)" placeholder="Project ID (optional)" inputMode="numeric" value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value.replace(/\D/g, '') })} />
            </div>
            <Input aria-label="Contract name" placeholder="Contract name" maxLength={200} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <select aria-label="Tier" className={selectClass} value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value as Contract['tier'] })}>
              {TIERS.map((t) => (
                <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-4">
              <label className="grid gap-1 text-sm text-secondary">
                Start
                <Input type="date" aria-label="Start date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
              </label>
              <label className="grid gap-1 text-sm text-secondary">
                End
                <Input type="date" aria-label="End date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Input aria-label="Monthly fee in rupees" inputMode="decimal" placeholder="Monthly fee ₹" value={form.monthlyFee} onChange={(e) => setForm({ ...form, monthlyFee: e.target.value })} />
              <Input aria-label="Hours per month" inputMode="numeric" placeholder="Hours per month" value={form.hoursPerMonth} onChange={(e) => setForm({ ...form, hoursPerMonth: e.target.value.replace(/\D/g, '') })} />
            </div>
            {formError && <p role="alert" className="text-sm text-brand-danger">{formError}</p>}
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Create contract
            </Button>
          </form>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold text-primary mb-4">All contracts</h2>
          {rowError && <p role="alert" className="mb-4 text-sm text-brand-danger">{rowError}</p>}
          {!contracts && !loadError && <p className="text-secondary">Loading…</p>}
          {contracts && contracts.length === 0 && <p className="text-secondary">No contracts yet.</p>}

          <ul className="divide-y divide-subtle">
            {contracts?.map((c) => (
              <li key={c.id} className="py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-primary">{c.name}</p>
                    <p className="text-sm text-secondary">
                      Client #{c.contactId} · {c.tier} · {formatInr(c.monthlyFeeMinor)} a month · {c.hoursPerMonth} h included
                    </p>
                    <p className="text-sm text-secondary">{formatDate(c.startDate)} to {formatDate(c.endDate)}</p>
                  </div>
                  <Badge className={c.status === 'cancelled' ? 'opacity-60' : undefined}>{c.status === 'active' ? 'Active' : 'Cancelled'}</Badge>
                </div>

                {c.status === 'active' && (
                  <div className="mt-3">
                    {cancelId !== c.id ? (
                      <Button size="sm" variant="outline" onClick={() => { setCancelId(c.id); setTotp(''); setRowError(''); }}>
                        Cancel contract
                      </Button>
                    ) : (
                      <div className="flex flex-wrap items-end gap-2">
                        <Input
                          className="h-9 w-40"
                          inputMode="numeric"
                          maxLength={6}
                          aria-label="2FA code to cancel contract"
                          placeholder="2FA code"
                          value={totp}
                          onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))}
                        />
                        <Button size="sm" variant="danger" disabled={busyId === c.id} onClick={() => cancel(c.id)}>Confirm cancel</Button>
                        <Button size="sm" variant="ghost" onClick={() => setCancelId(null)}>Keep it</Button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </main>
  );
}
