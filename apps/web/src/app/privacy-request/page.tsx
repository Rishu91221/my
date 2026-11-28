'use client';

import { useCopy } from '@/lib/copy-context';

import { useState, type FormEvent } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { TurnstileWidget } from '@/components/forms/TurnstileWidget';

export default function PrivacyRequestPage() {
  const copy = useCopy();
  const [kind, setKind] = useState<'export' | 'erase'>('export');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!token) return setError('Please complete the verification check.');
    setSending(true);
    try {
      const res = await fetch('/api/v1/public/privacy/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, email, turnstileToken: token }),
      });
      if (res.status === 429) throw new Error('Too many requests. Please try again later.');
      if (!res.ok && res.status !== 202) throw new Error('We could not record your request. Please try again.');
      setSent(true);
    } catch (err) {
      setToken(null);
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSending(false);
    }
  };

  return (
    <main id="main-content" tabIndex={-1} className="container-page py-16 max-w-2xl space-y-6">
      <h1 className="text-4xl font-semibold text-primary">{copy.t('privacy-request.your-personal-data')}</h1>
      <p className="text-secondary">
        You can ask for a copy of the personal data we hold about you, or ask us to erase it. Invoices and payments are kept as tax
        records, and we keep a record of your consent choices. We reply by email within 30 days.
      </p>

      {sent ? (
        <Card role="status">
          <p className="text-lg font-semibold text-primary">{copy.t('privacy-request.request-received')}</p>
          <p className="text-secondary">{copy.t('privacy-request.if-we-hold-data')}</p>
        </Card>
      ) : (
        <Card>
          <form onSubmit={submit} className="space-y-5" noValidate>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-primary">{copy.t('privacy-request.what-would-you-like')}</legend>
              <div className="flex flex-wrap gap-3">
                <label className={`cursor-pointer rounded-xl border px-4 py-2 ${kind === 'export' ? 'border-brand bg-brand/10 text-primary' : 'border-subtle text-secondary'}`}>
                  <input type="radio" name="kind" value="export" checked={kind === 'export'} onChange={() => setKind('export')} className="sr-only" />
                  A copy of my data
                </label>
                <label className={`cursor-pointer rounded-xl border px-4 py-2 ${kind === 'erase' ? 'border-brand bg-brand/10 text-primary' : 'border-subtle text-secondary'}`}>
                  <input type="radio" name="kind" value="erase" checked={kind === 'erase'} onChange={() => setKind('erase')} className="sr-only" />
                  Erase my data
                </label>
              </div>
            </fieldset>
            <div className="space-y-2">
              <label htmlFor="pr-email" className="text-sm font-medium text-primary">{copy.t('privacy-request.email-address')}</label>
              <Input id="pr-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} autoComplete="email" required />
            </div>
            <TurnstileWidget onToken={setToken} />
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={sending || !token}>
              {sending ? 'Sending…' : 'Send request'}
            </Button>
          </form>
        </Card>
      )}
    </main>
  );
}
