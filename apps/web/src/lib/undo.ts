/**
 * Undo window for reversible actions (blueprint section 25). Pure rules: the stack holds labels and
 * expiry times only. The functions to run the undo are kept by the provider, not here.
 *
 * Undo is offered only where the reversal is safe to repeat without a fresh 2FA code: removing or
 * restoring a saved view. Actions that change money, access or published content are never offered.
 */

export const UNDO_WINDOW_MS = 8000;
export const MAX_UNDO = 5;

export type UndoEntry = { id: number; label: string; expiresAt: number };

export function liveEntries(stack: UndoEntry[], now: number): UndoEntry[] {
  return stack.filter((e) => e.expiresAt > now);
}

export function pushEntry(stack: UndoEntry[], id: number, label: string, now: number): UndoEntry[] {
  return [...liveEntries(stack, now), { id, label, expiresAt: now + UNDO_WINDOW_MS }].slice(-MAX_UNDO);
}

/** The most recent entry still inside its window, which is the one Undo reverses. */
export function latestEntry(stack: UndoEntry[], now: number): UndoEntry | undefined {
  const live = liveEntries(stack, now);
  return live[live.length - 1];
}

export function removeEntry(stack: UndoEntry[], id: number): UndoEntry[] {
  return stack.filter((e) => e.id !== id);
}
