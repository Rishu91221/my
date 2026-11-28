import { forwardRef, TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'w-full rounded-xl border border-subtle bg-base/70 px-4 py-3 text-[15px] text-primary',
        'placeholder:text-muted transition-colors duration-200',
        'hover:border-strong',
        'focus:border-brand focus:bg-elevated focus:outline-none focus:ring-4 focus:ring-brand/15',
        'min-h-[120px] resize-y',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';
