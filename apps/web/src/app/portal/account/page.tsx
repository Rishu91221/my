'use client';

import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { portalApi } from '@/lib/portal-api';
import { errorMessage } from '@/lib/admin-api';

export default function PortalAccountPage() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const mismatch = form.newPassword !== form.confirm;
  const tooShort = form.newPassword.length > 0 && form.newPassword.length < 12;

  async function save() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await portalApi('/portal/account/password', { method: 'POST', body: { currentPassword: form.currentPassword, newPassword: form.newPassword } });
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      setNotice('Password changed. You are still signed in here; other devices have been signed out.');
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  return (
    <main className="mx-auto max-w-md space-y-6 px-4 py-10">
      <h1 className="text-3xl font-bold text-primary">Account</h1>
      <Card className="space-y-3">
        <h2 className="text-lg font-semibold text-primary">Change password</h2>
        <Input aria-label="Current password" type="password" autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} placeholder="Current password" />
        <Input aria-label="New password" type="password" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} placeholder="New password (12+ characters)" />
        <Input aria-label="Confirm new password" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} placeholder="Confirm new password" />
        {tooShort && <p className="text-xs text-secondary">Use at least 12 characters.</p>}
        {mismatch && form.confirm && <p className="text-xs text-brand-danger">The new passwords do not match.</p>}
        {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
        {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
        <Button className="w-full" disabled={busy || !form.currentPassword || tooShort || mismatch || !form.newPassword} onClick={save}>Update password</Button>
      </Card>
    </main>
  );
}
