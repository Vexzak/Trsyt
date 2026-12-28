import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarPlus, Clock } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import type { DateRow, FavoriteRow, LocationRow, MediaRow } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { DateCard } from '../components/dates/DateCard';
import { DateForm } from '../components/dates/DateForm';

export default function UpcomingPage() {
  const navigate = useNavigate();
  const { coupleId, user, profile } = useAuth();
  const [dates, setDates] = useState<DateRow[]>([]);
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [mediaByDate, setMediaByDate] = useState<Record<string, MediaRow[]>>({});
  const [favIds, setFavIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);

  const load = useCallback(async () => {
    if (!coupleId || !user) return;
    const [datesRes, locRes, mediaRes, favRes] = await Promise.all([
      supabase
        .from('dates')
        .select('*')
        .eq('couple_id', coupleId)
        .in('status', ['planned', 'upcoming'])
        .gte('starts_at', new Date(Date.now() - 12 * 3600 * 1000).toISOString())
        .order('starts_at', { ascending: true }),
      supabase.from('locations').select('*').eq('couple_id', coupleId),
      supabase.from('media').select('*').eq('couple_id', coupleId).not('date_id', 'is', null).order('sort_order', { ascending: true }),
      supabase.from('favorites').select('*').eq('user_id', user.id).not('date_id', 'is', null)
    ]);
    setDates((datesRes.data as DateRow[] | null) ?? []);
    setLocations((locRes.data as LocationRow[] | null) ?? []);
    const map: Record<string, MediaRow[]> = {};
    for (const m of (mediaRes.data as MediaRow[] | null) ?? []) {
      if (m.date_id) (map[m.date_id] ||= []).push(m);
    }
    setMediaByDate(map);
    setFavIds(new Set(((favRes.data as FavoriteRow[] | null) ?? []).map((f) => f.date_id).filter(Boolean) as string[]));
    setLoading(false);
  }, [coupleId, user]);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtime('dates', coupleId, load);
  useRealtime('favorites', coupleId, load);

  const locationName = useMemo(() => {
    const map: Record<string, string> = {};
    for (const l of locations) map[l.id] = l.name;
    return map;
  }, [locations]);

  const toggleFavorite = async (d: DateRow) => {
    if (!coupleId || !user) return;
    if (favIds.has(d.id)) {
      await supabase.from('favorites').delete().eq('user_id', user.id).eq('date_id', d.id);
    } else {
      await supabase.from('favorites').insert({ couple_id: coupleId, user_id: user.id, date_id: d.id });
    }
    void load();
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Upcoming Dates"
        subtitle="Counting down to our next moments"
        backTo="/"
        right={
          <Button size="sm" className="h-10" onClick={() => setAddOpen(true)}>
            <CalendarPlus className="h-4 w-4" /> <span className="hidden sm:inline">New date</span>
          </Button>
        }
      />

      {loading ? (
        <PageSkeleton label="Checking the calendar…" />
      ) : dates.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No upcoming dates yet"
          description="Plan something small or grand — a coffee, a trip, a sunset."
          action={
            <Button onClick={() => setAddOpen(true)}>
              <CalendarPlus className="h-4 w-4" /> Plan a date
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {dates.map((d) => (
            <DateCard
              key={d.id}
              date={d}
              locationName={d.location_id ? locationName[d.location_id] : null}
              media={mediaByDate[d.id] ?? []}
              favorite={favIds.has(d.id)}
              onToggleFavorite={() => void toggleFavorite(d)}
            />
          ))}
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Plan a new date" size="md">
        {coupleId && user && (
          <DateForm
            coupleId={coupleId}
            userId={user.id}
            actorName={profile?.display_name || 'Someone'}
            locations={locations}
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
