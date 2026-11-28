'use client';

import Link from 'next/link';
import { Button } from './Button';

/**
 * Shown when a page or request fails. It never shows the raw error message to the visitor,
 * because server errors can contain internal detail. The reference is for support only.
 */
export function ErrorState({
  onRetry,
  reference,
}: {
  onRetry?: () => void;
  reference?: string;
}) {
  return (
    <div role="alert" className="rounded-3xl border border-brand-danger/30 bg-brand-danger/5 p-8 text-center">
      <h2 className="text-xl font-semibold text-primary">Something went wrong</h2>
      <p className="mt-2 text-sm text-secondary">
        The page could not be loaded. Try again, or contact us if it keeps happening.
      </p>
      {reference && <p className="mt-3 font-mono text-xs text-muted">Reference: {reference}</p>}
      <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
        {onRetry && (
          <Button onClick={onRetry} size="md">
            Try again
          </Button>
        )}
        <Link href="/contact">
          <Button variant="secondary" size="md">Contact us</Button>
        </Link>
      </div>
    </div>
  );
}
