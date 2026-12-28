import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'sage';
type Size = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

const variants: Record<Variant, string> = {
  primary: 'bg-rose-600 text-paper shadow-soft hover:bg-rose-700 active:translate-y-[3px] active:shadow-none',
  secondary: 'bg-blush text-wine hover:bg-rose-200 active:bg-rose-200',
  outline: 'border border-sand bg-paper text-ink hover:bg-cream',
  ghost: 'text-charcoal-light hover:bg-beige',
  danger: 'bg-brick text-paper hover:brightness-90',
  sage: 'bg-sage-600 text-paper hover:bg-sage-700'
};

// Every size keeps a 44px touch target.
const sizes: Record<Size, string> = {
  sm: 'min-h-11 px-4 text-sm gap-1.5',
  md: 'min-h-11 px-5 text-[15px] gap-2',
  lg: 'min-h-[52px] px-6 text-base gap-2',
  icon: 'h-11 w-11 p-0'
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'primary', size = 'md', loading = false, disabled, children, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex select-none items-center justify-center rounded-full font-serif font-semibold transition duration-150 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98]',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
});
