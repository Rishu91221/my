'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { TurnstileWidget } from '@/components/forms/TurnstileWidget';

type Options = { services: string[]; timelines: { value: string; label: string }[]; maxServices: number };

/** Turns a catalogue slug such as "ai-agents" into "Ai agents" for the checkbox label. */
function labelFor(slug: string): string {
  const words = slug.replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export default function ProposalPage() {
  const [options, setOptions] = useState<Options | null>(null);
  const [loadError, setLoadError] = useState('');
  const [services, setServices] = useState<string[]>([]);
  const [timeline, setTimeline] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/v1/leads/proposal/options')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('load failed'))))
      .then((o: Options) => setOptions(o))
      .catch(() => setLoadError('The proposal form could not load. Please refresh the page or try again later.'));
  }, []);

  const toggleService = (slug: string) => {
    setServices((current) => {
      if (current.includes(slug)) return current.filter((s) => s !== slug);
      if (options && current.length >= options.maxServices) return current;
      return [...current, slug];
    });
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    if (services.length === 0) return setError('Choose at least one service.');
    if (!timeline) return setError('Choose a timeline.');
    if (!turnstileToken) return setError('Please complete the security check.');

    const form = new FormData(e.currentTarget);
    setStatus('sending');
    try {
      const res = await fetch('/api/v1/leads/proposal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-host': window.location.host },
        body: JSON.stringify({
          name: form.get('name'),
          email: form.get('email'),
          phone: form.get('phone'),
          budget: form.get('budget') || undefined,
          message: form.get('message'),
          services,
          timeline,
          turnstileToken,
          utm: undefined,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(body.message || 'The request was not sent. Please try again.');
      }
      setStatus('sent');
    } catch (err) {
      setStatus('failed');
      setError(err instanceof Error ? err.message : 'The request was not sent. Please try again.');
      setTurnstileToken(null);
    }
  };

  if (status === 'sent') {
    return (
      <main className="mx-auto max-w-2xl px-6 py-20">
        <Card className="p-8">
          <h1 className="text-2xl font-semibold text-primary">Request received</h1>
          <p className="mt-3 text-secondary">Thank you. A member of our team will reply within two working days.</p>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-3xl font-semibold text-primary">Request a proposal</h1>
      <p className="mt-3 text-secondary">Choose the services you need and a rough timeline. We will reply with a written proposal.</p>

      {loadError && <p role="alert" className="mt-8 text-secondary">{loadError}</p>}

      {options && (
        <form onSubmit={onSubmit} className="mt-10 space-y-8" noValidate>
          <fieldset>
            <legend className="font-medium text-primary">Services (up to {options.maxServices})</legend>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {options.services.map((slug) => (
                <label key={slug} className="flex items-center gap-3 text-sm text-primary">
                  <input type="checkbox" checked={services.includes(slug)} onChange={() => toggleService(slug)} />
                  {labelFor(slug)}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="font-medium text-primary">Timeline</legend>
            <div className="mt-3 space-y-2">
              {options.timelines.map((t) => (
                <label key={t.value} className="flex items-center gap-3 text-sm text-primary">
                  <input type="radio" name="timeline" value={t.value} checked={timeline === t.value} onChange={() => setTimeline(t.value)} />
                  {t.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-primary">Name<Input name="name" required minLength={2} autoComplete="name" className="mt-1" /></label>
            <label className="block text-sm text-primary">Email<Input name="email" type="email" required autoComplete="email" className="mt-1" /></label>
            <label className="block text-sm text-primary">Phone<Input name="phone" type="tel" required minLength={10} autoComplete="tel" className="mt-1" /></label>
            <label className="block text-sm text-primary">Budget (optional)<Input name="budget" className="mt-1" /></label>
          </div>

          <label className="block text-sm text-primary">
            Tell us about the project
            <Textarea name="message" required minLength={10} rows={5} className="mt-1" />
          </label>

          <TurnstileWidget onToken={setTurnstileToken} />

          {error && <p role="alert" className="text-sm text-primary">{error}</p>}

          <Button type="submit" disabled={status === 'sending'}>
            {status === 'sending' ? 'Sending…' : 'Send request'}
          </Button>
        </form>
      )}
    </main>
  );
}
