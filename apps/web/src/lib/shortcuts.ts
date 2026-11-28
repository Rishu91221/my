/**
 * Keyboard shortcuts for the admin dashboard (blueprint section 25). Pure: no DOM, so it is testable.
 * "G" then a letter goes to a section. "?" shows the list. Ctrl or Cmd K opens the page finder (already built).
 */

export const SEQUENCE_TIMEOUT_MS = 1200;

export const NAV_KEYS: Record<string, { label: string; href: string }> = {
  h: { label: 'Dashboard', href: '/admin/dashboard' },
  a: { label: 'Analytics', href: '/admin/dashboard/analytics' },
  c: { label: 'CRM', href: '/admin/dashboard/crm' },
  s: { label: 'Sales', href: '/admin/dashboard/sales' },
  p: { label: 'Projects', href: '/admin/dashboard/projects' },
  t: { label: 'Team', href: '/admin/dashboard/team' },
  u: { label: 'Support', href: '/admin/dashboard/support' },
  m: { label: 'Communication', href: '/admin/dashboard/communication' },
  f: { label: 'Performance', href: '/admin/dashboard/performance' },
  x: { label: 'Security', href: '/admin/dashboard/security' },
};

export type ShortcutState = { prefix: 'g' | null; at: number };
export type ShortcutAction = { type: 'navigate'; href: string } | { type: 'help' } | null;

export const INITIAL_STATE: ShortcutState = { prefix: null, at: 0 };

/** One key press. Returns the next state and what, if anything, the key should do. */
export function step(state: ShortcutState, key: string, now: number): { state: ShortcutState; action: ShortcutAction } {
  if (key === '?') return { state: INITIAL_STATE, action: { type: 'help' } };
  if (state.prefix === 'g' && now - state.at <= SEQUENCE_TIMEOUT_MS) {
    const target = NAV_KEYS[key];
    return { state: INITIAL_STATE, action: target ? { type: 'navigate', href: target.href } : null };
  }
  if (key === 'g') return { state: { prefix: 'g', at: now }, action: null };
  return { state: INITIAL_STATE, action: null };
}

/** Shortcuts must not fire while someone is typing. */
export function isTypingTarget(el: { tagName?: string; isContentEditable?: boolean } | null | undefined): boolean {
  if (!el) return false;
  const tag = (el.tagName ?? '').toUpperCase();
  return el.isContentEditable === true || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export const SHORTCUT_HELP: { keys: string; label: string }[] = [
  { keys: 'Ctrl K or Cmd K', label: 'Open the page finder' },
  { keys: 'G then H', label: 'Dashboard' },
  { keys: 'G then A', label: 'Analytics' },
  { keys: 'G then C', label: 'CRM' },
  { keys: 'G then S', label: 'Sales' },
  { keys: 'G then P', label: 'Projects' },
  { keys: 'G then T', label: 'Team' },
  { keys: 'G then U', label: 'Support' },
  { keys: 'G then M', label: 'Communication' },
  { keys: 'G then F', label: 'Performance' },
  { keys: 'G then X', label: 'Security' },
  { keys: '?', label: 'Show or hide this list' },
  { keys: 'Escape', label: 'Close this list or a notice' },
];
