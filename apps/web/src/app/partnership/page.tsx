'use client';

import { useCopy } from '@/lib/copy-context';

import { useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';

const PARTNER_TYPES = [
  { value: 'technology', label: 'Technology partner', text: 'Platforms and tools we integrate with, or build on together.' },
  { value: 'agency', label: 'Agency partner', text: 'Agencies that need engineering capacity behind their clients.' },
  { value: 'reseller', label: 'Reseller', text: 'Consultancies that sell our services under their own relationship.' },
  { value: 'referral', label: 'Referral partner', text: 'Advisers and communities who introduce clients we are a good fit for.' },
];

/** Partnership enquiries go through the same lead endpoint as the contact form, tagged so they route separately. */
export default function PartnershipPage() {
  const copy = useCopy();
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
    (window as unknown as { onTurnstileSuccess: (t: string) => void }).onTurnstileSuccess = (token: string) => setTurnstileToken(token);
    return () => {
      document.head.removeChild(script);
    };
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const form = new FormData(e.currentTarget);
    const type = String(form.get('partnerType') ?? '');
    const company = String(form.get('company') ?? '').trim();
    const message = String(form.get('message') ?? '').trim();
    if (!turnstileToken) return setError('Please complete the security check first.');
    if (message.length < 10) return setError('Please describe the partnership in at least 10 characters.');
    setStatus('loading');
    try {
      const res = await fetch('/api/v1/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: String(form.get('name') ?? '').trim(),
          email: String(form.get('email') ?? '').trim(),
          phone: String(form.get('phone') ?? '').trim(),
          message: `Partnership enquiry (${type})${company ? ` from ${company}` : ''}\n\n${message}`,
          source: `partnership:${type}`,
          turnstileToken,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'We could not send your enquiry. Please try again.');
      }
      setStatus('success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      setStatus('idle');
    }
  }

  if (status === 'success') {
    return (
      <div className="container-page py-32 text-center max-w-lg space-y-4">
        <h1 className="text-h2">{copy.t('partnership.thank-you-we-have')}</h1>
        <p className="text-secondary">{copy.t('partnership.a-partnerships-lead-will')}</p>
      </div>
    );
  }

  return (
    <div className="container-page space-y-16 py-24 md:py-28">
      <header className="max-w-3xl space-y-6">
        <Badge>{copy.t('partnership.partnerships')}</Badge>
        <h1 className="text-h1">{copy.t('partnership.build-with-us')}</h1>
        <p className="text-lg text-secondary">
          We work with technology platforms, agencies, resellers and referrers who want to deliver serious digital products
          to their clients, with an engineering team behind them.
        </p>
      </header>

      <section aria-labelledby="types" className="space-y-6">
        <h2 id="types" className="text-h2">{copy.t('partnership.how-we-partner')}</h2>
        <ul className="grid gap-4 md:grid-cols-2">
          {PARTNER_TYPES.map((p) => (
            <li key={p.value}>
              <Card className="h-full space-y-2 p-6">
                <p className="font-semibold text-primary">{p.label}</p>
                <p className="text-sm text-secondary">{p.text}</p>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="form" className="max-w-2xl space-y-6">
        <h2 id="form" className="text-h2">{copy.t('partnership.start-a-partnership-conversation')}</h2>
        {error && <p role="alert" className="rounded-xl border border-brand-danger/40 bg-brand-danger/10 p-4 text-sm text-primary">{error}</p>}
        <form onSubmit={onSubmit} className="space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm font-medium">{copy.t('partnership.your-name')}</span>
              <Input name="name" required minLength={2} maxLength={100} autoComplete="name" />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">{copy.t('partnership.work-email')}</span>
              <Input name="email" type="email" required maxLength={254} autoComplete="email" />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">{copy.t('partnership.phone-number')}</span>
              <Input name="phone" required minLength={10} maxLength={15} autoComplete="tel" />
            </label>
            <label className="block space-y-2">
              <span className="text-sm font-medium">{copy.t('partnership.company')}</span>
              <Input name="company" maxLength={120} autoComplete="organization" />
            </label>
          </div>
          <label className="block space-y-2">
            <span className="text-sm font-medium">{copy.t('partnership.type-of-partnership')}</span>
            <select name="partnerType" required defaultValue="technology" className="h-11 w-full rounded-xl border border-subtle bg-surface px-3 text-primary">
              {PARTNER_TYPES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-medium">{copy.t('partnership.tell-us-about-the')}</span>
            <Textarea name="message" required minLength={10} maxLength={5000} rows={5} />
          </label>
          <div className="cf-turnstile" data-sitekey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY} data-callback="onTurnstileSuccess" />
          <Button type="submit" size="lg" className="w-full" disabled={status === 'loading' || !turnstileToken}>
            {status === 'loading' ? 'Sending…' : 'Send enquiry'}
          </Button>
        </form>
      </section>
    </div>
  );
}
