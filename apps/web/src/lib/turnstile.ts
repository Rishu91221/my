/**
 * Cloudflare Turnstile helpers (blueprint section 22: bot protection on public forms). The script loads once per page; each
 * widget reports its token through a named global callback, and the token is single-use, so the widget is reset after use.
 */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

export function loadTurnstileScript(): void {
  if (typeof document === 'undefined') return;
  if (document.querySelector('script[data-turnstile="1"]')) return;
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
  s.async = true;
  s.defer = true;
  s.dataset.turnstile = '1';
  document.head.appendChild(s);
}

export function resetTurnstile(): void {
  (window as unknown as { turnstile?: { reset: () => void } }).turnstile?.reset();
}
