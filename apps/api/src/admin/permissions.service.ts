import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { AuditService } from '../common/audit.service';
import { DB, Db } from '../db/db.module';
import { clientUsers, rolePermissionGrants, users } from '../db/schema';
import { ClientGrantsService } from '../portal/client-grants.service';
import {
  canPerform, ClientRole, CLIENT_ROLES, grantKey, lockoutProblem, Permission, PERMISSIONS, resolveGrant,
} from '../portal/client-roles.rules';

/**
 * Permission matrix (blueprint section 10). Each cell shows the baseline in client-roles.rules.ts, the tenant's
 * override if one exists, and the effective grant that the portal guard enforces.
 *
 * Changing a grant writes an override row, and the audit event is written in the same transaction. Resetting a grant
 * deletes the override, so the baseline applies again. Each person's role is still changed on the client logins page.
 */
@Injectable()
export class PermissionsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly grants: ClientGrantsService,
    private readonly audit: AuditService,
  ) {}

  async matrix(tenantId: string) {
    const overrides = await this.grants.overrides(tenantId);

    const clientCounts = await this.db
      .select({ role: clientUsers.role, n: sql<number>`count(*)::int` })
      .from(clientUsers)
      .where(eq(clientUsers.tenantId, tenantId))
      .groupBy(clientUsers.role);
    const byRole = new Map(clientCounts.map((c) => [c.role, c.n]));
    const [adminCount] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.tenantId, tenantId));

    const roles = CLIENT_ROLES.map((role) => ({
      role,
      accounts: byRole.get(role) ?? 0,
      grants: PERMISSIONS.map((permission) => {
        const key = grantKey(role, permission);
        return {
          permission,
          baseline: canPerform(role, permission),
          override: overrides.has(key) ? overrides.get(key) ?? null : null,
          granted: resolveGrant(role, permission, overrides),
        };
      }),
    }));

    const knownAccounts = roles.reduce((sum, r) => sum + r.accounts, 0);
    const totalAccounts = clientCounts.reduce((sum, c) => sum + c.n, 0);

    return {
      permissions: PERMISSIONS,
      roles,
      viewing: 'Every client role can view its own account. Changes are limited to the permissions above.',
      unassignedAccounts: totalAccounts - knownAccounts,
      staff: { accounts: adminCount?.n ?? 0, note: 'Staff accounts have full admin access, protected by two-step codes and the admin IP allowlist.' },
      changeRoleAt: '/admin/dashboard/client-accounts',
    };
  }

  /**
   * granted: true or false sets an override. null removes it, so the baseline applies again.
   * The change and its audit event are written together, so a change is never made without a record.
   */
  async setGrant(
    actor: string,
    ip: string,
    tenantId: string,
    input: { role: ClientRole; permission: Permission; granted: boolean | null },
  ) {
    const { role, permission, granted } = input;
    const problem = lockoutProblem(role, permission, granted, await this.grants.overrides(tenantId));
    if (problem) throw new BadRequestException(problem);
    await this.db.transaction(async (tx) => {
      if (granted === null) {
        await tx
          .delete(rolePermissionGrants)
          .where(and(eq(rolePermissionGrants.tenantId, tenantId), eq(rolePermissionGrants.role, role), eq(rolePermissionGrants.permission, permission)));
        await this.audit.record(actor, `permission.reset:${role}:${permission}`, ip, tx, undefined, tenantId);
      } else {
        await tx
          .insert(rolePermissionGrants)
          .values({ tenantId, role, permission, granted, updatedBy: actor, updatedAt: new Date() })
          .onConflictDoUpdate({
            target: [rolePermissionGrants.tenantId, rolePermissionGrants.role, rolePermissionGrants.permission],
            set: { granted, updatedBy: actor, updatedAt: new Date() },
          });
        await this.audit.record(actor, `permission.grant:${role}:${permission}:${granted ? 'allow' : 'deny'}`, ip, tx, undefined, tenantId);
      }
    });
    return this.matrix(tenantId);
  }
}
