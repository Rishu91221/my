'use client';

import { useCopy } from '@/lib/copy-context';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { buildSlots, groupByDay, validateBookingForm, type BookingSlot } from '@/lib/booking';

// Turnstile calls this global function with a token when the visitor passes the check.
const CALLBACK = 'onBookingTurnstile';
const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js';

declare global {
  interface Window {
    onBookingTurnstile?: (token: string) => void;
    turnstile?: { reset: (widget?: string) => void };
  }
}

type Values = { name: string; email: string; phone: string; topic: string };
const EMPTY: Values = { name: '', email: '', phone: '', topic: '' };

export default function BookConsultationPage() {
  const copy = useCopy();
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const [slots, setSlots] = useState<BookingSlot[]>([]);
  const [dayKey, setDayKey] = useState<string | null>(null);
  const [chosen, setChosen] = useState<BookingSlot | null>(null);
  const [values, setValues] = useState<Values>(EMPTY);
  const [token, setToken] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<BookingSlot | null>(null);

  // Slots depend on the visitor's clock, so they are built after mount, not during render.
  useEffect(() => {
    setSlots(buildSlots(new Date()));
  }, []);

  useEffect(() => {
    if (!siteKey) return;
    window.onBookingTurnstile = (t: string) => setToken(t);
    if (!document.querySelector(`script[src="${TURNSTILE_SRC}"]`)) {
      const s = document.createElement('script');
      s.src = TURNSTILE_SRC;
      s.async = true;
      document.head.appendChild(s);
    }
    return () => {
      delete window.onBookingTurnstile;
    };
  }, [siteKey]);

  const days = useMemo(() => groupByDay(slots), [slots]);
  const daySlots = days.find((d) => d.dateKey === dayKey)?.slots ?? [];

  const resetCheck = () => {
    setToken(null);
    window.turnstile?.reset();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!chosen) return setError('Choose a day and a time first.');
    const problem = validateBookingForm(values);
    if (problem) return setError(problem);
    if (!token) return setError('Please complete the security check below the form.');

    setSending(true);
    try {
      const res = await fetch('/api/v1/public/consultations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          name: values.name.trim(),
          email: values.email.trim(),
          phone: values.phone.trim(),
          topic: values.topic.trim(),
          startsAt: chosen.startsAt,
          turnstileToken: token,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string | string[] };
      if (!res.ok) {
        // A taken slot is removed from the choice so the visitor picks another one.
        if (res.status === 409) setChosen(null);
        const message = Array.isArray(data.message) ? data.message.join(', ') : data.message;
        throw new Error(message || 'We could not book that time. Please try again.');
      }
      setDone(chosen);
      setValues(EMPTY);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      // Turnstile tokens can be used only once, so every attempt needs a fresh check.
      resetCheck();
      setSending(false);
    }
  };

  if (done) {
    return (
      <main className="container mx-auto max-w-2xl px-4 py-16">
        <Card className="space-y-4 p-8 text-center">
          <h1 className="text-3xl font-bold text-primary">{copy.t('book.request-received')}</h1>
          <p className="text-secondary">
            Thank you. We have a request for {done.dayLabel} at {done.time} India time and will confirm the slot with you shortly.
          </p>
          <Link href="/" className="inline-block text-brand underline">{copy.t('book.back-to-the-homepage')}</Link>
        </Card>
      </main>
    );
  }

  return (
    <main className="container mx-auto max-w-3xl space-y-10 px-4 py-12 md:py-16">
      <header className="space-y-3">
        <h1 className="text-4xl font-bold tracking-tight text-primary">{copy.t('book.book-a-consultation')}</h1>
        <p className="text-secondary">
          A 30-minute conversation about your project. Slots run Monday to Friday, 10:00 to 18:00 India time, and need at least four hours&apos; notice.
        </p>
      </header>

      <section aria-labelledby="pick-day" className="space-y-3">
        <h2 id="pick-day" className="text-xl font-semibold text-primary">1. Choose a day</h2>
        {slots.length === 0 ? (
          <p className="text-secondary">Loading available times…</p>
        ) : days.length === 0 ? (
          <p className="text-secondary">{copy.t('book.no-slots-are-free')}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {days.map((d) => (
              <button
                key={d.dateKey}
                type="button"
                aria-pressed={dayKey === d.dateKey}
                onClick={() => {
                  setDayKey(d.dateKey);
                  setChosen(null);
                }}
                className={`rounded-xl border px-4 py-2 text-sm font-medium ${dayKey === d.dateKey ? 'border-brand bg-brand text-white' : 'border-subtle bg-surface text-primary hover:border-brand/50'}`}
              >
                {d.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {dayKey && (
        <section aria-labelledby="pick-time" className="space-y-3">
          <h2 id="pick-time" className="text-xl font-semibold text-primary">2. Choose a time (India time)</h2>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {daySlots.map((s) => (
              <button
                key={s.startsAt}
                type="button"
                aria-pressed={chosen?.startsAt === s.startsAt}
                onClick={() => setChosen(s)}
                className={`rounded-xl border px-3 py-2 text-sm font-medium ${chosen?.startsAt === s.startsAt ? 'border-brand bg-brand text-white' : 'border-subtle bg-surface text-primary hover:border-brand/50'}`}
              >
                {s.time}
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="details" className="space-y-4">
        <h2 id="details" className="text-xl font-semibold text-primary">3. Your details</h2>
        {chosen && <p className="text-sm text-secondary">Selected: {chosen.dayLabel} at {chosen.time} India time.</p>}
        <form onSubmit={submit} className="grid gap-4 md:grid-cols-2" noValidate>
          <div className="space-y-1">
            <label htmlFor="b-name" className="text-sm font-medium text-primary">{copy.t('book.full-name')}</label>
            <Input id="b-name" autoComplete="name" value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <label htmlFor="b-email" className="text-sm font-medium text-primary">{copy.t('book.email')}</label>
            <Input id="b-email" type="email" autoComplete="email" value={values.email} onChange={(e) => setValues({ ...values, email: e.target.value })} required />
          </div>
          <div className="space-y-1">
            <label htmlFor="b-phone" className="text-sm font-medium text-primary">{copy.t('book.phone')}</label>
            <Input id="b-phone" type="tel" autoComplete="tel" value={values.phone} onChange={(e) => setValues({ ...values, phone: e.target.value })} required />
          </div>
          <div className="space-y-1 md:col-span-2">
            <label htmlFor="b-topic" className="text-sm font-medium text-primary">{copy.t('book.what-would-you-like')}</label>
            <Textarea id="b-topic" value={values.topic} onChange={(e) => setValues({ ...values, topic: e.target.value })} required />
          </div>

          {siteKey ? (
            <div className="cf-turnstile md:col-span-2" data-sitekey={siteKey} data-callback={CALLBACK} data-theme="auto" />
          ) : (
            <p className="md:col-span-2 text-sm text-secondary">{copy.t('book.the-security-check-is')}</p>
          )}

          {error && <p role="alert" className="md:col-span-2 text-sm text-brand-danger">{error}</p>}

          <div className="md:col-span-2">
            <Button type="submit" size="lg" className="w-full" disabled={sending || !chosen || !token || !siteKey}>
              {sending ? 'Sending…' : 'Request this slot'}
            </Button>
          </div>
        </form>
      </section>
    </main>
  );
}
