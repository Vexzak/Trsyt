import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarPlus, ChevronRight, Heart, Images, MapPin, MapPinPlus, Sparkles } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import { CATEGORY_META, cn, formatDate, formatDateTime, getGreeting, normalizeLocationCategory, timeAgo } from '../lib/utils';
import type { ActivityLogRow, DateRow, LocationRow, MediaRow, Profile } from '../types';
import { LoveLetter } from '../components/home/LoveLetter';
import { NotificationBell } from '../components/layout/NotificationBell';
import { NextDateTicket, NoDateTicket, type TicketDate } from '../components/home/NextDateTicket';
import { DateForm } from '../components/dates/DateForm';
import { LocationForm } from '../components/map/LocationForm';
import { StorageImage } from '../components/media/StorageImage';
import { PhotoSlideshow } from '../components/media/PhotoSlideshow';
import { Avatar } from '../components/ui/Avatar';
import { Button } from '../components/ui/Button';
import { ErrorState } from '../components/ui/ErrorState';
import { Modal } from '../components/ui/Modal';

type PlaceWithMedia = LocationRow & { media: MediaRow[] };
type Memory = DateRow & { location: { id: string; name: string } | null; media: MediaRow[] };

interface Dashboard {
  upcoming: TicketDate[];
  heroPhoto: string | null;
  memories: Memory[];
  memoryCount: number;
  places: PlaceWithMedia[];
  placeCount: number;
  dreams: PlaceWithMedia[];
  activity: ActivityLogRow[];
  profiles: Record<string, Profile>;
  locationOptions: Pick<LocationRow, 'id' | 'name'>[];
}

const firstPhoto = (media: MediaRow[] | null | undefined) =>
  [...(media ?? [])].sort((a, b) => a.sort_order - b.sort_order)[0]?.storage_path ?? null;

function Section({ title, to, linkLabel, children }: { title: string; to: string; linkLabel: string; children: ReactNode }) {
  return (
    <section className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="font-serif text-[22px] font-medium text-ink">{title}</h2>
        <Link to={to} className="-mr-2 flex min-h-11 shrink-0 items-center rounded-full px-2 text-sm font-semibold text-wine">
          {linkLabel}
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>
      {children}
    </section>
  );
}

function Invitation({ icon: Icon, children }: { icon: typeof Images; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 rounded-card bg-white p-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-paper text-wine shadow-card">
        <Icon className="h-5 w-5" />
      </span>
      <p className="text-[15px] leading-relaxed text-muted">{children}</p>
    </div>
  );
}

function Thumb({ path, icon: Icon, className }: { path: string | null; icon: typeof Images; className?: string }) {
  if (path) return <StorageImage path={path} alt="" className={className} />;
  return (
    <div className={cn('flex items-center justify-center bg-blush text-wine/70', className)}>
      <Icon className="h-5 w-5" />
    </div>
  );
}

function Tile({ icon: Icon, label, to, onClick }: { icon: typeof Images; label: string; to?: string; onClick?: () => void }) {
  const content = (
    <>
      <span className="flex aspect-square w-full items-center justify-center rounded-[24px] bg-candy text-paper shadow-soft transition-transform group-active:translate-y-[3px] group-active:shadow-none">
        <Icon className="h-8 w-8" strokeWidth={2.4} />
      </span>
      <span className="mt-2 block truncate text-[13px] font-extrabold text-ink">{label}</span>
    </>
  );
  const className = 'group min-w-0 rounded-[24px] text-center';
  return to ? (
    <Link to={to} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>
      {content}
    </button>
  );
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading your dashboard" className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="rounded-card bg-paper p-2.5 shadow-card">
          <div className="skeleton aspect-[4/3] w-full sm:aspect-[16/10]" />
          <div className="skeleton mx-2 mt-4 h-7 w-2/3" />
          <div className="skeleton mx-2 mb-3 mt-5 h-14" />
        </div>
        <div className="grid h-fit grid-cols-2 gap-3 lg:grid-cols-1">
          <div className="skeleton h-12 rounded-full" />
          <div className="skeleton h-12 rounded-full" />
        </div>
      </div>
      <div className="flex gap-3 overflow-hidden">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-52 w-44 shrink-0" />
        ))}
      </div>
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-[72px]" />
        ))}
      </div>
    </div>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const { profile, partner, coupleId, user } = useAuth();
  const [data, setData] = useState<Dashboard | null>(null);
  const [failed, setFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [modal, setModal] = useState<'date' | 'place' | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    if (!coupleId) return;
    const request = ++latest.current;
    try {
      const [datesRes, memoriesRes, placesRes, dreamsRes, activityRes, profilesRes, optionsRes, datePhotosRes] = await Promise.all([
        supabase
          .from('dates')
          .select('*, location:locations!location_id(id, name), media(*)')
          .eq('couple_id', coupleId)
          .in('status', ['planned', 'upcoming'])
          .gte('starts_at', new Date().toISOString())
          .order('starts_at', { ascending: true })
          .limit(4),
        supabase
          .from('dates')
          .select('*, location:locations!location_id(id, name), media(*)', { count: 'exact' })
          .eq('couple_id', coupleId)
          .eq('status', 'completed')
          .order('completed_at', { ascending: false, nullsFirst: false })
          .limit(6),
        supabase
          .from('locations')
          .select('*, media(*)', { count: 'exact' })
          .eq('couple_id', coupleId)
          .neq('category', 'dream')
          .order('created_at', { ascending: false })
          .limit(4),
        supabase
          .from('locations')
          .select('*, media(*)')
          .eq('couple_id', coupleId)
          .eq('category', 'dream')
          .order('created_at', { ascending: false })
          .limit(3),
        supabase.from('activity_logs').select('*').eq('couple_id', coupleId).order('created_at', { ascending: false }).limit(5),
        supabase.from('profiles').select('*'),
        supabase.from('locations').select('id, name').eq('couple_id', coupleId).order('name', { ascending: true }),
        supabase
          .from('dates')
          .select('location_id, media(*)')
          .eq('couple_id', coupleId)
          .not('location_id', 'is', null)
      ]);

      const error = [datesRes, memoriesRes, placesRes, dreamsRes, activityRes, profilesRes, optionsRes, datePhotosRes].find((r) => r.error)?.error;
      if (error) throw error;

      const upcoming = (datesRes.data as TicketDate[] | null) ?? [];

      // The next date's own photo, or one from the place it happens at.
      let heroPhoto: string | null = null;
      const next = upcoming[0];
      if (next) {
        heroPhoto = firstPhoto(next.media);
        if (!heroPhoto && next.location_id) {
          const place = await supabase.from('media').select('*').eq('location_id', next.location_id).order('sort_order').limit(1);
          heroPhoto = firstPhoto(place.data as MediaRow[] | null);
        }
      }

      const profiles: Record<string, Profile> = {};
      for (const p of (profilesRes.data as Profile[] | null) ?? []) profiles[p.id] = p;

      const dateMediaByLocation: Record<string, MediaRow[]> = {};
      for (const date of (datePhotosRes.data as Array<{ location_id: string | null; media: MediaRow[] }> | null) ?? []) {
        if (!date.location_id) continue;
        dateMediaByLocation[date.location_id] = [
          ...(dateMediaByLocation[date.location_id] ?? []),
          ...(date.media ?? [])
        ];
      }
      const withDatePhotos = (place: PlaceWithMedia): PlaceWithMedia => {
        const seen = new Set<string>();
        const attached = [...(dateMediaByLocation[place.id] ?? []), ...(place.media ?? [])]
          .sort((a, b) => a.sort_order - b.sort_order)
          .filter((item) => {
            if (seen.has(item.id)) return false;
            seen.add(item.id);
            return true;
          });
        return { ...place, media: attached };
      };

      if (request !== latest.current) return;
      setData({
        upcoming,
        heroPhoto,
        memories: (memoriesRes.data as Memory[] | null) ?? [],
        memoryCount: memoriesRes.count ?? 0,
        places: ((placesRes.data as PlaceWithMedia[] | null) ?? []).map(withDatePhotos),
        placeCount: placesRes.count ?? 0,
        dreams: ((dreamsRes.data as PlaceWithMedia[] | null) ?? []).map(withDatePhotos),
        activity: (activityRes.data as ActivityLogRow[] | null) ?? [],
        profiles,
        locationOptions: optionsRes.data ?? []
      });
      setFailed(false);
    } catch (err) {
      console.error('Dashboard load failed', err);
      if (request === latest.current) setFailed(true);
    }
  }, [coupleId]);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtime('dates', coupleId, load);
  useRealtime('locations', coupleId, load);
  useRealtime('media', coupleId, load);
  useRealtime('activity_logs', coupleId, load);

  const retry = async () => {
    setRetrying(true);
    await load();
    setRetrying(false);
  };

  const me = profile?.display_name?.split(' ')[0] || 'you';
  const names = partner?.display_name ? `${me} & ${partner.display_name.split(' ')[0]}` : me;
  const next = data?.upcoming[0] ?? null;
  const actorName = profile?.display_name || 'Someone';

  return (
    <div className="animate-fade-in">
      <LoveLetter />
      <header className="relative mb-6 text-center">
        <div className="absolute right-0 top-0">
          <NotificationBell />
        </div>
        <h1 className="px-12 font-medium">
          <span className="block font-serif text-[18px] text-muted">{getGreeting()},</span>
          <span className="block break-words font-serif text-[36px] font-bold leading-[1.2] text-wine md:text-[48px]">{names}</span>
        </h1>
      </header>

      {!data ? (
        failed ? (
          <ErrorState title="Your dashboard didn’t load" onRetry={() => void retry()} retrying={retrying} />
        ) : (
          <DashboardSkeleton />
        )
      ) : (
        <div className="space-y-8">
          {failed && (
            <div role="alert" className="flex items-center justify-between gap-3 rounded-field bg-blush py-1 pl-4 pr-1">
              <p className="text-sm text-ink">Couldn’t refresh. You’re seeing what loaded earlier.</p>
              <Button size="sm" variant="ghost" onClick={() => void retry()} loading={retrying}>
                Try again
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
            {next ? <NextDateTicket date={next} photoPath={data.heroPhoto} /> : <NoDateTicket onPlan={() => setModal('date')} />}

            <div className="min-w-0 space-y-6">
              <nav className="grid grid-cols-4 gap-3" aria-label="Quick actions">
                <Tile icon={CalendarPlus} label="Plan date" onClick={() => setModal('date')} />
                <Tile icon={MapPinPlus} label="Add place" onClick={() => setModal('place')} />
                <Tile icon={Images} label="Memories" to="/memories" />
                <Tile icon={Heart} label="Favorites" to="/favorites" />
              </nav>

              {data.upcoming.length > 1 && (
                <Section title="After that" to="/upcoming" linkLabel="All dates">
                  <ul className="divide-y divide-beige rounded-card bg-paper px-4 shadow-card">
                    {data.upcoming.slice(1).map((d) => (
                      <li key={d.id}>
                        <Link to={`/calendar/${d.id}`} className="flex min-h-[64px] items-center gap-3 py-2">
                          <Thumb path={firstPhoto(d.media)} icon={Images} className="h-12 w-12 shrink-0 rounded-xl" />
                          <span className="w-10 shrink-0 text-center">
                            <span className="block font-serif text-[22px] leading-none text-wine">{formatDate(d.starts_at, 'd')}</span>
                            <span className="text-[13px] text-muted">{formatDate(d.starts_at, 'MMM')}</span>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[15px] font-semibold text-ink">{d.title}</span>
                            <span className="block truncate text-[13px] text-muted">
                              {d.location?.name ?? formatDate(d.starts_at, 'EEEE, h:mm a')}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
            </div>
          </div>

          <Section
            title="Recent memories"
            to="/memories"
            linkLabel={data.memoryCount > data.memories.length ? `All ${data.memoryCount}` : 'Memories'}
          >
            {data.memories.length === 0 ? (
              <Invitation icon={Images}>Mark a date as completed and it will be kept here, with its photos.</Invitation>
            ) : (
              <ul className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-5 pt-2 md:-mx-8 md:scroll-px-8 md:px-8">
                {data.memories.map((m, i) => (
                  <li key={m.id} className="w-[58%] max-w-[220px] shrink-0 snap-start">
                    <Link
                      to={`/calendar/${m.id}`}
                      className={cn('print block transition-transform duration-200 hover:rotate-0', i % 2 ? 'rotate-[1.2deg]' : '-rotate-[1.2deg]')}
                    >
                      {m.media.length > 0 ? (
                        <PhotoSlideshow media={m.media} alt={m.title} className="aspect-square w-full rounded-print" />
                      ) : (
                        <Thumb path={null} icon={Images} className="aspect-square w-full rounded-print" />
                      )}
                      <span className="block px-1 pb-1 pt-2">
                        <span className="block truncate font-serif text-[17px] text-ink">{m.title}</span>
                        <span className="block font-serif text-[13px] text-muted">
                          {formatDate(m.completed_at || m.starts_at, 'MMMM d, yyyy')}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <Section title="Saved places" to="/map" linkLabel={data.placeCount > data.places.length ? `All ${data.placeCount}` : 'Map'}>
              {data.places.length === 0 ? (
                <Invitation icon={MapPin}>Pin the café, the beach, the corner you keep going back to.</Invitation>
              ) : (
                <ul className="space-y-3">
                  {data.places.map((place) => (
                    <li key={place.id}>
                      <Link to={`/map/${place.id}`} className="flex items-center gap-3 rounded-card bg-paper p-2 pr-3 shadow-card">
                        <Thumb path={firstPhoto(place.media)} icon={MapPin} className="h-16 w-16 shrink-0 rounded-[14px]" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-serif text-[18px] text-ink">{place.name}</span>
                          <span className="block truncate text-[13px] text-muted">
                            {place.address || CATEGORY_META[normalizeLocationCategory(place.category)].label}
                          </span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <div className="min-w-0 space-y-8">
              <Section title="Dreaming of" to="/dreams" linkLabel="Dreams">
                {data.dreams.length === 0 ? (
                  <Invitation icon={Sparkles}>Add somewhere you both want to go one day.</Invitation>
                ) : (
                  <ul className="grid grid-cols-3 gap-3">
                    {data.dreams.map((d) => (
                      <li key={d.id} className="min-w-0">
                        <Link to={`/map/${d.id}`} className="block rounded-field">
                          <Thumb
                            path={firstPhoto(d.media)}
                            icon={Sparkles}
                            className="aspect-[3/4] w-full rounded-field border-b-[3px] border-gold-400"
                          />
                          <span className="mt-1.5 block truncate font-serif text-[15px] text-ink">{d.name}</span>
                          {d.country && <span className="block truncate text-[13px] text-muted">{d.country}</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              <Section title="Lately" to="/activity" linkLabel="Activity">
                {data.activity.length === 0 ? (
                  <Invitation icon={Heart}>Your story starts with your first place or date.</Invitation>
                ) : (
                  <ul className="space-y-3">
                    {data.activity.map((item) => {
                      const actor = item.user_id ? data.profiles[item.user_id] : null;
                      return (
                        <li key={item.id} className="flex items-start gap-3">
                          <Avatar name={actor?.display_name || '?'} size="sm" />
                          <p className="min-w-0 flex-1 break-words text-[15px] leading-snug text-ink">
                            {item.summary}
                            <span className="block text-[13px] text-muted" title={formatDateTime(item.created_at)}>
                              {timeAgo(item.created_at)}
                            </span>
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Section>
            </div>
          </div>

        </div>
      )}

      <Modal open={modal === 'date'} onClose={() => setModal(null)} title="Plan a new date">
        {coupleId && user && (
          <DateForm
            coupleId={coupleId}
            userId={user.id}
            actorName={actorName}
            locations={data?.locationOptions ?? []}
            onCancel={() => setModal(null)}
            onSaved={(d) => {
              setModal(null);
              navigate(`/calendar/${d.id}`);
            }}
          />
        )}
      </Modal>

      <Modal open={modal === 'place'} onClose={() => setModal(null)} title="Add a place" size="lg">
        {coupleId && user && (
          <LocationForm
            coupleId={coupleId}
            userId={user.id}
            actorName={profile?.display_name || 'Your partner'}
            onCancel={() => setModal(null)}
            onSaved={(loc) => {
              setModal(null);
              navigate(`/map/${loc.id}`);
            }}
          />
        )}
      </Modal>
    </div>
  );
}
