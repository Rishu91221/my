/**
 * Work-in-progress limits for the project board (blueprint section 9). Pure.
 * A limit caps how many tasks can sit in one status column. Moves within a column are never refused.
 */

export const WIP_STATUSES = ['todo', 'doing', 'blocked', 'done'] as const;
export type WipStatus = (typeof WIP_STATUSES)[number];

export const MAX_WIP_LIMIT = 200;

export function isWipStatus(value: unknown): value is WipStatus {
  return typeof value === 'string' && (WIP_STATUSES as readonly string[]).includes(value);
}

/** Refuses a move into a full column. A null limit means no limit. */
export function wipCheck(args: { from: string; to: string; countInTarget: number; limit: number | null }): { ok: true } | { ok: false; error: string } {
  if (args.from === args.to || args.limit === null) return { ok: true };
  if (args.countInTarget >= args.limit) {
    return { ok: false, error: `The ${args.to} column is full (limit ${args.limit}). Move a card out first.` };
  }
  return { ok: true };
}

/** How many refused moves the board lists. Clamped so a bad query cannot ask for everything. */
export const BLOCKED_LIST_DEFAULT = 20;
export const BLOCKED_LIST_MAX = 100;
export function blockedListLimit(requested: unknown): number {
  if (typeof requested !== 'number' || !Number.isInteger(requested) || requested < 1) return BLOCKED_LIST_DEFAULT;
  return Math.min(requested, BLOCKED_LIST_MAX);
}

/** Checks a limit change. A max of null removes the limit. */
export function validateWipLimit(input: unknown): { ok: true; value: { status: WipStatus; max: number | null } } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') return { ok: false, error: 'Limit must be an object' };
  const b = input as Record<string, unknown>;
  if (!isWipStatus(b.status)) return { ok: false, error: `Status must be one of ${WIP_STATUSES.join(', ')}` };
  if (b.max === null) return { ok: true, value: { status: b.status, max: null } };
  if (!Number.isInteger(b.max) || (b.max as number) < 1 || (b.max as number) > MAX_WIP_LIMIT) {
    return { ok: false, error: `Limit must be a whole number from 1 to ${MAX_WIP_LIMIT}, or null for no limit` };
  }
  return { ok: true, value: { status: b.status, max: b.max as number } };
}
