import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { Petals } from '../ui/Petals';
import { Couple } from '../ui/Mascots';
import { HeartMark } from '../ui/HeartMark';
import { useAuth } from '../../contexts/AuthContext';
import { initials } from '../../lib/utils';

const KEY = 'tryst-letter-opened';

function openedToday() {
  try {
    return localStorage.getItem(KEY) === format(new Date(), 'yyyy-MM-dd');
  } catch {
    return true;
  }
}

/** A sealed envelope shown on the first visit of each day. */
export function LoveLetter() {
  const { profile, partner } = useAuth();
  const [state, setState] = useState<'sealed' | 'opening' | 'gone'>(() => (openedToday() ? 'gone' : 'sealed'));
  const button = useRef<HTMLButtonElement>(null);
  const timer = useRef<number>();

  const me = profile?.display_name?.split(' ')[0] ?? '';
  const them = partner?.display_name?.split(' ')[0] ?? '';

  useEffect(() => {
    if (state === 'gone') return;
    button.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [state]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (state === 'gone' || !me) return null;

  const open = () => {
    if (state !== 'sealed') return;
    try {
      localStorage.setItem(KEY, format(new Date(), 'yyyy-MM-dd'));
    } catch {
      // Private browsing: the letter simply shows again next time.
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setState('opening');
    timer.current = window.setTimeout(
      () => {
        setState('gone');
        window.scrollTo(0, 0);
      },
      still ? 0 : 2100
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="A letter for you"
      className={`fixed inset-0 z-[90] bg-gradient-to-b from-blush via-ivory to-blush ${state === 'opening' ? 'opening' : ''}`}
    >
      <Petals />
      <button
        ref={button}
        type="button"
        onClick={open}
        onKeyDown={(e) => e.key === 'Escape' && open()}
        className="relative flex h-full w-full flex-col items-center justify-center px-6 focus-visible:outline-none"
      >
        <span className="font-script text-[44px] leading-tight text-wine">For {me}</span>

        <Couple className="mt-3 w-44" />

        <span className="relative isolate mt-16 block aspect-[3/2] w-full max-w-[340px] [perspective:900px]">
          <span className="absolute inset-0 rounded-[14px] bg-rose-300 shadow-lift [z-index:-1]" />
          <span className="envelope-letter absolute inset-x-4 top-3 flex h-[88%] flex-col items-center justify-start rounded-[10px] bg-paper px-4 pt-5 shadow-card">
            <span className="font-serif text-[18px] text-ink">Essak <HeartMark className="h-4 w-4 text-rose-500" /> Ashnairah</span>
            <span className="mt-1 font-script text-[30px] leading-tight text-wine">{them ? `from ${them}` : 'Tryst'}</span>
          </span>
          <span className="envelope-pocket absolute inset-0 rounded-[14px] bg-rose-200 [clip-path:polygon(0_0,50%_56%,100%_0,100%_100%,0_100%)]" />
          <span className="envelope-flap absolute inset-x-0 top-0 h-[62%] rounded-t-[14px] bg-petal [clip-path:polygon(0_0,100%_0,50%_100%)]" />
          <span className="envelope-seal absolute left-1/2 top-[56%] flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-rose-800 font-serif text-[18px] text-paper shadow-soft ring-4 ring-rose-600/40 transition-opacity">
            {initials(me)}
            {them && <span className="px-0.5 text-[13px] text-blush">&amp;</span>}
            {them && initials(them)}
          </span>
        </span>

        <span className="mt-10 rounded-full bg-paper px-6 py-3 text-[15px] font-semibold text-wine shadow-card">
          Tap to open
        </span>
      </button>
    </div>
  );
}
