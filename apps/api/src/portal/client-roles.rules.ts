/** Client account roles (blueprint section 8). Pure rules: who may do what on a client account. */

export const CLIENT_ROLES = ['owner', 'member', 'viewer'] as const;
export type ClientRole = (typeof CLIENT_ROLES)[number];

/** message: post in project conversations. approve: milestones and deliverables. commercial: accept or reject quotes. */
export const PERMISSIONS = ['message', 'approve', 'commercial'] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Viewing is open to every role. Changes are granted per role. */
const GRANTS: Record<ClientRole, readonly Permission[]> = {
  owner: ['message', 'approve', 'commercial'],
  member: ['message', 'approve'],
  viewer: [],
};

/** The hardcoded baseline. Tenant overrides in role_permission_grants take precedence (see resolveGrant). */
export function canPerform(role: string, permission: Permission): boolean {
  if (!(CLIENT_ROLES as readonly string[]).includes(role)) return false;
  return GRANTS[role as ClientRole].includes(permission);
}

export function isClientRole(value: unknown): value is ClientRole {
  return typeof value === 'string' && (CLIENT_ROLES as readonly string[]).includes(value);
}

export function isPermission(value: unknown): value is Permission {
  return typeof value === 'string' && (PERMISSIONS as readonly string[]).includes(value);
}

/** Key used for overrides: "role:permission". */
export const grantKey = (role: string, permission: string): string => `${role}:${permission}`;

/**
 * The effective grant: an override for this tenant wins, otherwise the baseline applies.
 * Unknown roles and permissions are always denied.
 */
export function resolveGrant(role: string, permission: Permission, overrides: ReadonlyMap<string, boolean>): boolean {
  if (!isClientRole(role) || !isPermission(permission)) return false;
  const key = grantKey(role, permission);
  if (overrides.has(key)) return overrides.get(key) === true;
  return canPerform(role, permission);
}

/**
 * Permissions the owner role must always keep. Every permission is listed, so an owner can always post, approve
 * and accept quotes. Without this, a grant change could leave the account with no one who can act on it.
 */
export const OWNER_REQUIRED_PERMISSIONS: readonly Permission[] = PERMISSIONS;

/**
 * Lockout guard. Returns a message if setting role:permission to `granted` (null resets it to the baseline) would
 * leave the owner role without a permission it must keep. Returns null when the change is allowed.
 * Pure: it reads the overrides as they would be after the change, and changes nothing.
 */
export function lockoutProblem(
  role: string,
  permission: Permission,
  granted: boolean | null,
  overrides: ReadonlyMap<string, boolean>,
): string | null {
  if (role !== 'owner' || !OWNER_REQUIRED_PERMISSIONS.includes(permission)) return null;
  const next = new Map(overrides);
  const key = grantKey(role, permission);
  if (granted === null) next.delete(key);
  else next.set(key, granted);
  if (resolveGrant(role, permission, next)) return null;
  return `The owner role must keep "${permission}". This change would leave no owner with that permission.`;
}
