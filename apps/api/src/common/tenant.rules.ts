/**
 * Tenant resolution (blueprint sections 22, 28 and 29). Pure: no I/O and no framework imports.
 *
 * The tenant comes from the authenticated session and never from the request body or a query string.
 * Sessions created before tenancy existed have no tenant and are placed in the default tenant. A session
 * that is missing entirely is refused.
 */

export const DEFAULT_TENANT_ID = 'default';
const TENANT_ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,47}$/;

export function isValidTenantId(value: unknown): value is string {
  return typeof value === 'string' && TENANT_ID_PATTERN.test(value);
}

export type TenantResolution = { ok: true; tenantId: string } | { ok: false; error: string };

export function resolveTenant(session: { tenantId?: unknown } | null | undefined): TenantResolution {
  if (!session || typeof session !== 'object') return { ok: false, error: 'No authenticated session' };
  if (session.tenantId === undefined || session.tenantId === null) {
    return { ok: true, tenantId: DEFAULT_TENANT_ID };
  }
  if (!isValidTenantId(session.tenantId)) return { ok: false, error: 'Session has an invalid tenant' };
  return { ok: true, tenantId: session.tenantId };
}

/** True only when both sides are valid and identical. Used before any cross-record write. */
export function sameTenant(a: unknown, b: unknown): boolean {
  return isValidTenantId(a) && isValidTenantId(b) && a === b;
}
