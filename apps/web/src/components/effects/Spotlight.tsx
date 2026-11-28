'use client';

import { type HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

/**
 * A card with a soft light that follows the cursor. Degrades to a plain card
 * on touch devices, where there is no hover.
 */
export function Spotlight({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-3xl border border-subtle bg-elevated text-primary shadow-sm',
        'transition-[border-color,box-shadow,transform] duration-500 ease-out',
        'hover:border-brand/40 hover:shadow-lg hover:shadow-brand/10 hover:-translate-y-1',
        className,
      )}
      {...props}
    >
      <div className="relative h-full">{children}</div>
    </div>
  );
}
