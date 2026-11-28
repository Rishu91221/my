/**
 * The site this web deployment serves, sent to the API as x-forwarded-host so public content comes from the right tenant.
 * Set SITE_PUBLIC_HOST once per deployment (for example www.novahorizon.example). It is read from the environment, not
 * from the request, so public pages stay static and cacheable. Reading request headers here would make every page dynamic.
 */
let warned = false;

export function publicHostHeader(): Record<string, string> {
  const host = (process.env.SITE_PUBLIC_HOST ?? '').trim();
  if (!host) {
    if (!warned && process.env.NODE_ENV === 'production') {
      console.warn('SITE_PUBLIC_HOST is not set. Public content will fall back to the static files.');
      warned = true;
    }
    return {};
  }
  return { 'x-forwarded-host': host };
}
