'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { adminApi, errorMessage } from '@/lib/admin-api';
import { POLL_MS } from '@/lib/communication';
import { Skeleton } from '@/components/ui/Skeleton';

export type Polled<T> = { data: T | null; error: string; loading: boolean; reload: () => void };

/**
 * Loads a GET path and, when `poll` is on, reloads it every 30 seconds. A failed refresh keeps the last good
 * data on screen and sets `error`. Passing a null path loads nothing, which is how a panel waits for its selection.
 */
export function usePolled<T>(path: string | null, poll = true): Polled<T> {
  const [state, setState] = useState<{ data: T | null; error: string; loading: boolean }>({
    data: null,
    error: '',
    loading: path !== null,
  });
  const [tick, setTick] = useState(0);
  const lastPath = useRef<string | null>(path);

  useEffect(() => {
    if (lastPath.current !== path) {
      // A different resource: drop the old data so a previous thread is not shown under a new name.
      lastPath.current = path;
      setState({ data: null, error: '', loading: path !== null });
    }
    if (path === null) return;
    let live = true;
    const run = async () => {
      try {
        const data = await adminApi<T>(path);
        if (live) setState({ data, error: '', loading: false });
      } catch (err) {
        if (live) setState((s) => ({ data: s.data, error: errorMessage(err), loading: false }));
      }
    };
    run();
    const id = poll ? window.setInterval(run, POLL_MS) : undefined;
    return () => {
      live = false;
      if (id !== undefined) window.clearInterval(id);
    };
  }, [path, poll, tick]);

  return { ...state, reload: () => setTick((t) => t + 1) };
}

/** A status line. Errors are announced at once; neutral and success lines are polite. */
export function Notice({ tone, children }: { tone: 'error' | 'ok' | 'info'; children: ReactNode }) {
  const style =
    tone === 'error'
      ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-950/30 dark:text-red-300'
      : tone === 'ok'
        ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-300'
        : 'border-subtle bg-surface text-secondary';
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border p-3 text-sm break-words ${style}`}>
      {children}
    </p>
  );
}

/** Placeholder rows while a list loads. */
export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}

/** Keeps the layout stable at phone width: no sideways scrolling, and long words wrap. */
export const panelClass = 'min-w-0 rounded-3xl border border-subtle bg-surface/60 p-5 sm:p-6';
export const sectionTitle = 'text-lg font-semibold text-primary';
export const fieldClass =
  'h-12 w-full rounded-xl border border-subtle bg-base/70 px-4 text-[15px] text-primary placeholder:text-muted focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15 disabled:opacity-50';
export const areaClass =
  'w-full rounded-xl border border-subtle bg-base/70 px-4 py-3 text-[15px] text-primary placeholder:text-muted focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15 disabled:opacity-50';
export const primaryButton =
  'inline-flex h-11 items-center justify-center rounded-xl bg-brand-gradient px-5 text-[15px] font-semibold text-on-brand disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30';
export const secondaryButton =
  'inline-flex h-10 items-center justify-center rounded-xl border border-subtle bg-base px-4 text-sm font-semibold text-primary hover:border-brand/50 disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/30';
