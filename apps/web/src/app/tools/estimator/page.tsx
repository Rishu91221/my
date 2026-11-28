'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { TurnstileWidget } from '@/components/forms/TurnstileWidget';

type Options = {
  types: { id: string; label: string; base: number }[];
  features: { id: string; label: string; cost: number }[];
  budgets: { id: string; label: string }[];
  maxFeatures: number;
};
type Preview = {
  total: number;
  budgetFit: 'within' | 'below' | 'above' | null;
  features: { id: string; label: string; cost: number }[];
  type: { label: string; base: number };
  recommendations?: { slug: string; label: string; reason: string }[];
};

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export default function EstimatorPage() {
  const [options, setOptions] = useState<Options | null>(null);
  const [loadError, setLoadError] = useState('');
  const [type, setType] = useState('');
  const [features, setFeatures] = useState<string[]>([]);
  const [budget, setBudget] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewError, setPreviewError] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/v1/estimates/options')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('load failed'))))
      .then((o: Options) => setOptions(o))
      .catch(() => setLoadError('The estimator could not load. Please refresh the page or try again later.'));
  }, []);

  // The total always comes from the server, so the page never shows a number the server would not store.
  useEffect(() => {
    if (!type) return setPreview(null);
    let cancelled = false;
    fetch('/api/v1/estimates/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, features, budget: budget || null }),
    })
      .then(async (r) => {
        if (!r.ok) throw new Error('preview failed');
        return (await r.json()) as Preview;
      })
      .then((p) => { if (!cancelled) { setPreview(p); setPreviewError(''); } })
      .catch(() => { if (!cancelled) setPreviewError('The estimate could not be calculated. Please try again.'); });
    return () => { cancelled = true; };
  }, [type, features, budget]);

  const toggleFeature = (id: string) => {
    setFeatures((current) => {
      if (current.includes(id)) return current.filter((f) => f !== id);
      if (options && current.length >= options.maxFeatures) return current;
      return [...current, id];
    });
  };

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    if (!type) return setError('Choose a project type first.');
    if (!turnstileToken) return setError('Please complete the security check.');
    const form = new FormData(e.currentTarget);
    setStatus('sending');
    try {
      const res = await fetch('/api/v1/estimates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-host': window.location.host },
        body: JSON.stringify({
          type,
          features,
          budget: budget || null,
          name: form.get('name'),
          email: form.get('email'),
          phone: form.get('phone'),
          turnstileToken,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(body.message || 'Your estimate was not saved. Please try again.');
      }
      setStatus('sent');
    } catch (err) {
      setStatus('idle');
      setTurnstileToken(null);
      setError(err instanceof Error ? err.message : 'Your estimate was not saved. Please try again.');
    }
  };

  if (status === 'sent') {
    return (
      <main className="mx-auto max-w-2xl px-6 py-20">
        <Card className="p-8">
          <h1 className="text-2xl font-semibold text-primary">Estimate received</h1>
          <p className="mt-3 text-secondary">
            Your estimate is saved. A member of our team will reply to you with a detailed proposal. This estimate is indicative and is not a quote.
          </p>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-semibold text-primary">Project estimator</h1>
      <p className="mt-3 text-secondary">Choose a project type, the features you need and your budget. The estimate is indicative, not a quote.</p>

      {loadError && <p role="alert" className="mt-8 text-secondary">{loadError}</p>}

      {options && (
        <div className="mt-10 grid gap-10 md:grid-cols-[1fr_280px]">
          <form onSubmit={onSubmit} className="space-y-8" noValidate>
            <fieldset>
              <legend className="font-medium text-primary">Project type</legend>
              <div className="mt-3 space-y-2">
                {options.types.map((t) => (
                  <label key={t.id} className="flex items-center gap-3 text-sm text-primary">
                    <input type="radio" name="type" value={t.id} checked={type === t.id} onChange={() => setType(t.id)} />
                    {t.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="font-medium text-primary">Features (up to {options.maxFeatures})</legend>
              <div className="mt-3 space-y-2">
                {options.features.map((f) => (
                  <label key={f.id} className="flex items-center gap-3 text-sm text-primary">
                    <input type="checkbox" checked={features.includes(f.id)} onChange={() => toggleFeature(f.id)} />
                    {f.label} ({inr(f.cost)})
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="font-medium text-primary">Budget (optional)</legend>
              <div className="mt-3 space-y-2">
                {options.budgets.map((b) => (
                  <label key={b.id} className="flex items-center gap-3 text-sm text-primary">
                    <input type="radio" name="budget" value={b.id} checked={budget === b.id} onChange={() => setBudget(b.id)} />
                    {b.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm text-primary">Name<Input name="name" required minLength={2} autoComplete="name" className="mt-1" /></label>
              <label className="block text-sm text-primary">Email<Input name="email" type="email" required autoComplete="email" className="mt-1" /></label>
              <label className="block text-sm text-primary">Phone<Input name="phone" type="tel" required minLength={10} autoComplete="tel" className="mt-1" /></label>
            </div>

            <TurnstileWidget onToken={setTurnstileToken} />

            {error && <p role="alert" className="text-sm text-primary">{error}</p>}

            <Button type="submit" disabled={status === 'sending' || !type}>
              {status === 'sending' ? 'Saving…' : 'Save my estimate'}
            </Button>
          </form>

          <aside aria-live="polite">
            <Card className="p-6">
              <h2 className="text-sm font-medium uppercase tracking-wide text-secondary">Estimated total</h2>
              {!type && <p className="mt-3 text-sm text-secondary">Choose a project type to see an estimate.</p>}
              {previewError && <p role="alert" className="mt-3 text-sm text-primary">{previewError}</p>}
              {preview && (
                <>
                  <p className="mt-2 text-3xl font-semibold text-primary">{inr(preview.total)}</p>
                  <ul className="mt-4 space-y-1 text-sm text-secondary">
                    <li>{preview.type.label}: {inr(preview.type.base)}</li>
                    {preview.features.map((f) => <li key={f.id}>{f.label}: {inr(f.cost)}</li>)}
                  </ul>
                  {preview.budgetFit && (
                    <p className="mt-4 text-sm text-primary">
                      {preview.budgetFit === 'within' && 'This estimate is within your chosen budget.'}
                      {preview.budgetFit === 'below' && 'This estimate is below your chosen budget.'}
                      {preview.budgetFit === 'above' && 'This estimate is above your chosen budget.'}
                    </p>
                  )}
                  {preview.recommendations && preview.recommendations.length > 0 && (
                    <div className="mt-5 border-t border-border pt-4">
                      <h3 className="text-sm font-medium text-primary">Services that fit this project</h3>
                      <ul className="mt-2 space-y-2 text-sm text-secondary">
                        {preview.recommendations.map((r) => (
                          <li key={r.slug}>
                            <a href={`/services/${r.slug}`} className="font-medium text-primary underline-offset-4 hover:underline">{r.label}</a>
                            <span className="block text-xs">{r.reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <p className="mt-4 text-xs text-secondary">Indicative only, not a quote.</p>
                </>
              )}
            </Card>
          </aside>
        </div>
      )}
    </main>
  );
}
