'use client';

import { useEffect, useState } from 'react';
import { loadTurnstileScript, resetTurnstile, TURNSTILE_SITE_KEY } from '@/lib/turnstile';

/**
 * Lets a visitor save their enquiry with consent, so they can finish it later. One reminder is sent after a day, and the
 * reminder carries a link that withdraws and erases the draft (blueprint section 5: abandoned enquiry recovery with consent).
 * It reads the fields from the form it sits in, and never submits that form.
 */
export function SaveEnquiryForLater() {
  const [consent, setConsent] = useState(false);
  const [human, setHuman] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [message, setMessage] = useState('');

  useEffect(() => {
    loadTurnstileScript();
    (window as unknown as { onDraftTurnstile: (t: string) => void }).onDraftTurnstile = (t: string) => setHuman(t);
  }, []);

  async function save() {
    const form = (document.querySelector('form') as HTMLFormElement | null);
    if (!form) return;
    const data = new FormData(form);
    const body = {
      name: String(data.get('name') ?? ''),
      email: String(data.get('email') ?? ''),
      message: String(data.get('message') ?? data.get('details') ?? ''),
      consent,
      turnstileToken: human,
    };
    setState('saving');
    setMessage('');
    try {
      const res = await fetch('/api/v1/public/enquiry-drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) throw new Error(payload.message || 'We could not save your enquiry.');
      setState('saved');
      setMessage('Saved. We will send one reminder in a day. You can withdraw and erase it at any time from that email.');
    } catch (e) {
      setState('error');
      setMessage(e instanceof Error ? e.message : 'We could not save your enquiry.');
    } finally {
      setHuman(null);
      resetTurnstile();
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-subtle bg-surface p-4">
      <label className="flex items-start gap-3 text-sm text-secondary">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
        <span>Save my enquiry so I can finish it later. Send me one reminder. I can withdraw and erase it at any time.</span>
      </label>
      {TURNSTILE_SITE_KEY && <div className="cf-turnstile" data-sitekey={TURNSTILE_SITE_KEY} data-callback="onDraftTurnstile" />}
      <button
        type="button"
        onClick={save}
        disabled={!consent || !human || state === 'saving' || state === 'saved'}
        className="rounded-xl border border-brand/40 px-4 py-2 text-sm font-semibold text-brand disabled:opacity-50"
      >
        {state === 'saving' ? 'Saving…' : 'Save my enquiry for later'}
      </button>
      {message && <p role={state === 'error' ? 'alert' : 'status'} className="text-sm text-secondary">{message}</p>}
    </div>
  );
}
