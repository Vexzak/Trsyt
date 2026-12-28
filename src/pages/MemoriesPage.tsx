import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { Images, MapPin, Music2, MessageCircleHeart } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import { cn, formatDate } from '../lib/utils';
import type { DateRow, LocationRow, MediaRow, MusicRow, NoteRow, Profile } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import { ErrorState } from '../components/ui/ErrorState';
import { EmptyState } from '../components/ui/EmptyState';
import { PhotoSlideshow } from '../components/media/PhotoSlideshow';

interface Memory extends DateRow {
  location: Pick<LocationRow, 'id' | 'name'> | null;
  media: MediaRow[];
  notes: NoteRow[];
  music: MusicRow[];
}

export default function MemoriesPage() {
  const { coupleId } = useAuth();
  const [searchParams] = useSearchParams();
  const [memories, setMemories] = useState<Memory[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const monthlyMemories = useMemo(() => {
    const grouped = new Map<string, { label: string; items: Memory[] }>();
    for (const memory of memories) {
      const timestamp = memory.completed_at || memory.starts_at;
      const date = new Date(timestamp);
      const key = format(date, 'yyyy-MM');
      const group = grouped.get(key) ?? { label: format(date, 'MMMM yyyy'), items: [] };
      group.items.push(memory);
      grouped.set(key, group);
    }
    return [...grouped.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([key, group]) => ({
        key,
        ...group,
        photoCount: group.items.reduce((count, memory) => count + memory.media.length, 0)
      }));
  }, [memories]);
  const recapMonth = searchParams.get('month');
  const displayedMonths = recapMonth ? monthlyMemories.filter((month) => month.key === recapMonth) : monthlyMemories;

  const load = useCallback(async () => {
    if (!coupleId) return;
    const [datesRes, profilesRes] = await Promise.all([
      supabase
        .from('dates')
        .select('*, location:locations!location_id(id, name), media(*), notes(*), music(*)')
        .eq('couple_id', coupleId)
        .eq('status', 'completed')
        .order('completed_at', { ascending: false, nullsFirst: false }),
      supabase.from('profiles').select('*')
    ]);
    setFailed(Boolean(datesRes.error));
    if (datesRes.error) {
      setLoading(false);
      return;
    }
    const rows = ((datesRes.data as Memory[] | null) ?? []).map((m) => ({
      ...m,
      media: [...(m.media ?? [])].sort((a, b) => a.sort_order - b.sort_order),
      notes: m.notes ?? [],
      music: m.music ?? []
    }));
    setMemories(rows);
    const map: Record<string, Profile> = {};
    for (const p of (profilesRes.data as Profile[] | null) ?? []) map[p.id] = p;
    setProfiles(map);
    setLoading(false);
  }, [coupleId]);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtime('dates', coupleId, load);
  useRealtime('media', coupleId, load);
  useRealtime('notes', coupleId, load);

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Memories"
        subtitle={recapMonth ? 'Your monthly recap' : 'Our little scrapbook'}
      />

      {loading ? (
        <PageSkeleton label="Turning the pages…" />
      ) : failed && memories.length === 0 ? (
        <ErrorState title="Your memories didn’t load" onRetry={() => void load()} />
      ) : memories.length > 0 && displayedMonths.length === 0 ? (
        <EmptyState icon={Images} title="No recap for this month" description="Your completed dates will appear here as memories." />
      ) : memories.length === 0 ? (
        <EmptyState
          icon={Images}
          title="Your scrapbook is waiting"
          description="Mark a date as completed and it is kept here, with its photos, notes and songs."
        />
      ) : (
        <div className="space-y-8">
          {displayedMonths.map((month) => (
            <section key={month.key}>
              <div className="mb-3 flex items-end justify-between gap-3 border-b border-rose-100 pb-2">
                <h2 className="font-serif text-xl font-semibold text-charcoal">Monthly recap · {month.label}</h2>
                <span className="shrink-0 text-xs text-charcoal-muted">
                  {month.items.length} date{month.items.length === 1 ? '' : 's'} · {month.photoCount} photo{month.photoCount === 1 ? '' : 's'}
                </span>
              </div>
              <ul className="mx-auto grid max-w-md grid-cols-1 gap-x-8 gap-y-10 px-1 pt-3 md:max-w-none md:grid-cols-2">
                {month.items.map((m, i) => {
                  const author = profiles[m.created_by];
                  return (
                    <li key={m.id} className={cn('relative min-w-0', i % 2 ? 'rotate-1' : '-rotate-1')}>
                      <span
                        className="absolute -top-3 left-1/2 z-10 h-7 w-28 -translate-x-1/2 -rotate-3 bg-petal/60"
                        aria-hidden="true"
                      />
                      <Link to={`/calendar/${m.id}`} className="block rounded-[10px] bg-paper p-3 pb-4 shadow-lift">
                        <div className="relative">
                          {m.media.length > 0 ? (
                            <PhotoSlideshow media={m.media} alt={m.title} className="aspect-[4/5] w-full rounded-print" />
                          ) : (
                            <div className="flex aspect-[4/3] w-full items-center justify-center rounded-print bg-blush">
                              <Images className="h-8 w-8 text-wine/60" />
                            </div>
                          )}
                        </div>
                        <div className="px-1 pt-3 text-center">
                          <h3 className="break-words font-script text-[34px] leading-tight text-wine">{m.title}</h3>
                          <p className="font-serif text-[15px] text-muted">
                            {formatDate(m.completed_at || m.starts_at, 'MMMM d, yyyy')}
                          </p>
                          {m.location && (
                            <p className="mt-1 flex items-center justify-center gap-1 text-[13px] text-muted">
                              <MapPin className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{m.location.name}</span>
                            </p>
                          )}
                          {m.description && (
                            <p className="mt-2 line-clamp-3 text-[15px] leading-relaxed text-charcoal-light">{m.description}</p>
                          )}
                          <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-[13px] text-muted">
                            {m.notes.length > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <MessageCircleHeart className="h-3.5 w-3.5" /> {m.notes.length} note{m.notes.length === 1 ? '' : 's'}
                              </span>
                            )}
                            {m.music.length > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <Music2 className="h-3.5 w-3.5" /> {m.music.length} song{m.music.length === 1 ? '' : 's'}
                              </span>
                            )}
                            {author && <span>Planned by {author.display_name}</span>}
                          </div>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
