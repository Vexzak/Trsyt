import { cn, initials } from '../../lib/utils';

export function Avatar({
  name,
  size = 'md',
  className
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-blush font-serif font-medium text-wine ring-2 ring-paper',
        size === 'sm' && 'h-8 w-8 text-[13px]',
        size === 'md' && 'h-10 w-10 text-[15px]',
        size === 'lg' && 'h-14 w-14 text-lg',
        className
      )}
      aria-hidden="true"
    >
      {initials(name || '?')}
    </span>
  );
}
