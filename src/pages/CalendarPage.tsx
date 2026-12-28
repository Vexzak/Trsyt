import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths
} from 'date-fns';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import { DATE_STATUS_CHOICES, DATE_STATUS_META, cn, dateStatusColor } from '../lib/utils';
import type { DateRow, LocationRow } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Spinner } from '../components/ui/Spinner';
import { DateForm } from '../components/dates/DateForm';

export default function CalendarPage() {
  const navigate = useNavigate();
  const { coupleId, user, profile } = useAuth();
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [dates, setDates] = useState<DateRow[]>([]);
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [defaultDate, setDefaultDate] = useState<Date | null>(null);

  const load = useCallback(async () => {
    if (!coupleId) return;
    const [datesRes, locRes] = await Promise.all([
      supabase.from('dates').select('*').eq('couple_id', coupleId).order('starts_at', { ascending: true }),
      supabase.from('locations').select('*').eq('couple_id', coupleId).order('name', { ascending: true })
    ]);
    setDates((datesRes.data as DateRow[] | null) ?? []);
    setLocations((locRes.data as LocationRow[] | null) ?? []);
    setLoading(false);
  }, [coupleId]);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtime('dates', coupleId, load);
  useRealtime('locations', coupleId, load);

  const locationName = useMemo(() => {
    const map: Record<string, string> = {};
    for (const l of locations) map[l.id] = l.name;
    return map;
  }, [locations]);

  const days = useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(month), { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [month]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, DateRow[]>();
    for (const d of dates) {
      const key = format(new Date(d.starts_at), 'yyyy-MM-dd');
      const list = map.get(key) || [];
      list.push(d);
      map.set(key, list);
    }
    return map;
  }, [dates]);

  const monthDates = useMemo(
    () => dates.filter((d) => isSameMonth(new Date(d.starts_at), month)),
    [dates, month]
  );

  const openAdd = (day?: Date) => {
    setDefaultDate(day ?? new Date());
    setAddOpen(true);
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Our Calendar"
        subtitle="Every moment we're looking forward to"
        right={
          <Button size="sm" onClick={() => openAdd()} className="h-10" aria-label="New date">
            <Plus className="h-4 w-4" /> <span className="hidden sm:inline">New date</span>
          </Button>
        }
      />

      <div className="rounded-[28px] border border-beige bg-white/80 p-3 shadow-card sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMonth((m) => subMonths(m, 1))}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-beige/70 text-charcoal-light transition hover:bg-beige"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setMonth((m) => addMonths(m, 1))}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-beige/70 text-charcoal-light transition hover:bg-beige"
              aria-label="Next month"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
          <h2 className="whitespace-nowrap font-serif text-[19px] font-semibold text-wine sm:text-3xl">{format(month, 'MMMM yyyy')}</h2>
          <button
            type="button"
            onClick={() => setMonth(startOfMonth(new Date()))}
            className="min-h-11 rounded-full border border-beige bg-cream px-4 text-sm font-medium text-charcoal-light transition hover:bg-beige"
          >
            Today
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1 pb-1.5 text-center text-[11px] font-medium uppercase tracking-wide text-charcoal-muted">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="py-1">
              <span className="hidden sm:inline">{d}</span>
              <span className="sm:hidden">{d[0]}</span>
            </div>
          ))}
        </div>

        {loading ? (
          <Spinner label="Opening our calendar…" />
        ) : (
          <div className="grid grid-cols-7 gap-1">
            {days.map((day) => {
              const key = format(day, 'yyyy-MM-dd');
              const dayEvents = eventsByDay.get(key) ?? [];
              const inMonth = isSameMonth(day, month);
              const today = isToday(day);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => openAdd(day)}
                  className={cn(
                    'group flex min-h-[68px] min-w-0 flex-col rounded-2xl border p-1 text-left transition sm:min-h-[104px] sm:p-2',
                    inMonth ? 'border-blush bg-paper hover:border-petal' : 'border-transparent bg-cream/40 opacity-55',
                    today && 'border-rose-300 bg-rose-50/60'
                  )}
                >
                  <span
                    className={cn(
                      'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-medium',
                      today ? 'bg-rose-500 text-white' : inMonth ? 'text-charcoal' : 'text-charcoal-muted'
                    )}
                  >
                    {format(day, 'd')}
                  </span>
                  <span className="mt-1 flex w-full flex-col gap-1">
                    {dayEvents.slice(0, 2).map((ev) => (
                      <span
                        key={ev.id}
                        role="link"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/calendar/${ev.id}`);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.stopPropagation();
                            navigate(`/calendar/${ev.id}`);
                          }
                        }}
                        className="flex w-full items-center gap-1 truncate rounded-full bg-cream px-1.5 py-0.5 text-[10px] font-medium text-charcoal-light sm:text-[11px]"
                        title={ev.title}
                      >
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: dateStatusColor(ev.status) }} />
                        <span className="truncate">{ev.title}</span>
                      </span>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="pl-1 text-[10px] text-charcoal-muted">+{dayEvents.length - 2} more</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-beige pt-3 text-[11px] text-charcoal-muted">
          {DATE_STATUS_CHOICES.map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: DATE_STATUS_META[s].dot }} />
              {DATE_STATUS_META[s].label}
            </span>
          ))}
        </div>
      </div>

      {monthDates.length > 0 && (
        <section className="mt-6">
          <h3 className="mb-3 font-serif text-2xl font-semibold text-charcoal">Dates in {format(month, 'MMMM')}</h3>
          <ul className="space-y-2">
            {monthDates.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/calendar/${d.id}`)}
                  className="flex w-full items-center gap-3 rounded-2xl border border-beige bg-white/80 px-4 py-3 text-left shadow-card transition hover:bg-white"
                >
                  <span
                    className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-2xl text-white"
                    style={{ backgroundColor: dateStatusColor(d.status) }}
                  >
                    <span className="font-serif text-lg font-semibold leading-none">{new Date(d.starts_at).getDate()}</span>
                    <span className="text-[9px] uppercase">{format(new Date(d.starts_at), 'MMM')}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-charcoal">{d.title}</span>
                    <span className="block truncate text-xs text-charcoal-muted">
                      {format(new Date(d.starts_at), 'h:mm a')}
                      {d.location_id && locationName[d.location_id] ? ` · ${locationName[d.location_id]}` : ''}
                    </span>
                  </span>
                  <span className={cn('rounded-full px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide', DATE_STATUS_META[d.status].badge)}>
                    {DATE_STATUS_META[d.status].label}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Plan a new date" size="md">
        {coupleId && user && (
          <DateForm
            coupleId={coupleId}
            userId={user.id}
            actorName={profile?.display_name || 'Someone'}
            locations={locations}
            defaultDate={defaultDate}
            onCancel={() => setAddOpen(false)}
            onSaved={(d) => {
              setAddOpen(false);
              navigate(`/calendar/${d.id}`);
            }}
          />
        )}
      </Modal>
    </div>
  );
}
