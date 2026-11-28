import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DB, Db } from '../db/db.module';
import { rolePermissionGrants } from '../db/schema';
import { Permission, resolveGrant } from './client-roles.rules';

/**
 * Effective client-role grants for a tenant: the tenant's overrides from role_permission_grants, falling back to the
 * baseline in client-roles.rules.ts. Both the portal guard and the admin matrix read from here, so they agree.
 */
@Injectable()
export class ClientGrantsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  /** "role:permission" -> granted, for one tenant. Throws on a database error; callers decide what that means. */
  async overrides(tenantId: string): Promise<Map<string, boolean>> {
    const rows = await this.db
      .select({ role: rolePermissionGrants.role, permission: rolePermissionGrants.permission, granted: rolePermissionGrants.granted })
      .from(rolePermissionGrants)
      .where(eq(rolePermissionGrants.tenantId, tenantId));
    return new Map(rows.map((r) => [`${r.role}:${r.permission}`, r.granted]));
  }

  /**
   * Fail-closed. If the lookup fails, the answer is no, so a database fault can never widen access.
   */
  async can(role: string, permission: Permission, tenantId: string): Promise<boolean> {
    try {
      return resolveGrant(role, permission, await this.overrides(tenantId));
    } catch {
      return false;
    }
  }
}
