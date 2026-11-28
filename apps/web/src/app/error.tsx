'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/components/ui/ErrorState';

/** Route-level error boundary for public pages. Next.js supplies `reset` to retry the segment. */
export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Logged in the browser console only. Production builds strip the message, leaving the digest.
    console.error(error);
  }, [error]);

  return (
    <div className="container-page mx-auto max-w-xl py-32">
      <ErrorState onRetry={reset} reference={error.digest} />
    </div>
  );
}
