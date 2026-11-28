'use client';

import { useCopy } from '@/lib/copy-context';

import { useState, type FormEvent } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { TurnstileWidget } from '@/components/forms/TurnstileWidget';


type State = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent'; reference: string } | { kind: 'error'; message: string };

export default function FeedbackPage() {
  const copy = useCopy();
  const [type, setType] = useState<'bug' | 'feature'>('bug');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<State>({ kind: 'idle' });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return setState({ kind: 'error', message: 'Please complete the verification check.' });
    setState({ kind: 'sending' });
    try {
      const res = await fetch('/api/v1/public/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, title, details, email: email || undefined, turnstileToken: token }),
      });
      const data = (await res.json().catch(() => ({}))) as { reference?: string; message?: string | string[] };
      if (!res.ok) {
        const message = Array.isArray(data.message) ? data.message.join(', ') : data.message;
        throw new Error(message || 'We could not send your report. Please try again.');
      }
      setState({ kind: 'sent', reference: data.reference ?? '' });
      setTitle('');
      setDetails('');
      setToken(null);
    } catch (err) {
      setToken(null);
      setState({ kind: 'error', message: err instanceof Error ? err.message : 'Something went wrong.' });
    }
  };

  return (
    <main id="main-content" tabIndex={-1} className="container-page py-16 max-w-2xl space-y-6">
      <h1 className="text-4xl font-semibold text-primary">{copy.t('feedback.report-a-bug-or')}</h1>
      <p className="text-secondary">{copy.t('feedback.tell-us-what-happened')}</p>

      {state.kind === 'sent' ? (
        <Card role="status" className="space-y-2">
          <p className="text-lg font-semibold text-primary">{copy.t('feedback.thank-you-your-report')}</p>
          <p className="text-secondary">Reference: <span className="font-mono">{state.reference}</span></p>
          <Button variant="secondary" onClick={() => setState({ kind: 'idle' })}>{copy.t('feedback.send-another-report')}</Button>
        </Card>
      ) : (
        <Card>
          <form onSubmit={submit} className="space-y-5" noValidate>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-primary">{copy.t('feedback.what-is-this-about')}</legend>
              <div className="flex gap-3">
                {(['bug', 'feature'] as const).map((t) => (
                  <label key={t} className={`cursor-pointer rounded-xl border px-4 py-2 ${type === t ? 'border-brand bg-brand/10 text-primary' : 'border-subtle text-secondary'}`}>
                    <input type="radio" name="type" value={t} checked={type === t} onChange={() => setType(t)} className="sr-only" />
                    {t === 'bug' ? 'Bug' : 'Feature request'}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="space-y-2">
              <label htmlFor="fb-title" className="text-sm font-medium text-primary">{copy.t('feedback.short-title')}</label>
              <Input id="fb-title" value={title} onChange={(e) => setTitle(e.target.value)} minLength={5} maxLength={120} required />
            </div>
            <div className="space-y-2">
              <label htmlFor="fb-details" className="text-sm font-medium text-primary">{copy.t('feedback.details')}</label>
              <Textarea id="fb-details" rows={6} value={details} onChange={(e) => setDetails(e.target.value)} minLength={10} maxLength={4000} required />
              <p className="text-xs text-secondary">{copy.t('feedback.for-a-bug-include')}</p>
            </div>
            <div className="space-y-2">
              <label htmlFor="fb-email" className="text-sm font-medium text-primary">{copy.t('feedback.your-email-optional')}</label>
              <Input id="fb-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} autoComplete="email" />
            </div>
            <TurnstileWidget onToken={setToken} />
            {state.kind === 'error' && <p role="alert" className="text-sm text-red-600">{state.message}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={state.kind === 'sending' || !token}>
              {state.kind === 'sending' ? 'Sending…' : 'Send report'}
            </Button>
          </form>
        </Card>
      )}
    </main>
  );
}
