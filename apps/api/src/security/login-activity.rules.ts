/**
 * Login activity (blueprint section 22). Pure: no I/O.
 * Login events already reach the audit trail under these action names (auth/auth.service.ts). This view reads
 * them back, so nothing is stored twice.
 */
export const LOGIN_ACTIONS = ['Login Success', 'Login Failed', 'Logout'] as const;

/** Page size for the login view: 1 to 200, default 50. Anything that is not a whole number gets the default. */
export function clampLoginLimit(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isInteger(n)) return 50;
  return Math.min(Math.max(n, 1), 200);
}
