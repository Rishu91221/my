/**
 * Motion library (blueprint section 1: motion and animation guidelines, micro-interactions).
 *
 * Pure values and helpers only, so this file can be imported from server and client code.
 * The durations and easings mirror the CSS tokens in `src/app/globals.css` (`--duration-*`,
 * `--ease-*`). Change both together. Components that animate with JavaScript must call
 * `useReducedMotion()` (see `use-reduced-motion.ts`) and skip or shorten the motion when it is true.
 */

export const DURATION_MS = {
  fast: 140,
  base: 240,
  slow: 420,
} as const;

/** Matches `--ease-standard` in globals.css. Use for entrances and most movement. */
export const EASE_STANDARD = [0.22, 1, 0.36, 1] as const;

/** Matches `--ease-spring` in globals.css. Use sparingly, for small confirmations only. */
export const EASE_SPRING = [0.34, 1.56, 0.64, 1] as const;

/** Stagger between siblings. Capped so long lists never make the user wait. */
export const STAGGER = {
  step: 60,
  max: 600,
} as const;

/** Delay in ms for item `index` in a staggered group. Never exceeds `STAGGER.max`. */
export function staggerDelay(index: number, step: number = STAGGER.step, max: number = STAGGER.max): number {
  if (!Number.isFinite(index) || index < 0) return 0;
  return Math.min(Math.floor(index) * step, max);
}

/** Query string used by both the hook and any CSS media query. */
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Duration to use for a transition, given the user's motion preference.
 * With reduced motion, the duration collapses to 0 so the end state is shown at once.
 */
export function motionDuration(ms: number, reduced: boolean): number {
  return reduced ? 0 : ms;
}

/** CSS cubic-bezier() string for the standard easing, for the Web Animations API. */
export function standardEasingCss(): string {
  return `cubic-bezier(${EASE_STANDARD.join(',')})`;
}
