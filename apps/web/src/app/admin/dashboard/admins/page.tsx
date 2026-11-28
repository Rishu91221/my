'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { ArrowLeft, UserPlus, ShieldCheck, ShieldAlert, KeyRound, Pencil, Copy, Check, Loader2, X } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

type AdminUser = { username: string; has2FA: boolean };
type Action = 'create' | 'reset-2fa' | 'change-password' | 'rename';
type Panel = { action: Action; target?: string } | null;
type Issued = { username: string; secret?: string; otpauthUrl?: string; backupCodes?: string[]; message: string };

export default function AdminsPage() {
  const [me, setMe] = useState('');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');

  const [panel, setPanel] = useState<Panel>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [code, setCode] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<Issued | null>(null);
  const [copied, setCopied] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/admin/users', { cache: 'no-store' });
      if (res.status === 401) {
        window.location.href = '/admin';
        return;
      }
      const data = (await res.json()) as { me: string; users: AdminUser[] };
      setMe(data.me);
      setUsers(data.users);
    } catch {
      setPageError('Could not load admins. Check your connection and refresh.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function open(action: Action, target?: string) {
    setPanel({ action, target });
    setUsername(action === 'create' ? '' : target ?? '');
    setPassword('');
    setNewUsername('');
    setCode('');
    setFormError('');
  }

  function close() {
    setPanel(null);
    setCode('');
    setPassword('');
    setFormError('');
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!panel) return;
    setBusy(true);
    setFormError('');

    const body: Record<string, string> = { action: panel.action, totpCode: code.trim() };
    if (panel.action === 'create') {
      body.username = username.trim();
      body.password = password;
    } else if (panel.action === 'change-password') {
      body.username = panel.target!;
      body.password = password;
    } else if (panel.action === 'reset-2fa') {
      body.username = panel.target!;
    } else if (panel.action === 'rename') {
      body.username = panel.target!;
      body.newUsername = newUsername.trim();
    }

    try {
      const res = await fetch('/api/v1/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as any;

      if (res.status === 401 && /session/i.test(data.message || data.error || '')) {
        window.location.href = '/admin';
        return;
      }
      if (!res.ok) {
        setFormError(data.message || data.error || 'Something went wrong');
        setBusy(false);
        return;
      }

      const r = data.result as { username: string; secret?: string; otpauthUrl?: string; backupCodes?: string[] };
      const messages: Record<Action, string> = {
        create: `Admin ${r.username} created. Share the secret and backup codes with them once.`,
        'reset-2fa': `2FA reset for ${r.username}. The old authenticator no longer works.`,
        'change-password': `Password changed for ${r.username}.`,
        rename: `Renamed to ${r.username}.`,
      };

      if (panel.action === 'rename' && panel.target === me) {
        // The session belongs to the old name; sign in again under the new one.
        await fetch('/api/v1/auth/logout', { method: 'POST' });
        window.location.href = '/admin';
        return;
      }

      setIssued({ ...r, message: messages[panel.action] });
      setPanel(null);
      setCode('');
      setPassword('');
      await load();
    } catch {
      setFormError('Network error. Please try again.');
    }
    setBusy(false);
  }

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(''), 1500);
    } catch {
      /* clipboard blocked: value is still visible */
    }
  }

  const passwordFieldShown = panel?.action === 'create' || panel?.action === 'change-password';

  return (
    <div className="container-page py-12 md:py-16">
      <Link href="/admin/dashboard" className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-primary">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Back to content
      </Link>

      <div className="mb-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-h2">Admins</h1>
          <p className="mt-2 text-secondary">Create accounts, reset authenticators, change passwords and usernames.</p>
        </div>
        <Button onClick={() => open('create')} className="self-start md:self-auto">
          <UserPlus className="h-4 w-4" aria-hidden /> Add admin
        </Button>
      </div>

      {pageError && <p role="alert" className="mb-6 text-sm text-brand-danger">{pageError}</p>}

      {issued && (
        <Card className="mb-8 border-brand-success/40 bg-brand-success/5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-semibold text-brand-success">{issued.message}</p>
              <p className="mt-1 text-sm text-secondary">Save these now. They will not be shown again.</p>
            </div>
            <button onClick={() => setIssued(null)} className="text-muted hover:text-primary" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </div>
          {issued.secret && (
            <div className="mt-5 space-y-4">
              <div>
                <div className="mb-1 text-sm font-medium">Authenticator secret (manual entry)</div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 break-all rounded-xl border border-subtle bg-base px-4 py-3 font-mono text-sm">{issued.secret}</code>
                  <Button variant="secondary" size="sm" onClick={() => copy(issued.secret!, 'secret')} aria-label="Copy secret">
                    {copied === 'secret' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
                <p className="mt-1 text-xs text-muted">Add as: Account “Nova Horizon”, time-based, 6 digits, 30 seconds.</p>
              </div>
              {issued.backupCodes && (
                <div>
                  <div className="mb-2 text-sm font-medium">Backup codes (each works once)</div>
                  <div className="grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-5">
                    {issued.backupCodes.map((c) => (
                      <div key={c} className="rounded-lg border border-subtle bg-base px-3 py-2 text-center tracking-widest">{c}</div>
                    ))}
                  </div>
                  <Button variant="secondary" size="sm" className="mt-3" onClick={() => copy(issued.backupCodes!.join('\n'), 'codes')}>
                    {copied === 'codes' ? 'Copied' : 'Copy all codes'}
                  </Button>
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Loading admins…</div>
      ) : (
        <div className="grid gap-4">
          {users.map((u) => (
            <Card key={u.username} className="p-5 md:p-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient text-sm font-bold text-white">
                    {u.username.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-semibold">
                      {u.username} {u.username === me && <span className="text-xs font-normal text-muted">(you)</span>}
                    </div>
                    {u.has2FA ? (
                      <Badge className="mt-1 border-brand-success/30 bg-brand-success/10 text-brand-success">
                        <ShieldCheck className="h-3 w-3" aria-hidden /> 2FA active
                      </Badge>
                    ) : (
                      <Badge className="mt-1 border-brand-warning/30 bg-brand-warning/10 text-brand-warning">
                        <ShieldAlert className="h-3 w-3" aria-hidden /> 2FA not set up
                      </Badge>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => open('reset-2fa', u.username)}>
                    <ShieldCheck className="h-4 w-4" aria-hidden /> Reset 2FA
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => open('change-password', u.username)}>
                    <KeyRound className="h-4 w-4" aria-hidden /> Password
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => open('rename', u.username)}>
                    <Pencil className="h-4 w-4" aria-hidden /> Rename
                  </Button>
                </div>
              </div>

              {panel?.target === u.username && panel.action !== 'create' && (
                <ActionForm
                  panel={panel}
                  password={password} setPassword={setPassword}
                  newUsername={newUsername} setNewUsername={setNewUsername}
                  code={code} setCode={setCode}
                  busy={busy} error={formError}
                  onSubmit={submit} onCancel={close}
                  showPassword={passwordFieldShown}
                />
              )}
            </Card>
          ))}
        </div>
      )}

      {panel?.action === 'create' && (
        <Card className="mt-8 p-6 md:p-8">
          <h2 className="mb-6 text-xl font-semibold">New admin</h2>
          <form onSubmit={submit} className="grid gap-5 md:grid-cols-2">
            <Field label="Username">
              <Input value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} maxLength={64} />
            </Field>
            <Field label="Temporary password (12+ characters)">
              <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={12} autoComplete="new-password" />
            </Field>
            <Field label="Your 6-digit code" hint="Confirms this change with your own authenticator.">
              <Input inputMode="numeric" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} required className="font-mono tracking-[0.3em]" />
            </Field>
            <div className="flex items-end gap-3">
              <Button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create admin'}</Button>
              <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
            </div>
            {formError && <p role="alert" className="text-sm text-brand-danger md:col-span-2">{formError}</p>}
          </form>
        </Card>
      )}
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <label className="text-sm font-medium">{label}</label>
      {children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

function ActionForm(props: {
  panel: { action: Action; target?: string };
  password: string; setPassword: (v: string) => void;
  newUsername: string; setNewUsername: (v: string) => void;
  code: string; setCode: (v: string) => void;
  busy: boolean; error: string;
  onSubmit: (e: React.FormEvent) => void; onCancel: () => void;
  showPassword: boolean;
}) {
  const { panel, password, setPassword, newUsername, setNewUsername, code, setCode, busy, error, onSubmit, onCancel, showPassword } = props;
  const titles: Record<Action, string> = {
    create: 'New admin',
    'reset-2fa': `Reset 2FA for ${panel.target}`,
    'change-password': `Change password for ${panel.target}`,
    rename: `Rename ${panel.target}`,
  };
  return (
    <form onSubmit={onSubmit} className="mt-5 grid gap-4 border-t border-subtle pt-5 md:grid-cols-2">
      <div className="md:col-span-2 text-sm font-semibold">{titles[panel.action]}</div>
      {panel.action === 'reset-2fa' && (
        <p className="text-sm text-secondary md:col-span-2">
          The current authenticator stops working immediately. You&apos;ll get a new secret and backup codes.
        </p>
      )}
      {showPassword && (
        <Field label="New password (12+ characters)">
          <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={12} autoComplete="new-password" />
        </Field>
      )}
      {panel.action === 'rename' && (
        <Field label="New username">
          <Input value={newUsername} onChange={(e) => setNewUsername(e.target.value)} required minLength={3} maxLength={64} />
        </Field>
      )}
      <Field label="Your 6-digit code" hint="Confirms this change with your own authenticator.">
        <Input inputMode="numeric" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} required className="font-mono tracking-[0.3em]" />
      </Field>
      <div className="flex items-end gap-3 md:col-span-2">
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Confirm'}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
      {error && <p role="alert" className="text-sm text-brand-danger md:col-span-2">{error}</p>}
    </form>
  );
}
