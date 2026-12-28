import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { NotificationBell } from './NotificationBell';
import { cn } from '../../lib/utils';

export function PageHeader({
  title,
  subtitle,
  backTo,
  right,
  stacked = false,
  className
}: {
  title: string;
  subtitle?: string;
  backTo?: string;
  right?: ReactNode;
  /** On phones, put the actions on their own row so a long title has room. */
  stacked?: boolean;
  className?: string;
}) {
  return (
    <header
      className={cn(
        'mb-6 flex justify-between gap-3',
        stacked ? 'flex-col-reverse sm:flex-row sm:items-start' : 'items-start',
        className
      )}
    >
      <div className="flex min-w-0 items-start gap-1">
        {backTo && (
          <Link
            to={backTo}
            className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink transition hover:bg-beige"
            aria-label="Go back"
          >
            <ChevronLeft className="h-6 w-6" />
          </Link>
        )}
        <div className="min-w-0">
          <h1 className="break-words font-serif text-[30px] font-medium leading-[1.15] text-wine md:text-[42px]">{title}</h1>
          {subtitle && <p className="mt-1 text-[15px] text-muted">{subtitle}</p>}
        </div>
      </div>
      <div className={cn('flex shrink-0 items-center gap-2', stacked && 'justify-end')}>
        {right}
        <NotificationBell />
      </div>
    </header>
  );
}
