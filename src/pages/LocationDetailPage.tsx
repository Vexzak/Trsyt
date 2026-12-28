import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CalendarDays,
  CalendarPlus,
  Heart,
  MapPin,
  Pencil,
  Sparkles,
  Trash2,
  Wallet,
  Clock,
  ArrowRight
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import { useCountdown } from '../hooks/useCountdown';
import { removeFromBucket } from '../lib/storage';
import { logActivity } from '../lib/activity';
import { notifyPartner } from '../lib/notifications';
import { CATEGORY_META, cn, formatDate, formatDateTime, fromDateTimeLocal, normalizeLocationCategory, toDateTimeLocal } from '../lib/utils';
import type { DateRow, FavoriteRow, LocationRow, MediaRow, MusicRow, NoteRow, Profile } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PhotoCarousel } from '../components/media/PhotoCarousel';
import { ImageUploader } from '../components/media/ImageUploader';
import { MusicManager } from '../components/media/MusicManager';
import { NotesPanel } from '../components/notes/NotesPanel';
import { LocationForm } from '../components/map/LocationForm';
import { DateForm } from '../components/dates/DateForm';
import { useToast } from '../contexts/ToastContext';

function CountdownPill({ startsAt }: { startsAt: string }) {
  const cd = useCountdown(startsAt);
  if (!cd) return null;
  if (cd.isPast) return <span className="text-sm text-charcoal-muted">This date has passed</span>;
  if (cd.isToday) return <span className="font-medium text-rose-600">It's today! ❤️</span>;
  return (
    <span className="font-medium text-rose-700">
      {cd.label} {cd.days > 0 && <span className="text-charcoal-muted">({cd.hours}h {cd.minutes}m)</span>}
    </span>
  );
}

export default function LocationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { coupleId, user, profile, isSuperuser, partner } = useAuth();

  const [location, setLocation] = useState<LocationRow | null>(null);
  const [media, setMedia] = useState<MediaRow[]>([]);
  const [music, setMusic] = useState<MusicRow[]>([]);
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [dates, setDates] = useState<DateRow[]>([]);
  const [favorite, setFavorite] = useState(false);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pendingMediaDelete, setPendingMediaDelete] = useState<MediaRow | null>(null);
  const [convertOpen, setConvertOpen] = useState(false);
  const [tripTitle, setTripTitle] = useState('');
  const [tripWhen, setTripWhen] = useState('');
  const [converting, setConverting] = useState(false);
  const [addDateOpen, setAddDateOpen] = useState(false);

  const load = useCallback(async () => {
    if (!id || !user) return;
    const { data: loc, error } = await supabase.from('locations').select('*').eq('id', id).maybeSingle();
    if (error || !loc) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLocation(loc as LocationRow);

    const [mediaRes, musicRes, notesRes, datesRes, favRes, profilesRes] = await Promise.all([
      supabase.from('media').select('*').eq('location_id', id).order('sort_order', { ascending: true }),
      supabase.from('music').select('*').eq('location_id', id).order('created_at', { ascending: true }),
      supabase.from('notes').select('*').eq('location_id', id).order('created_at', { ascending: false }),
      supabase.from('dates').select('*').eq('location_id', id).order('starts_at', { ascending: true }),
      supabase.from('favorites').select('*').eq('user_id', user.id).eq('location_id', id),
      supabase.from('profiles').select('*')
    ]);

    const linkedDateIds = ((datesRes.data as DateRow[] | null) ?? []).map((linkedDate) => linkedDate.id);
    const linkedDateMedia = linkedDateIds.length > 0
      ? await supabase.from('media').select('*').in('date_id', linkedDateIds).order('sort_order', { ascending: true })
      : { data: [] as MediaRow[], error: null };
    const locationMediaRows = (mediaRes.data as MediaRow[] | null) ?? [];
    const dateMediaRows = (linkedDateMedia.data as MediaRow[] | null) ?? [];
    const mediaIds = new Set<string>();
    setMedia([...locationMediaRows, ...dateMediaRows].filter((item) => {
      if (mediaIds.has(item.id)) return false;
      mediaIds.add(item.id);
      return true;
    }));
    setMusic((musicRes.data as MusicRow[] | null) ?? []);
    setNotes((notesRes.data as NoteRow[] | null) ?? []);
    setDates((datesRes.data as DateRow[] | null) ?? []);
    setFavorite(((favRes.data as FavoriteRow[] | null) ?? []).length > 0);
    const map: Record<string, Profile> = {};
    for (const p of (profilesRes.data as Profile[] | null) ?? []) map[p.id] = p;
    setProfiles(map);
    setLoading(false);
  }, [id, user]);

  useEffect(() => {
    setLoading(true);
    setNotFound(false);
    void load();
  }, [load]);

  useRealtime('locations', coupleId, load);
  useRealtime('media', coupleId, load);
  useRealtime('music', coupleId, load);
  useRealtime('notes', coupleId, load);
  useRealtime('dates', coupleId, load);
  useRealtime('favorites', coupleId, load);

  const nextDate = useMemo(
    () =>
      dates.find(
        (d) => (d.status === 'planned' || d.status === 'upcoming') && new Date(d.starts_at).getTime() >= Date.now() - 12 * 3600 * 1000
      ) ?? null,
    [dates]
  );

  const meta = location
    ? CATEGORY_META[nextDate ? 'upcoming' : normalizeLocationCategory(location.category)]
    : null;

  const toggleFavorite = async () => {
    if (!location || !coupleId || !user) return;
    if (favorite) {
      const { error } = await supabase.from('favorites').delete().eq('user_id', user.id).eq('location_id', location.id);
      if (error) toast(error.message, 'error');
    } else {
      const { error } = await supabase.from('favorites').insert({
        couple_id: coupleId,
        user_id: user.id,
        location_id: location.id
      });
      if (error) toast(error.message, 'error');
    }
    void load();
  };

  const handleUploaded = async (rows: MediaRow[]) => {
    if (!location || !coupleId || !user) return;
    if (rows.length === 0) return;
    await logActivity({
      coupleId,
      userId: user.id,
      action: 'photos_uploaded',
      entityType: 'location',
      entityId: location.id,
      summary: `${profile?.display_name || 'Someone'} uploaded ${rows.length} photo${rows.length === 1 ? '' : 's'} to ${location.name}`
    });
    void notifyPartner({
      coupleId,
      actorId: user.id,
      type: 'photos_added',
      title: '📸 New photos were added',
      body: `${profile?.display_name || 'Your partner'} added ${rows.length} photo${rows.length === 1 ? '' : 's'} to ${location.name}.`,
      link: `/map/${location.id}`
    });
    void load();
  };

  const reorderMedia = async (ordered: MediaRow[]) => {
    setMedia(ordered.map((m, i) => ({ ...m, sort_order: i })));
    await Promise.all(
      ordered.map((m, i) => supabase.from('media').update({ sort_order: i }).eq('id', m.id))
    );
  };

  const confirmDeleteMedia = async () => {
    if (!pendingMediaDelete || !location || !coupleId || !user) return;
    const target = pendingMediaDelete;
    setPendingMediaDelete(null);
    await removeFromBucket(target.storage_path);
    const { error } = await supabase.from('media').delete().eq('id', target.id);
    if (error) toast(error.message, 'error');
    else toast('Photo deleted', 'success');
    void load();
  };

  const deleteLocation = async () => {
    if (!location || !coupleId || !user) return;
    setDeleting(true);
    try {
      const paths = [...media.map((m) => m.storage_path), ...music.map((m) => m.storage_path).filter(Boolean) as string[]];
      const { error } = await supabase.from('locations').delete().eq('id', location.id);
      if (error) throw new Error(error.message);
      for (const p of paths) await removeFromBucket(p);
      await logActivity({
        coupleId,
        userId: user.id,
        action: 'location_deleted',
        entityType: 'location',
        entityId: location.id,
        summary: `${profile?.display_name || 'Someone'} removed ${location.name}`
      });
      toast('Place removed', 'success');
      navigate(location.category === 'dream' ? '/dreams' : '/map', { replace: true });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete place.', 'error');
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  const openConvert = () => {
    if (!location) return;
    setTripTitle(`${location.name} trip`);
    const base = location.target_date ? new Date(`${location.target_date}T10:00:00`) : new Date(Date.now() + 30 * 86400 * 1000);
    base.setHours(10, 0, 0, 0);
    setTripWhen(toDateTimeLocal(base));
    setConvertOpen(true);
  };

  const convertDream = async () => {
    if (!location || !tripTitle.trim() || !tripWhen) return;
    setConverting(true);
    try {
      const { data, error } = await supabase.rpc('convert_dream_to_trip', {
        p_location_id: location.id,
        p_title: tripTitle.trim(),
        p_starts_at: fromDateTimeLocal(tripWhen)
      });
      if (error) throw new Error(error.message);
      const created = data as DateRow;
      void notifyPartner({
        coupleId: location.couple_id,
        actorId: user!.id,
        type: 'date_created',
        title: '❤️ You have a new date planned!',
        body: `${profile?.display_name || 'Your partner'} turned ${location.name} into a planned trip: ${tripTitle.trim()}.`,
        link: `/calendar/${created.id}`
      });
      toast('Dream turned into a planned trip', 'success');
      setConvertOpen(false);
      navigate(`/calendar/${created.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not convert destination.', 'error');
    } finally {
      setConverting(false);
    }
  };

  if (loading) {
    return (
      <div>
        <PageHeader title="Place" backTo="/map" />
        <PageSkeleton label="Opening this place…" />
      </div>
    );
  }

  if (notFound || !location || !meta || !coupleId || !user) {
    return (
      <div>
        <PageHeader title="Not found" backTo="/map" />
        <p className="rounded-3xl border border-beige bg-white/70 p-6 text-center text-sm text-charcoal-muted">
          This place doesn't exist or you don't have access to it.
        </p>
      </div>
    );
  }

  const isDream = location.category === 'dream';
  const canDelete = isSuperuser || location.created_by === user.id;

  return (
    <div className="space-y-7 animate-fade-in">
      <PageHeader
        stacked
        title={location.name}
        subtitle={location.address || meta.label}
        backTo={isDream ? '/dreams' : '/map'}
        right={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void toggleFavorite()}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-beige bg-white/80 text-rose-500 shadow-card transition hover:bg-white"
              aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'}
            >
              <Heart className={cn('h-4 w-4', favorite && 'fill-rose-500')} />
            </button>
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-beige bg-white/80 text-charcoal-light shadow-card transition hover:bg-white"
              aria-label="Edit place"
            >
              <Pencil className="h-4 w-4" />
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-beige bg-white/80 text-rose-600 shadow-card transition hover:bg-rose-50"
                aria-label="Delete place"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        }
      />

      <section className="space-y-2.5">
        <PhotoCarousel
          media={media}
          alt={location.name}
          canEdit={media.every((item) => item.location_id === location.id)}
          onReorder={(ordered) => void reorderMedia(ordered)}
          onDelete={(item) => setPendingMediaDelete(item)}
        />
        <ImageUploader
          coupleId={coupleId}
          owner={{ locationId: location.id }}
          uploadedBy={user.id}
          nextOrder={media.length}
          onUploaded={(rows) => void handleUploaded(rows)}
          label="Add photos to this place"
        />
      </section>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={meta.badge}>
            {isDream && <Sparkles className="h-3 w-3" />}
            {meta.label}
          </Badge>
          {location.country && <span className="rounded-full bg-beige px-2.5 py-1 text-xs text-charcoal-light">{location.country}</span>}
          {location.converted_at && (
            <span className="rounded-full bg-sage-100 px-2.5 py-1 text-xs text-sage-700">Planned trip</span>
          )}
        </div>
        {location.address && (
          <p className="flex items-start gap-2 text-sm text-charcoal-light">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" /> {location.address}
          </p>
        )}
        {location.description && <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-charcoal-light">{location.description}</p>}
        {location.why_here && (
          <div className="rounded-2xl bg-rose-50/70 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-500">{isDream ? 'Why we want to visit' : 'Why here?'}</p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-charcoal-light">{location.why_here}</p>
          </div>
        )}
        {isDream && (
          <div className="flex flex-wrap gap-3 border-t border-beige pt-3 text-sm text-charcoal-light">
            {location.estimated_budget != null && (
              <span className="inline-flex items-center gap-1.5">
                <Wallet className="h-4 w-4 text-gold-500" /> Estimated budget: {Number(location.estimated_budget).toLocaleString()}
              </span>
            )}
            {location.target_date && (
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4 text-gold-500" /> Target: {formatDate(location.target_date, 'MMMM yyyy')}
              </span>
            )}
          </div>
        )}
        {isDream && (
          <Button onClick={openConvert} className="w-full sm:w-auto">
            <Sparkles className="h-4 w-4" /> Turn into a planned trip
          </Button>
        )}
      </Card>

      {/* Date & countdown capsule */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-charcoal">
            <Clock className="h-5 w-5 text-rose-400" /> Date & time
          </h2>
          <Button size="sm" variant="outline" onClick={() => setAddDateOpen(true)}>
            <CalendarPlus className="h-4 w-4" /> Plan date here
          </Button>
        </div>
        {nextDate ? (
          <Link to={`/calendar/${nextDate.id}`} className="block rounded-3xl border border-rose-100 bg-gradient-to-br from-rose-50 to-white p-4 shadow-card transition hover:shadow-lift">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-serif text-xl font-semibold text-charcoal">{nextDate.title}</p>
                <p className="mt-0.5 text-sm text-charcoal-light">{formatDateTime(nextDate.starts_at)}</p>
                <div className="mt-2 text-sm">
                  <CountdownPill startsAt={nextDate.starts_at} />
                </div>
              </div>
              <ArrowRight className="h-5 w-5 shrink-0 text-rose-400" />
            </div>
          </Link>
        ) : (
          <p className="rounded-2xl border border-dashed border-sand bg-white/40 px-4 py-4 text-center text-sm text-charcoal-muted">
            No upcoming date scheduled here yet.
          </p>
        )}

        {dates.length > 0 && (
          <ul className="mt-3 space-y-2">
            {dates.map((d) => (
              <li key={d.id}>
                <Link
                  to={`/calendar/${d.id}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-beige bg-white/75 px-4 py-3 text-sm transition hover:bg-white"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-charcoal">{d.title}</span>
                    <span className="text-xs text-charcoal-muted">{formatDateTime(d.starts_at)}</span>
                  </span>
                  <Badge className="bg-beige text-charcoal-light">{d.status}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <MusicManager
        coupleId={coupleId}
        owner={{ locationId: location.id }}
        userId={user.id}
        tracks={music}
        autoPlayFirstTrack
        onChanged={() => void load()}
      />

      <NotesPanel
        coupleId={coupleId}
        owner={{ locationId: location.id }}
        userId={user.id}
        isSuperuser={isSuperuser}
        notes={notes}
        profiles={profiles}
        onChanged={() => void load()}
        onNoteAdded={() => {
          if (!location) return;
          void logActivity({
            coupleId,
            userId: user.id,
            action: 'note_added',
            entityType: 'location',
            entityId: location.id,
            summary: `${profile?.display_name || 'Someone'} left a note on ${location.name}`
          });
          void notifyPartner({
            coupleId,
            actorId: user.id,
            type: 'note_added',
            title: '💌 A new note was added',
            body: `${profile?.display_name || 'Your partner'} left a private note on ${location.name}.`,
            link: `/map/${location.id}`
          });
        }}
      />

      {partner && (
        <p className="pb-2 text-center text-xs text-charcoal-muted">
          Shared privately between {profile?.display_name || 'you'} & {partner.display_name}
        </p>
      )}

      {/* Edit modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit place" size="lg">
        <LocationForm
          coupleId={coupleId}
          userId={user.id}
          actorName={profile?.display_name || 'Someone'}
          editing={location}
          onCancel={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false);
            void load();
          }}
        />
      </Modal>

      {/* Add date modal */}
      <Modal open={addDateOpen} onClose={() => setAddDateOpen(false)} title="Plan a date here" size="md">
        <DateForm
          coupleId={coupleId}
          userId={user.id}
          actorName={profile?.display_name || 'Someone'}
          locations={[{ id: location.id, name: location.name }]}
          defaultLocationId={location.id}
          onCancel={() => setAddDateOpen(false)}
          onSaved={(d) => {
            setAddDateOpen(false);
            navigate(`/calendar/${d.id}`);
          }}
        />
      </Modal>

      {/* Convert dream modal */}
      <Modal
        open={convertOpen}
        onClose={() => setConvertOpen(false)}
        title="Turn dream into a trip"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConvertOpen(false)} disabled={converting}>
              Cancel
            </Button>
            <Button onClick={() => void convertDream()} loading={converting} disabled={!tripTitle.trim() || !tripWhen}>
              Create planned trip
            </Button>
          </div>
        }
      >
        <div className="space-y-3.5">
          <p className="text-sm leading-relaxed text-charcoal-muted">
            Everything you saved about <span className="font-medium text-charcoal">{location.name}</span> stays — it just moves
            from dreams to your map and calendar.
          </p>
          <Input label="Trip title" value={tripTitle} onChange={(e) => setTripTitle(e.target.value)} required />
          <Input label="When" type="datetime-local" value={tripWhen} onChange={(e) => setTripWhen(e.target.value)} required />
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingMediaDelete)}
        title="Delete this photo?"
        message="This photo will be permanently removed for both of you."
        onCancel={() => setPendingMediaDelete(null)}
        onConfirm={() => void confirmDeleteMedia()}
      />

      <ConfirmDialog
        open={deleteOpen}
        title="Remove this place?"
        message="This will permanently delete the place, its photos, music, and notes for both of you. Planned dates will stay on your calendar."
        confirmLabel="Delete place"
        loading={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void deleteLocation()}
      />
    </div>
  );
}
