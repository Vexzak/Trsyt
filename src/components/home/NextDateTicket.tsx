import { Link } from 'react-router-dom';
import { differenceInCalendarDays, format } from 'date-fns';
import { CalendarPlus, MapPin } from 'lucide-react';
import { useCountdown } from '../../hooks/useCountdown';
import { StorageImage } from '../media/StorageImage';
import { Button } from '../ui/Button';
import { Couple } from '../ui/Mascots';
import type { DateRow, MediaRow } from '../../types';

export type TicketDate = DateRow & { location: { id: string; name: string } | null; media: MediaRow[] };

const TILE = 'rounded-[32px] bg-candy p-4 shadow-lift';

/** Only this part re-renders on the countdown's one-second tick. */
function Countdown({ startsAt }: { startsAt: string }) {
  const cd = useCountdown(startsAt);
  if (!cd) return null;

  let big: string;
  let small: string;
  if (cd.isPast) {
    big = 'Aww';
    small = 'it passed';
  } else if (cd.isToday) {
    big = 'Today';
    small = cd.hours > 0 ? `in ${cd.hours}h ${cd.minutes}m` : cd.minutes > 0 ? `in ${cd.minutes} min` : 'it’s time!';
  } else {
    const days = differenceInCalendarDays(new Date(startsAt), new Date());
    big = String(days);
    small = days === 1 ? 'day to go' : 'days to go';
  }

  return (
    <p className="sticker-text flex min-w-0 flex-col font-serif font-bold leading-none">
      <span className={`tabular-nums text-paper ${big.length > 3 ? 'text-[52px]' : 'text-[88px]'}`}>{big}</span>
      <span className="mt-1 text-[26px] text-sunny">{small}</span>
    </p>
  );
}

export function NextDateTicket({ date, photoPath }: { date: TicketDate; photoPath: string | null }) {
  const starts = new Date(date.starts_at);

  return (
    <Link to={`/calendar/${date.id}`} className="block rounded-[32px] transition-transform active:scale-[0.99]">
      <article className={TILE}>
        {photoPath && (
          <StorageImage
            path={photoPath}
            alt=""
            className="mb-3 aspect-[16/10] w-full -rotate-1 rounded-[24px] border-[6px] border-paper"
          />
        )}
        <div className="flex items-end justify-between gap-2 px-1">
          <Countdown startsAt={date.starts_at} />
          <Couple className="w-[170px] max-w-[52%] shrink-0" />
        </div>
        <div className="mt-3 rounded-[22px] bg-paper px-4 py-3">
          <h2 className="break-words font-serif text-[24px] font-semibold leading-tight text-ink">{date.title}</h2>
          <p className="mt-0.5 text-[15px] font-semibold text-muted">{format(starts, 'EEEE, MMMM d · h:mm a')}</p>
          {date.location && (
            <p className="mt-0.5 flex items-center gap-1 text-[15px] font-semibold text-muted">
              <MapPin className="h-4 w-4 shrink-0 text-wine" />
              <span className="truncate">{date.location.name}</span>
            </p>
          )}
        </div>
      </article>
    </Link>
  );
}

export function NoDateTicket({ onPlan }: { onPlan: () => void }) {
  return (
    <article className={`${TILE} text-center`}>
      <Couple className="mx-auto w-[220px] max-w-full" />
      <div className="mt-3 rounded-[22px] bg-paper px-4 py-4">
        <h2 className="font-serif text-[24px] font-semibold leading-tight text-ink">No date yet!</h2>
        <p className="mx-auto mt-1 max-w-xs text-[15px] text-muted">Give us something to look forward to!</p>
        <Button className="mt-3 w-full" size="lg" onClick={onPlan}>
          <CalendarPlus className="h-5 w-5" /> Plan a date
        </Button>
      </div>
    </article>
  );
}
