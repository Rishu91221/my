'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Copy, Check, AlertTriangle, ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';

type SetupResult = { secret: string; otpauthUrl: string; backupCodes: string[] };

export default function AdminSetup() {
  const [username, setUsername] = useState('');
  const [setupKey, setSetupKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<SetupResult | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function handleSetup(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/v1/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), setupKey }),
      });
      const data = (await res.json().catch(() => ({}))) as any;
      if (!res.ok) {
        setError(data.message || data.error || 'Setup failed');
      } else {
        setResult(data as SetupResult);
      }
    } catch {
      setError('Network error. Please try again.');
    }
    setLoading(false);
  }

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* clipboard unavailable: the value is still visible on screen */
    }
  }

  return (
    <div className="container-page flex min-h-[calc(100vh-5rem)] items-start justify-center py-16">
      <Card className="w-full max-w-xl p-8 md:p-10 shadow-lg">
        <Link href="/admin" className="mb-6 inline-flex items-center gap-2 text-sm text-muted hover:text-primary">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to sign in
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">Set up two-factor login</h1>
        <p className="mt-2 text-sm text-muted">
          Run once per admin account. The user must already exist (see scripts/hash-password.mjs).
        </p>

        {!result && (
          <form onSubmit={handleSetup} className="mt-8 space-y-5">
            <div className="space-y-2">
              <label htmlFor="setup-username" className="text-sm font-medium">Username</label>
              <Input id="setup-username" value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <label htmlFor="setup-key" className="text-sm font-medium">Setup key</label>
              <Input id="setup-key" type="password" value={setupKey} onChange={(e) => setSetupKey(e.target.value)} required />
            </div>
            {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
            <Button type="submit" size="lg" className="h-12 w-full rounded-xl" disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : 'Generate authenticator secret'}
            </Button>
          </form>
        )}

        {result && (
          <div className="mt-8 space-y-6">
            <div className="flex items-start gap-3 rounded-xl border border-brand-warning/30 bg-brand-warning/10 p-4 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-brand-warning" aria-hidden />
              <p>This is shown once. Save the secret and backup codes now, then leave this page.</p>
            </div>

            <div className="space-y-2">
              <div className="text-sm font-medium">1. Add to your authenticator app (manual entry)</div>
              <div className="flex items-center gap-2">
                <code className="flex-1 break-all rounded-xl border border-subtle bg-surface px-4 py-3 font-mono text-sm">{result.secret}</code>
                <Button variant="secondary" size="sm" onClick={() => copy(result.secret, 'secret')} aria-label="Copy secret">
                  {copied === 'secret' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
              <p className="text-xs text-muted">Account: Nova Horizon · 6 digits · 30 seconds · SHA-1</p>
            </div>

            <div className="space-y-2">
              <div className="text-sm font-medium">2. Backup codes (each works once)</div>
              <div className="grid grid-cols-2 gap-2 font-mono text-sm">
                {result.backupCodes.map((code) => (
                  <div key={code} className="rounded-lg border border-subtle bg-surface px-3 py-2 text-center tracking-widest">{code}</div>
                ))}
              </div>
              <Button variant="secondary" size="sm" onClick={() => copy(result.backupCodes.join('\n'), 'codes')}>
                {copied === 'codes' ? 'Copied' : 'Copy all codes'}
              </Button>
            </div>

            <Link href="/admin" className="block">
              <Button size="lg" className="h-12 w-full rounded-xl">Continue to sign in</Button>
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
}
