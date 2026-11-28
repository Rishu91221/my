import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Shown when a list or result set is empty. Explains why and says what to do next. */
export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center justify-center rounded-3xl border border-dashed border-subtle bg-surface/60 px-6 py-12 text-center',
        className,
      )}
    >
      {icon && <div className="mb-4 text-muted" aria-hidden="true">{icon}</div>}
      <h2 className="text-lg font-semibold text-primary">{title}</h2>
      {description && <p className="mt-2 max-w-md text-sm text-secondary">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
