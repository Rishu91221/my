'use client';

import { useEffect, useState } from 'react';
import { loadTurnstileScript, resetTurnstile, TURNSTILE_SITE_KEY } from '@/lib/turnstile';

type Turn = { role: 'user' | 'assistant'; content: string };

/**
 * The AI project consultant (blueprint section 5). Answers come from the configured model, with the same guardrails the
 * server applies: a bot check on each message, a rate limit, and output sanitising. When no model is configured the visitor
 * is told so and offered a consultation instead.
 */
export function AiConsultantChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [human, setHuman] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadTurnstileScript();
    (window as unknown as { onAiTurnstile: (t: string) => void }).onAiTurnstile = (t: string) => setHuman(t);
  }, []);

  async function send() {
    const message = input.trim();
    if (!message || busy) return;
    if (!human) return setError('Please complete the security check before sending.');
    setBusy(true);
    setError('');
    try {
      const history = turns.slice(-6);
      const res = await fetch('/api/v1/public/ai/consultant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ turnstileToken: human, message, history }),
      });
      const data = (await res.json().catch(() => ({}))) as { available?: boolean; reply?: string | null; message?: string };
      if (!res.ok) throw new Error(data.message || 'The consultant could not answer. Please try again.');
      setTurns([...turns, { role: 'user', content: message }, { role: 'assistant', content: data.reply ?? data.message ?? '' }]);
      setInput('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The consultant could not answer.');
    } finally {
      setBusy(false);
      setHuman(null);
      resetTurnstile();
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-subtle bg-elevated p-6">
      <div aria-live="polite" className="max-h-96 space-y-3 overflow-y-auto">
        {turns.length === 0 && <p className="text-sm text-muted">Describe your project and what you need. The consultant will suggest a starting point.</p>}
        {turns.map((t, i) => (
          <p key={i} className={`rounded-xl px-4 py-3 text-sm ${t.role === 'user' ? 'ml-10 bg-brand/10 text-primary' : 'mr-10 bg-surface text-secondary'}`}>
            {t.content}
          </p>
        ))}
      </div>
      <label className="block space-y-2">
        <span className="sr-only">Your question</span>
        <textarea value={input} onChange={(e) => setInput(e.target.value)} maxLength={1000} rows={3} className="w-full rounded-xl border border-subtle bg-surface p-3 text-primary" placeholder="Describe your project in a few sentences" />
      </label>
      {TURNSTILE_SITE_KEY && <div className="cf-turnstile" data-sitekey={TURNSTILE_SITE_KEY} data-callback="onAiTurnstile" />}
      {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
      <button type="button" onClick={send} disabled={busy || !input.trim() || !human} className="rounded-xl bg-brand-gradient px-5 py-3 font-semibold text-on-brand disabled:opacity-50">
        {busy ? 'Thinking…' : 'Ask the consultant'}
      </button>
    </div>
  );
}
