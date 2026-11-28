'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';

const CALLBACK = 'onNewsletterTurnstile';
const SUBSCRIBE_URL = '/api/v1/public/marketing/subscribe';

type Status = 'idle' | 'sending' | 'done' | 'error';

/**
 * Newsletter signup. Consent is unticked by default and must be given explicitly.
 * The server re-checks the Turnstile token and the consent flag, so this form is not trusted alone.
 */
export function NewsletterForm() {
  const uid = useId();
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!siteKey) return;
    const w = window as unknown as Record<string, ((t: string) => void) | undefined>;
    w[CALLBACK] = (t: string) => setToken(t);
    if (!document.querySelector('script[data-turnstile]')) {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      s.async = true;
      s.defer = true;
      s.dataset.turnstile = '1';
      document.head.appendChild(s);
    }
    return () => {
      w[CALLBACK] = undefined;
    };
  }, [siteKey]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!siteKey) return fail('Newsletter signup is not available right now. Please try again later.');
    if (!consent) return fail('Please tick the box to subscribe.');
    if (!token) return fail('Please complete the security check.');

    setStatus('sending');
    setMessage('');
    try {
      const res = await fetch(SUBSCRIBE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, consent: true, turnstileToken: token }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { message?: string | string[] } | null;
        const text = Array.isArray(data?.message) ? data?.message[0] : data?.message;
        return fail(text ?? 'We could not subscribe you. Please try again.');
      }
      setStatus('done');
      setMessage('You are subscribed. You can unsubscribe at any time from any email we send.');
      setEmail('');
      setConsent(false);
    } catch {
      fail('Network problem. Please check your connection and try again.');
    }
  }

  function fail(text: string) {
    setStatus('error');
    setMessage(text);
    return undefined;
  }

  return (
    <section aria-labelledby={`${uid}-title`} className="mb-14 rounded-3xl border border-subtle bg-surface/70 p-8 md:p-10">
      <h2 id={`${uid}-title`} className="text-xl font-bold tracking-tight md:text-2xl">Get our engineering notes</h2>
      <p className="mt-2 max-w-xl text-sm text-secondary">One short email a month on what we are building and what we learned.</p>

      <form onSubmit={onSubmit} noValidate className="mt-6 grid gap-4 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <label htmlFor={`${uid}-email`} className="mb-1.5 block text-sm font-medium">Email address</label>
          <input
            id={`${uid}-email`}
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-12 w-full rounded-xl border border-subtle bg-elevated px-4 text-primary placeholder:text-muted focus:border-focus focus:outline-none focus:ring-2 focus:ring-focus/40"
            placeholder="you@company.com"
          />
        </div>

        <Button type="submit" size="md" className="h-12" disabled={status === 'sending'}>
          {status === 'sending' ? 'Subscribing…' : 'Subscribe'}
        </Button>

        <div className="md:col-span-2">
          <label className="flex items-start gap-3 text-sm text-secondary">
            <input
              type="checkbox"
              name="consent"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-subtle text-brand focus:ring-focus"
            />
            <span>
              I agree to receive marketing emails from Nova Horizon. Read our{' '}
              <Link href="/privacy-policy" className="text-link underline underline-offset-2">privacy policy</Link>.
            </span>
          </label>
        </div>

        {siteKey && <div className="cf-turnstile md:col-span-2" data-sitekey={siteKey} data-callback={CALLBACK} data-theme="auto" />}

        <p aria-live="polite" className={`md:col-span-2 text-sm ${status === 'error' ? 'text-brand-danger' : 'text-secondary'}`}>
          {message}
        </p>
      </form>
    </section>
  );
}
