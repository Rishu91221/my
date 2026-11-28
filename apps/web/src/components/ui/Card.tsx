import * as React from 'react';
import { cn } from '@/lib/utils';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Lift on hover and light up the border. Use for clickable tiles. */
  interactive?: boolean;
}

export const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, interactive = false, ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        'relative rounded-3xl border border-subtle bg-elevated/85 p-6 shadow-sm backdrop-blur-sm',
        'transition-all duration-300 ease-out',
        interactive &&
          'hover:-translate-y-1 hover:border-brand/30 hover:shadow-lg hover:shadow-brand/10',
        className,
      )}
      {...props}
    />
  ),
);
Card.displayName = 'Card';
