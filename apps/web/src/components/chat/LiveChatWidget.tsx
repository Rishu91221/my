'use client';

import { useEffect, useRef, useState } from 'react';
import { loadTurnstileScript, resetTurnstile, TURNSTILE_SITE_KEY } from '@/lib/turnstile';

type Msg = { id: number; author: 'visitor' | 'agent'; body: string };
const TOKEN_KEY = 'nh_chat_token';
const POLL_MS = 4000;

/**
 * Live chat (blueprint section 5). A visitor starts a conversation after a bot check, and the team replies from the admin
 * inbox. Replies are fetched every few seconds, so there is no persistent connection to hold open.
 */
export function LiveChatWidget() {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [lastId, setLastId] = useState(0);
  const [ended, setEnded] = useState(false);
  const [teamAvailable, setTeamAvailable] = useState<boolean | null>(null);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [human, setHuman] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setToken(sessionStorage.getItem(TOKEN_KEY));
    loadTurnstileScript();
    (window as unknown as { onChatTurnstile: (t: string) => void }).onChatTurnstile = (t: string) => setHuman(t);
  }, []);

  // A returning visitor's conversation is picked up where it left off.
  useEffect(() => {
    if (!token) return;
    let stop = false;
    const poll = async () => {
      try {
        const res = await fetch(`/api/v1/public/chat/sessions/${token}/messages?after=${lastId}`, { cache: 'no-store' });
        if (!res.ok) {
          if (res.status === 404) {
            sessionStorage.removeItem(TOKEN_KEY);
            setToken(null);
          }
          return;
        }
        const data = (await res.json()) as { status: string; messages: { id: number; author: 'visitor' | 'agent'; body: string }[] };
        if (stop) return;
        if (data.messages.length > 0) {
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m.id));
            return [...prev, ...data.messages.filter((m) => !seen.has(m.id))];
          });
          setLastId(data.messages[data.messages.length - 1].id);
        }
        setEnded(data.status === 'closed');
      } catch {
        /* a dropped poll is retried on the next tick */
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), POLL_MS);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [token, lastId]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  async function startChat() {
    setError('');
    if (!human) return setError('Please complete the security check first.');
    try {
      const res = await fetch('/api/v1/public/chat/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ turnstileToken: human }),
      });
      const data = (await res.json().catch(() => ({}))) as { token?: string; teamAvailable?: boolean; message?: string };
      if (!res.ok || !data.token) throw new Error(data.message || 'We could not start the chat. Please try again.');
      sessionStorage.setItem(TOKEN_KEY, data.token);
      setToken(data.token);
      setTeamAvailable(!!data.teamAvailable);
      setHuman(null);
      resetTurnstile();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    }
  }

  async function send() {
    if (!token || !input.trim() || sending) return;
    setSending(true);
    setError('');
    try {
      const res = await fetch(`/api/v1/public/chat/sessions/${token}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: input }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) throw new Error(data.message || 'That message was not sent.');
      setInput('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That message was not sent.');
    } finally {
      setSending(false);
    }
  }

  function newChat() {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setMessages([]);
    setLastId(0);
    setEnded(false);
    setHuman(null);
  }

  return (
    <div className="fixed bottom-4 right-4 z-[70] flex flex-col items-end gap-3">
      {open && (
        <section aria-label="Live chat" className="flex h-[480px] w-[340px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-subtle bg-elevated shadow-xl">
          <header className="flex items-center justify-between border-b border-subtle px-4 py-3">
            <p className="font-semibold text-primary">Chat with Nova Horizon</p>
            <button type="button" onClick={() => setOpen(false)} className="text-sm text-muted hover:text-primary">Close</button>
          </header>

          {!token ? (
            <div className="flex flex-1 flex-col gap-4 p-4">
              <p className="text-sm text-secondary">Ask us anything about a project. Please complete the check to start.</p>
              {TURNSTILE_SITE_KEY && (
                <div className="cf-turnstile" data-sitekey={TURNSTILE_SITE_KEY} data-callback="onChatTurnstile" />
              )}
              {error && <p role="alert" className="text-sm text-brand-danger">{error}</p>}
              <button type="button" onClick={startChat} disabled={!human} className="rounded-xl bg-brand-gradient px-4 py-2 font-semibold text-on-brand disabled:opacity-50">
                Start chat
              </button>
            </div>
          ) : (
            <>
              {teamAvailable === false && (
                <p className="bg-surface px-4 py-2 text-xs text-secondary">
                  The team replies Monday to Friday, 10:00 to 18:00 IST. Leave a message and we will answer when we are back.
                </p>
              )}
              <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
                {messages.length === 0 && <p className="text-sm text-muted">Say hello. We will reply here.</p>}
                {messages.map((m) => (
                  <div key={m.id} className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.author === 'visitor' ? 'ml-auto bg-brand/10 text-primary' : 'bg-surface text-primary'}`}>
                    {m.body}
                  </div>
                ))}
              </div>
              {error && <p role="alert" className="px-4 text-xs text-brand-danger">{error}</p>}
              {ended ? (
                <div className="space-y-2 border-t border-subtle p-4">
                  <p className="text-sm text-secondary">This chat has ended.</p>
                  <button type="button" onClick={newChat} className="text-sm font-semibold text-link hover:underline">Start a new chat</button>
                </div>
              ) : (
                <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="flex gap-2 border-t border-subtle p-3">
                  <label className="sr-only" htmlFor="chat-input">Message</label>
                  <input id="chat-input" value={input} onChange={(e) => setInput(e.target.value)} maxLength={2000} placeholder="Type a message" className="h-10 flex-1 rounded-xl border border-subtle bg-surface px-3 text-sm text-primary" />
                  <button type="submit" disabled={sending || !input.trim()} className="rounded-xl bg-brand-gradient px-4 text-sm font-semibold text-on-brand disabled:opacity-50">Send</button>
                </form>
              )}
            </>
          )}
        </section>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="rounded-full bg-brand-gradient px-5 py-3 font-semibold text-on-brand shadow-lg"
      >
        {open ? 'Hide chat' : 'Chat with us'}
      </button>
    </div>
  );
}
