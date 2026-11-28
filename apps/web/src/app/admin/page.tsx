'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { ShieldCheck, KeyRound, Smartphone, AlertCircle, Loader2, Lock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';

export default function AdminLogin() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [has2FA, setHas2FA] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Look up whether 2FA is configured once the username is long enough to be real.
  useEffect(() => {
    const name = username.trim();
    if (name.length < 3) {
      setHas2FA(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/v1/auth/check?username=${encodeURIComponent(name)}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as { has2FA?: boolean };
        setHas2FA(Boolean(data.has2FA));
      } catch {
        /* network hiccup: the login attempt will report the real error */
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [username]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password, totpCode: totpCode.trim() }),
      });

      if (res.ok) {
        // Full navigation so the new session cookie is sent to the middleware.
        window.location.href = '/admin/dashboard';
        return;
      }

      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      setError(data.message || data.error || 'Login failed. Please try again.');
    } catch {
      setError('Network error. Check your connection and try again.');
    }
    setLoading(false);
  }

  return (
    <div className="relative isolate flex min-h-[calc(100vh-5rem)] items-center justify-center overflow-hidden px-4 py-16">
      <div aria-hidden className="absolute inset-0 -z-10 bg-grid-fade" />
      <div aria-hidden className="absolute left-1/2 top-0 -z-10 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-brand/20 blur-3xl" />

      <Card className="w-full max-w-md p-8 md:p-10 shadow-lg">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-brand-gradient shadow-glow">
            <Lock className="h-6 w-6 text-white" aria-hidden />
          </div>
          <h1 className="text-3xl font-bold tracking-tight">Admin access</h1>
          <p className="mt-2 text-sm text-muted">Nova Horizon content console</p>
        </div>

        {error && (
          <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-brand-danger/30 bg-brand-danger/10 p-3 text-sm text-brand-danger">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <div className="space-y-2">
            <label htmlFor="admin-username" className="text-sm font-medium">Username</label>
            <Input
              id="admin-username"
              name="username"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="admin-password" className="flex items-center gap-2 text-sm font-medium">
              <KeyRound className="h-4 w-4 text-muted" aria-hidden /> Password
            </label>
            <Input
              id="admin-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="admin-totp" className="flex items-center gap-2 text-sm font-medium">
              <Smartphone className="h-4 w-4 text-muted" aria-hidden /> 6-digit authenticator code
            </label>
            <Input
              id="admin-totp"
              name="totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={12}
              placeholder="123456"
              className="tracking-[0.3em] text-center font-mono text-lg"
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value)}
              required
            />
            <p className="text-xs text-muted">A backup code (8 characters) also works, once.</p>
          </div>

          <Button type="submit" size="lg" className="h-12 w-full rounded-xl text-base" disabled={loading}>
            {loading ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> Verifying…</>
            ) : (
              <><ShieldCheck className="mr-2 h-4 w-4" aria-hidden /> Secure sign in</>
            )}
          </Button>
        </form>

        <div className="mt-6 flex justify-center">
          {has2FA === true && <Badge className="border-brand-success/30 bg-brand-success/10 text-brand-success">2FA active</Badge>}
          {has2FA === false && (
            <Badge className="border-brand-warning/30 bg-brand-warning/10 text-brand-warning">
              2FA not set up —{' '}
              <Link href="/admin/setup" className="ml-1 underline underline-offset-2">finish setup</Link>
            </Badge>
          )}
        </div>
      </Card>
    </div>
  );
}
