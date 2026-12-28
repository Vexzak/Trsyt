import type { ReactNode } from 'react';
import { Petals } from '../ui/Petals';
import { Couple } from '../ui/Mascots';

export function AuthLayout({ tagline, children }: { tagline: ReactNode; children: ReactNode }) {
  return (
    <div className="glow relative flex min-h-[100dvh] flex-col items-center justify-center bg-ivory px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))]">
      <Petals />
      <div className="relative w-full max-w-sm">
        <div className="mb-6 text-center">
          <Couple className="mx-auto w-48" />
          <p className="font-serif text-[60px] font-bold leading-[1.1] text-wine">Tryst</p>
          <p className="mt-1 font-serif text-[19px] text-charcoal-light">{tagline}</p>
        </div>
        <div className="rounded-b-sheet rounded-t-sheet bg-paper px-6 pb-7 pt-8 [&_h1]:text-center [&_h1+p]:text-center shadow-lift">{children}</div>
      </div>
    </div>
  );
}
