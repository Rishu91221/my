import { forwardRef, InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'h-12 w-full rounded-xl border border-subtle bg-base/70 px-4 text-[15px] text-primary',
        'placeholder:text-muted transition-colors duration-200',
        'hover:border-strong',
        'focus:border-brand focus:bg-elevated focus:outline-none focus:ring-4 focus:ring-brand/15',
        'disabled:opacity-50',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';
