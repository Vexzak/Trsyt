import { Loader2 } from 'lucide-react';
import { Couple } from './Mascots';
import { cn } from '../../lib/utils';

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-3 py-12 text-muted">
      <Loader2 className={cn('h-6 w-6 animate-spin text-wine', className)} />
      {label && <p className="text-[15px]">{label}</p>}
    </div>
  );
}

export function FullPageLoader({ label = 'Opening your little world…' }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-[100dvh] flex-col items-center justify-center bg-ivory px-6 text-center">
      <div className="mb-4 font-script text-[64px] leading-tight text-wine">Tryst</div>
      <Couple className="floaty w-44" />
      <p className="mt-3 text-[15px] text-muted">{label}</p>
    </div>
  );
}
