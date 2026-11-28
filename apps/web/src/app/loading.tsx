import { Skeleton } from '@/components/ui/Skeleton';

/** Route-level loading state. Shown while a public page streams in. */
export default function Loading() {
  return (
    <div role="status" aria-busy="true" className="container-page py-24">
      <span className="sr-only">Loading</span>
      <Skeleton className="mb-6 h-10 w-2/3 max-w-xl" />
      <Skeleton className="mb-3 h-5 w-full max-w-2xl" />
      <Skeleton className="mb-10 h-5 w-5/6 max-w-xl" />
      <div className="grid gap-6 md:grid-cols-3">
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
    </div>
  );
}
