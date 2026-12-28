import { useEffect, useMemo, useState } from 'react';
import { differenceInCalendarDays, isSameDay, isTomorrow } from 'date-fns';

export interface Countdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isPast: boolean;
  isToday: boolean;
  isTomorrow: boolean;
  label: string;
}

function compute(target: Date): Countdown {
  const now = new Date();
  const diff = target.getTime() - now.getTime();
  const isToday = isSameDay(target, now);
  const tomorrow = isTomorrow(target);

  if (diff <= 0) {
    if (isToday) {
      return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: false, isToday: true, isTomorrow: false, label: "It's today" };
    }
    return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true, isToday: false, isTomorrow: false, label: 'This date has passed' };
  }

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const calendarDays = differenceInCalendarDays(target, now);

  let label: string;
  if (isToday) label = "It's today";
  else if (tomorrow || calendarDays === 1) label = 'Tomorrow is our little adventure.';
  else if (days === 1) label = '1 day until our date.';
  else label = `${days} days until our date.`;

  return { days, hours, minutes, seconds, isPast: false, isToday, isTomorrow: tomorrow, label };
}

/** Live countdown to a target timestamp, updating every second. */
export function useCountdown(targetIso: string | null | undefined): Countdown | null {
  const target = useMemo(() => (targetIso ? new Date(targetIso) : null), [targetIso]);
  const [state, setState] = useState<Countdown | null>(() => (target ? compute(target) : null));

  useEffect(() => {
    if (!target || Number.isNaN(target.getTime())) {
      setState(null);
      return;
    }
    setState(compute(target));
    const id = window.setInterval(() => setState(compute(target)), 1000);
    return () => window.clearInterval(id);
  }, [target]);

  return state;
}
