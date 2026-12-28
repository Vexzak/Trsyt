import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Couple } from './Mascots';
import { cn } from '../../lib/utils';

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-card bg-paper px-6 py-9 shadow-card text-center', className)}>
      <div className="relative mb-3">
        <Couple className="w-40" />
        <span className="absolute -right-1 bottom-0 flex h-10 w-10 items-center justify-center rounded-full bg-candy text-paper shadow-soft">
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <h3 className="font-serif text-[22px] font-medium text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-xs text-[15px] leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
