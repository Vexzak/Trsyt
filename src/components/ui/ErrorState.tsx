import { RotateCw } from 'lucide-react';
import { Button } from './Button';
import { Couple } from './Mascots';

export function ErrorState({ title, onRetry, retrying }: { title: string; onRetry: () => void; retrying?: boolean }) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-card bg-paper px-6 py-8 text-center shadow-card">
      <Couple className="w-36" />
      <h2 className="mt-3 font-serif text-[22px] font-medium text-ink">{title}</h2>
      <p className="mt-1 max-w-xs text-[15px] leading-relaxed text-muted">Check your connection, then try again.</p>
      <Button variant="outline" className="mt-4" onClick={onRetry} loading={retrying}>
        {!retrying && <RotateCw className="h-4 w-4" />} Try again
      </Button>
    </div>
  );
}
