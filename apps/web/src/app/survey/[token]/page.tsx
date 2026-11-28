'use client';

import { useCopy } from '@/lib/copy-context';

import { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Textarea';
import { errorMessage } from '@/lib/admin-api';

/** Customer satisfaction survey. Single use: the token is shown once to staff and stops working after an answer. */
export default function SurveyPage({ params }: { params: { token: string } }) {
  const copy = useCopy();
  const { token } = params;
  const [score, setScore] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (score === null) return;
    setBusy(true);
    setError('');
    try {
      // The public survey endpoint sits outside /admin, so this call does not need a session.
      await fetch(`/api/v1/support/survey/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ score, comment: comment.trim() || undefined }),
      }).then(async (res) => {
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { message?: string };
          throw new Error(data.message || 'We could not record your answer.');
        }
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : errorMessage(err));
    }
    setBusy(false);
  }

  if (done) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <Card className="max-w-md p-8 text-center">
          <h1 className="text-xl font-semibold text-primary">{copy.t('survey.thank-you')}</h1>
          <p className="mt-2 text-secondary">{copy.t('survey.your-feedback-helps-us')}</p>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-lg space-y-6 p-8">
        <div>
          <h1 className="text-xl font-semibold text-primary">{copy.t('survey.how-did-we-do')}</h1>
          <p className="mt-1 text-sm text-secondary">{copy.t('survey.rate-how-well-your')}</p>
        </div>

        <fieldset className="flex justify-between gap-2" aria-label={copy.t('survey.rating')}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setScore(n)}
              aria-pressed={score === n}
              className={`h-12 flex-1 rounded-xl border text-lg font-semibold transition-colors ${score === n ? 'border-brand bg-brand text-on-brand' : 'border-subtle text-primary hover:border-strong'}`}
            >
              {n}
            </button>
          ))}
        </fieldset>

        <Textarea aria-label={copy.t('survey.comments-optional')} placeholder={copy.t('survey.anything-we-should-know')} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />

        {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}

        <Button className="w-full" onClick={submit} disabled={score === null || busy}>{copy.t('survey.send-feedback')}</Button>
      </Card>
    </main>
  );
}
