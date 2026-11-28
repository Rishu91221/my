'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { adminApi, errorMessage, formatDate } from '@/lib/admin-api';

type Role = 'owner' | 'member' | 'viewer';
type Account = {
  id: number;
  email: string;
  role: Role;
  lastLoginAt: string | null;
  createdAt: string;
  contactId: number;
  contactName: string;
  companyId: number | null;
};

const ROLES: { value: Role; label: string; help: string }[] = [
  { value: 'owner', label: 'Owner', help: 'Can accept quotes, approve milestones and deliverables, and edit the company profile.' },
  { value: 'member', label: 'Member', help: 'Can approve milestones and deliverables, and message.' },
  { value: 'viewer', label: 'Viewer', help: 'Can look at quotes, invoices and projects only.' },
];

const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', member: 'Member', viewer: 'Viewer' };

export default function ClientAccountsPage() {
  const [rows, setRows] = useState<Account[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [totp, setTotp] = useState('');
  const [rowError, setRowError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [roleDraft, setRoleDraft] = useState<Record<number, Role>>({});

  // New login form
  const [contactId, setContactId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setRows(await adminApi<Account[]>('/admin/client-accounts'));
    } catch (err) {
      setLoadError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const changeRole = async (id: number) => {
    setRowError('');
    if (!/^\d{6}$/.test(totp.trim())) return setRowError('Enter the 6-digit code from your authenticator app to change a role.');
    const role = roleDraft[id];
    if (!role) return setRowError('Choose a role first.');
    setBusyId(id);
    try {
      await adminApi(`/admin/client-accounts/${id}/role`, { method: 'POST', body: { role, totpCode: totp.trim() } });
      setTotp('');
      await load();
    } catch (err) {
      setRowError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError('');
    const id = Number(contactId);
    if (!Number.isInteger(id) || id <= 0) return setCreateError('Enter the customer (contact) ID.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setCreateError('Enter a valid email address.');
    if (password.length < 12) return setCreateError('The password needs at least 12 characters.');
    if (!/^\d{6}$/.test(totp.trim())) return setCreateError('Enter the 6-digit 2FA code above to create a login.');
    setCreating(true);
    try {
      await adminApi('/admin/client-accounts', {
        method: 'POST',
        body: { contactId: id, email: email.trim(), password, totpCode: totp.trim() },
      });
      setContactId('');
      setEmail('');
      setPassword('');
      setTotp('');
      await load();
    } catch (err) {
      setCreateError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  return (
    <main className="container mx-auto px-4 py-10 md:py-14">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/dashboard" className="inline-flex items-center gap-1 text-sm text-secondary hover:text-primary">
            <ArrowLeft size={16} aria-hidden /> Dashboard
          </Link>
          <h1 className="mt-2 text-3xl font-bold text-primary">Client logins</h1>
          <p className="text-secondary">Who can sign in to the client portal, and what they can do there. Changes need a 2FA code.</p>
        </div>
        <Button variant="secondary" onClick={load}><RefreshCw size={16} aria-hidden /> Refresh</Button>
      </div>

      <Card className="mb-8 space-y-4 p-6">
        <h2 className="text-xl font-semibold text-primary">Your 2FA code</h2>
        <p className="text-sm text-secondary">Enter it once here. It is used for creating logins and changing roles.</p>
        <Input aria-label="2FA code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="max-w-[12rem]" value={totp} onChange={(e) => setTotp(e.target.value)} />
      </Card>

      <Card className="mb-10 space-y-4 p-6">
        <h2 className="text-xl font-semibold text-primary">Create a client login</h2>
        <form onSubmit={create} className="grid gap-4 md:grid-cols-2" noValidate>
          <div className="space-y-1">
            <label htmlFor="ca-contact" className="text-sm font-medium text-primary">Customer ID</label>
            <Input id="ca-contact" inputMode="numeric" value={contactId} onChange={(e) => setContactId(e.target.value)} />
          </div>
          <div className="space-y-1">
            <label htmlFor="ca-email" className="text-sm font-medium text-primary">Login email</label>
            <Input id="ca-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1 md:col-span-2">
            <label htmlFor="ca-pass" className="text-sm font-medium text-primary">Temporary password (12 or more characters)</label>
            <Input id="ca-pass" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {createError && <p role="alert" className="text-sm text-brand-danger md:col-span-2">{createError}</p>}
          <div className="md:col-span-2">
            <Button type="submit" disabled={creating}>{creating ? 'Creating…' : 'Create login'}</Button>
          </div>
        </form>
      </Card>

      {loadError && <p role="alert" className="mb-4 text-brand-danger">{loadError}</p>}
      {rowError && <p role="alert" className="mb-4 text-brand-danger">{rowError}</p>}
      {rows !== null && rows.length === 0 && <p className="text-secondary">No client logins yet.</p>}

      <div className="space-y-4">
        {rows?.map((a) => (
          <Card key={a.id} className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-primary">{a.contactName} <span className="text-sm font-normal text-secondary">· customer #{a.contactId}</span></p>
              <Badge>{ROLE_LABEL[a.role] ?? a.role}</Badge>
            </div>
            <p className="text-sm text-secondary">
              {a.email} · created {formatDate(a.createdAt)} · last sign-in {a.lastLoginAt ? formatDate(a.lastLoginAt) : 'never'}
            </p>
            <div className="flex flex-wrap items-end gap-2 border-t border-subtle pt-3">
              <div className="space-y-1">
                <label htmlFor={`role-${a.id}`} className="text-xs font-medium text-primary">Change role</label>
                <select
                  id={`role-${a.id}`}
                  value={roleDraft[a.id] ?? a.role}
                  onChange={(e) => setRoleDraft({ ...roleDraft, [a.id]: e.target.value as Role })}
                  className="h-10 rounded-lg border border-subtle bg-base/70 px-3 text-primary"
                >
                  {ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </div>
              <Button size="sm" variant="secondary" disabled={busyId !== null || (roleDraft[a.id] ?? a.role) === a.role} onClick={() => changeRole(a.id)}>
                {busyId === a.id ? 'Saving…' : 'Save role'}
              </Button>
              <p className="basis-full text-xs text-secondary">{ROLES.find((r) => r.value === (roleDraft[a.id] ?? a.role))?.help}</p>
            </div>
          </Card>
        ))}
      </div>
    </main>
  );
}
