'use client';

import { useEffect, useId, useRef } from 'react';

/**
 * Cloudflare Turnstile for public forms. Loads the script once, and reports the token through onToken.
 * Reset the token to null when the form is sent, because each token works only once.
 * The server verifies the token again. This widget is never the only check.
 */
export function TurnstileWidget({ onToken }: { onToken: (token: string | null) => void }) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const id = useId().replace(/:/g, '');
  const callback = `turnstile_${id}`;
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  useEffect(() => {
    if (!siteKey) return;
    (window as unknown as Record<string, unknown>)[callback] = (token: string) => onTokenRef.current(token);
    (window as unknown as Record<string, unknown>)[`${callback}_expired`] = () => onTokenRef.current(null);
    if (!document.querySelector('script[data-turnstile]')) {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      s.async = true;
      s.dataset.turnstile = 'true';
      document.head.appendChild(s);
    }
    return () => {
      delete (window as unknown as Record<string, unknown>)[callback];
      delete (window as unknown as Record<string, unknown>)[`${callback}_expired`];
    };
  }, [siteKey, callback]);

  if (!siteKey) {
    return <p className="text-sm text-secondary">The verification check is not configured. Please try again later.</p>;
  }
  return <div className="cf-turnstile" data-sitekey={siteKey} data-callback={callback} data-expired-callback={`${callback}_expired`} />;
}
