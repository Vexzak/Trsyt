import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Sparkles } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import type { FavoriteRow, LocationRow, MediaRow } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { LocationCard } from '../components/map/LocationCard';
import { LocationForm } from '../components/map/LocationForm';

interface DreamLocation extends LocationRow {
  media: MediaRow[];
}

export default function DreamsPage() {
  const navigate = useNavigate();
  const { coupleId, user, profile } = useAuth();
  const [dreams, setDreams] = useState<DreamLocation[]>([]);
  const [favIds, setFavIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);

  const load = useCallback(async () => {
    if (!coupleId || !user) return;
    const [locRes, favRes] = await Promise.all([
      supabase
        .from('locations')
        .select('*, media(*)')
        .eq('couple_id', coupleId)
        .eq('category', 'dream')
        .order('created_at', { ascending: false }),
      supabase.from('favorites').select('*').eq('user_id', user.id).not('location_id', 'is', null)
    ]);
    setDreams((locRes.data as DreamLocation[] | null) ?? []);
    setFavIds(new Set(((favRes.data as FavoriteRow[] | null) ?? []).map((f) => f.location_id).filter(Boolean) as string[]));
    setLoading(false);
  }, [coupleId, user]);

  useEffect(() => {
    void load();
  }, [load]);

  useRealtime('locations', coupleId, load);
  useRealtime('media', coupleId, load);
  useRealtime('favorites', coupleId, load);

  const toggleFavorite = async (loc: LocationRow) => {
    if (!coupleId || !user) return;
    if (favIds.has(loc.id)) {
      await supabase.from('favorites').delete().eq('user_id', user.id).eq('location_id', loc.id);
    } else {
      await supabase.from('favorites').insert({ couple_id: coupleId, user_id: user.id, location_id: loc.id });
    }
    void load();
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Dream Destinations"
        subtitle="Places we're meant to see together"
        backTo="/"
        right={
          <Button size="sm" className="h-10" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> <span className="hidden sm:inline">Add dream</span>
          </Button>
        }
      />

      <div className="mb-5 flex items-start gap-3 rounded-3xl border border-amber-200/70 bg-amber-50/60 p-4 text-sm text-amber-900/80">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-gold-500" />
        <p>Gold pins on your map mark the places you dream of. When you're ready, turn a dream into a planned trip — nothing gets lost.</p>
      </div>

      {loading ? (
        <PageSkeleton label="Daydreaming…" />
      ) : dreams.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title="No dream destinations yet"
          description="Add Japan, Paris, Bali, or a tiny town you've always talked about."
          action={
            <Button onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" /> Add our first dream
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {dreams.map((d) => (
            <LocationCard
              key={d.id}
              location={d}
              media={[...(d.media ?? [])].sort((a, b) => a.sort_order - b.sort_order)}
              favorite={favIds.has(d.id)}
              onToggleFavorite={() => void toggleFavorite(d)}
            />
          ))}
        </div>
      )}

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add a dream destination" size="lg">
        {coupleId && user && (
          <LocationForm
            coupleId={coupleId}
            userId={user.id}
            actorName={profile?.display_name || 'Someone'}
            initialCategory="dream"
            onCancel={() => setAddOpen(false)}
            onSaved={(loc) => {
              setAddOpen(false);
              navigate(`/map/${loc.id}`);
            }}
          />
        )}
      </Modal>
    </div>
  );
}
