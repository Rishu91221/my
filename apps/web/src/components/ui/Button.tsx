import * as React from 'react';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'secondary' | 'ghost' | 'outline' | 'danger';
type Size = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

const variants: Record<Variant, string> = {
  primary:
    'bg-brand-gradient text-on-brand shadow-md shadow-brand/25 ring-1 ring-inset ring-white/20 hover:shadow-glow hover:-translate-y-0.5 active:translate-y-0',
  secondary:
    'glass border border-subtle text-primary shadow-sm hover:border-brand/50 hover:-translate-y-0.5 active:translate-y-0',
  ghost: 'text-primary hover:bg-surface',
  outline: 'border border-brand/40 text-brand hover:bg-brand/5 hover:border-brand',
  danger: 'bg-brand-danger-fill text-white shadow-md shadow-brand-danger/20 hover:opacity-90',
};

const sizes: Record<Size, string> = {
  sm: 'h-9 px-4 text-sm gap-1.5',
  md: 'h-11 px-6 text-[15px] gap-2',
  lg: 'h-[52px] px-8 text-base gap-2',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center whitespace-nowrap rounded-xl font-semibold tracking-tight',
          'transition-all duration-200 ease-out select-none',
          'disabled:opacity-50 disabled:pointer-events-none',
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
