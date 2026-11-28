/**
 * Board move rules for the project kanban (blueprint section 9). Pure, no React.
 * Mirrors the server's wipCheck in apps/api/src/project-ops/wip.rules.ts so the
 * board can explain a refused move before the request is sent. The server stays
 * the authority: it re-checks every move under a project lock.
 */

export const KANBAN_STATUSES = ['todo', 'doing', 'blocked', 'done'] as const;
export type KanbanStatus = (typeof KANBAN_STATUSES)[number];

export function isKanbanStatus(value: unknown): value is KanbanStatus {
  return typeof value === 'string' && (KANBAN_STATUSES as readonly string[]).includes(value);
}

export type DropCheck = { ok: true } | { ok: false; message: string };

/** Decides whether a card may land in a column. Same-column drops always pass. */
export function dropCheck(args: {
  from: KanbanStatus;
  to: KanbanStatus;
  countInTarget: number;
  limit: number | null;
  targetLabel: string;
}): DropCheck {
  if (args.from === args.to || args.limit === null) return { ok: true };
  if (args.countInTarget >= args.limit) {
    return {
      ok: false,
      message: `${args.targetLabel} is full (limit ${args.limit}). Move a card out first.`,
    };
  }
  return { ok: true };
}

/** Column one step left or right, or null at the edge. Drives the keyboard move buttons. */
export function adjacentStatus(current: KanbanStatus, direction: -1 | 1): KanbanStatus | null {
  const index = KANBAN_STATUSES.indexOf(current) + direction;
  if (index < 0 || index >= KANBAN_STATUSES.length) return null;
  return KANBAN_STATUSES[index];
}

/** Whether a column is at or over its limit (for the header colour). */
export function isOverLimit(count: number, limit: number | null): boolean {
  return limit !== null && count > limit;
}
