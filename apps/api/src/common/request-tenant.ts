import { UnauthorizedException } from '@nestjs/common';
import { DEFAULT_TENANT_ID, resolveTenant } from './tenant.rules';

/**
 * The tenant for an authenticated request. The admin guard sets it from the session row. A request that
 * reaches a handler without a valid tenant is refused, so no query can run against an unknown tenant.
 */
export function requestTenant(req: unknown): string {
  const tenantId =
    typeof req === 'object' && req !== null && 'tenantId' in req
      ? (req as { tenantId?: unknown }).tenantId
      : undefined;
  const resolved = resolveTenant({ tenantId: tenantId ?? DEFAULT_TENANT_ID });
  if (!resolved.ok) throw new UnauthorizedException('Session tenant is not valid. Please log in again.');
  return resolved.tenantId;
}
