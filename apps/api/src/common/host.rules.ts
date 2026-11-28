/**
 * Public host resolution (blueprint sections 22, 28, 29). Pure: no I/O.
 * The tenant for a public request is looked up from its hostname. Anything that is not a plain hostname is refused.
 */

/** Lower-cased hostname without port or trailing dot, or null when the value is not a plain hostname. */
export function normalizeHost(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  // A forwarded header can list several hosts. The first one is the one the visitor typed.
  let host = raw.split(',')[0].trim().toLowerCase();
  if (host.startsWith('[')) return null; // IPv6 literals never map to a tenant
  const colon = host.lastIndexOf(':');
  if (colon !== -1) host = host.slice(0, colon);
  if (host.endsWith('.')) host = host.slice(0, -1);
  if (!/^[a-z0-9.-]{1,253}$/.test(host)) return null;
  return host;
}
