'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Skeleton } from '@/components/ui/Skeleton';
import { portalApi } from '@/lib/portal-api';
import { errorMessage } from '@/lib/admin-api';

type Profile =
  | { linked: false; canEdit: boolean }
  | { linked: true; canEdit: boolean; name: string; address: string; gstin: string; phone: string; industry: string | null; domain: string | null };

/** GST number shape check for instant feedback. The server runs the full check digit rule and is the authority. */
const GSTIN_SHAPE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export default function PortalCompanyPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [form, setForm] = useState({ name: '', address: '', gstin: '', phone: '' });
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    portalApi<Profile>('/portal/company')
      .then((p) => {
        setProfile(p);
        if (p.linked) setForm({ name: p.name, address: p.address, gstin: p.gstin, phone: p.phone });
      })
      .catch((err) => setLoadError(errorMessage(err)));
  }, []);

  const gstinWrong = form.gstin.trim() !== '' && !GSTIN_SHAPE.test(form.gstin.trim().toUpperCase());
  const nameWrong = form.name.trim().length < 2;

  async function save() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await portalApi<Profile>('/portal/company', {
        method: 'PATCH',
        body: {
          name: form.name.trim(),
          address: form.address.trim() || null,
          gstin: form.gstin.trim() || null,
          phone: form.phone.trim() || null,
        },
      });
      setProfile(saved);
      setNotice('Company details saved. New quotes and invoices will use them.');
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  if (loadError) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-10">
        <p role="alert" className="text-sm text-brand-danger">{loadError}</p>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-2xl space-y-4 px-4 py-10" aria-busy="true">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </main>
    );
  }

  if (!profile.linked) {
    return (
      <main className="mx-auto max-w-2xl space-y-4 px-4 py-10">
        <h1 className="text-3xl font-bold text-primary">Company</h1>
        <Card>
          <p className="text-sm text-secondary">No company is linked to your account yet. Please contact Nova Horizon and we will add it.</p>
        </Card>
      </main>
    );
  }

  const readOnly = !profile.canEdit;

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <h1 className="text-3xl font-bold text-primary">Company</h1>
      <Card className="space-y-4">
        <div>
          <label htmlFor="company-name" className="text-sm font-medium text-primary">Company name</label>
          <Input id="company-name" className="mt-1" value={form.name} disabled={readOnly} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          {nameWrong && form.name !== '' && <p className="mt-1 text-xs text-brand-danger">Use at least 2 characters.</p>}
        </div>
        <div>
          <label htmlFor="company-address" className="text-sm font-medium text-primary">Billing address</label>
          <Textarea id="company-address" className="mt-1" rows={3} value={form.address} disabled={readOnly} maxLength={500} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        </div>
        <div>
          <label htmlFor="company-gstin" className="text-sm font-medium text-primary">GST number</label>
          <Input id="company-gstin" className="mt-1" value={form.gstin} disabled={readOnly} maxLength={15} autoCapitalize="characters" placeholder="15 characters, for example 27AAPFU0939F1ZV" onChange={(e) => setForm({ ...form, gstin: e.target.value })} />
          {gstinWrong && <p className="mt-1 text-xs text-brand-danger">This does not look like a GST number. It needs 15 characters.</p>}
        </div>
        <div>
          <label htmlFor="company-phone" className="text-sm font-medium text-primary">Phone</label>
          <Input id="company-phone" className="mt-1" value={form.phone} disabled={readOnly} maxLength={20} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </div>
        {readOnly && <p className="text-xs text-secondary">Only the account owner can change company details. Ask the owner to update them.</p>}
        {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
        {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
        {!readOnly && (
          <Button className="w-full" disabled={busy || nameWrong || gstinWrong} onClick={save}>
            {busy ? 'Saving...' : 'Save company details'}
          </Button>
        )}
      </Card>
    </main>
  );
}
