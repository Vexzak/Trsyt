import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Heart,
  Images,
  MapPin,
  Pencil,
  Trash2,
  XCircle,
  RotateCcw
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import { useCountdown } from '../hooks/useCountdown';
import { removeFromBucket } from '../lib/storage';
import { logActivity } from '../lib/activity';
import { notifyPartner } from '../lib/notifications';
import { DATE_STATUS_META, cn, formatDateTime } from '../lib/utils';
import type { DateRow, FavoriteRow, LocationRow, MediaRow, MusicRow, NoteRow, Profile } from '../types';
import { PageHeader } from '../components/layout/PageHeader';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { PageSkeleton } from '../components/ui/PageSkeleton';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PhotoCarousel } from '../components/media/PhotoCarousel';
import { ImageUploader } from '../components/media/ImageUploader';
import { MusicManager } from '../components/media/MusicManager';
import { MusicDraftField } from '../components/media/MusicDraftField';
import { NotesPanel } from '../components/notes/NotesPanel';
import { DateForm } from '../components/dates/DateForm';
import { useToast } from '../contexts/ToastContext';
import { EMPTY_MUSIC_DRAFT, saveMusicDraft, validateMusicDraft, type MusicDraft } from '../lib/music';

function CountdownCapsule({ startsAt }: { startsAt: string }) {
  const cd = useCountdown(startsAt);
  if (!cd) return null;
  if (cd.isPast) return <p className="text-sm text-charcoal-muted">This date has passed.</p>;
  return (
    <div className="rounded-2xl bg-white/80 p-4 shadow-card">
      <p className="font-serif text-xl font-semibold text-rose-700">{cd.label}</p>
      {!cd.isToday && (
        <div className="mt-2 flex gap-2">
          {[
            { v: cd.days, l: 'days' },
            { v: cd.hours, l: 'hrs' },
            { v: cd.minutes, l: 'min' },
            { v: cd.seconds, l: 'sec' }
          ].map((u) => (
            <div key={u.l} className="flex min-w-[46px] flex-col items-center rounded-xl bg-cream px-2 py-1.5">
              <span className="font-serif text-xl font-semibold leading-none text-charcoal tabular-nums">{u.v}</span>
              <span className="mt-0.5 text-[9px] uppercase tracking-wide text-charcoal-muted">{u.l}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function DateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { coupleId, user, profile, isSuperuser, partner } = useAuth();

  const [date, setDate] = useState<DateRow | null>(null);
  const [location, setLocation] = useState<LocationRow | null>(null);
  const [media, setMedia] = useState<MediaRow[]>([]);
  const [music, setMusic] = useState<MusicRow[]>([]);
  const [notes, setNotes] = useState<NoteRow[]>([]);
  const [favorite, setFavorite] = useState(false);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [allLocations, setAllLocations] = useState<LocationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pendingMediaDelete, setPendingMediaDelete] = useState<MediaRow | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [completionPromptOpen, setCompletionPromptOpen] = useState(false);
  const [completionMusicDraft, setCompletionMusicDraft] = useState<MusicDraft>(EMPTY_MUSIC_DRAFT);
  const [completionMusicBusy, setCompletionMusicBusy] = useState(false);
  const [completionMusicError, setCompletionMusicError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id || !user) return;
    const { data: row, error } = await supabase.from('dates').select('*').eq('id', id).maybeSingle();
    if (error || !row) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    const d = row as DateRow;
    setDate(d);

    const [mediaRes, musicRes, notesRes, favRes, profilesRes, locsRes, locRes] = await Promise.all([
      supabase.from('media').select('*').eq('date_id', id).order('sort_order', { ascending: true }),
      supabase.from('music').select('*').eq('date_id', id).order('created_at', { ascending: true }),
      supabase.from('notes').select('*').eq('date_id', id).order('created_at', { ascending: false }),
      supabase.from('favorites').select('*').eq('user_id', user.id).eq('date_id', id),
      supabase.from('profiles').select('*'),
      supabase.from('locations').select('*').eq('couple_id', d.couple_id).order('name', { ascending: true }),
      d.location_id
        ? supabase.from('locations').select('*').eq('id', d.location_id).maybeSingle()
        : Promise.resolve({ data: null, error: null })
    ]);

    setMedia((mediaRes.data as MediaRow[] | null) ?? []);
    setMusic((musicRes.data as MusicRow[] | null) ?? []);
    setNotes((notesRes.data as NoteRow[] | null) ?? []);
    setFavorite(((favRes.data as FavoriteRow[] | null) ?? []).length > 0);
    const map: Record<string, Profile> = {};
    for (const p of (profilesRes.data as Profile[] | null) ?? []) map[p.id] = p;
    setProfiles(map);
    setAllLocations((locsRes.data as LocationRow[] | null) ?? []);
    setLocation((locRes.data as LocationRow | null) ?? null);
    setLoading(false);
  }, [id, user]);

  useEffect(() => {
    setLoading(true);
    setNotFound(false);
    void load();
  }, [load]);

  useRealtime('dates', coupleId, load);
  useRealtime('media', coupleId, load);
  useRealtime('music', coupleId, load);
  useRealtime('notes', coupleId, load);
  useRealtime('favorites', coupleId, load);
  useRealtime('locations', coupleId, load);

  const toggleFavorite = async () => {
    if (!date || !coupleId || !user) return;
    if (favorite) {
      const { error } = await supabase.from('favorites').delete().eq('user_id', user.id).eq('date_id', date.id);
      if (error) toast(error.message, 'error');
    } else {
      const { error } = await supabase.from('favorites').insert({
        couple_id: coupleId,
        user_id: user.id,
        date_id: date.id
      });
      if (error) toast(error.message, 'error');
    }
    void load();
  };

  const handleUploaded = async (rows: MediaRow[]) => {
    if (!date || !coupleId || !user || rows.length === 0) return;
    await logActivity({
      coupleId,
      userId: user.id,
      action: 'photos_uploaded',
      entityType: 'date',
      entityId: date.id,
      summary: `${profile?.display_name || 'Someone'} uploaded ${rows.length} photo${rows.length === 1 ? '' : 's'} to ${date.title}`
    });
    void notifyPartner({
      coupleId,
      actorId: user.id,
      type: 'photos_added',
      title: '📸 New photos were added',
      body: `${profile?.display_name || 'Your partner'} added ${rows.length} photo${rows.length === 1 ? '' : 's'} to ${date.title}.`,
      link: `/calendar/${date.id}`
    });
    void load();
  };

  const reorderMedia = async (ordered: MediaRow[]) => {
    setMedia(ordered.map((m, i) => ({ ...m, sort_order: i })));
    await Promise.all(ordered.map((m, i) => supabase.from('media').update({ sort_order: i }).eq('id', m.id)));
  };

  const confirmDeleteMedia = async () => {
    if (!pendingMediaDelete) return;
    const target = pendingMediaDelete;
    setPendingMediaDelete(null);
    await removeFromBucket(target.storage_path);
    const { error } = await supabase.from('media').delete().eq('id', target.id);
    if (error) toast(error.message, 'error');
    else toast('Photo deleted', 'success');
    void load();
  };

  const addCompletionMusic = async () => {
    setCompletionMusicError(null);
    const validationError = validateMusicDraft(completionMusicDraft, true);
    if (validationError) {
      setCompletionMusicError(validationError);
      return;
    }
    if (!date || !coupleId || !user) return;
    setCompletionMusicBusy(true);
    try {
      const track = await saveMusicDraft(coupleId, user.id, completionMusicDraft, { dateId: date.id });
      if (track) setMusic((current) => [...current, track]);
      setCompletionMusicDraft(EMPTY_MUSIC_DRAFT);
      toast('Music added to this memory', 'success');
      void load();
    } catch (err) {
      setCompletionMusicError(err instanceof Error ? err.message : 'Could not add music.');
    } finally {
      setCompletionMusicBusy(false);
    }
  };

  const setStatus = async (next: 'completed' | 'cancelled' | 'planned') => {
    if (!date || !coupleId || !user) return;
    setStatusBusy(true);
    try {
      const patch: Record<string, unknown> = { status: next };
      if (next === 'completed') patch.completed_at = new Date().toISOString();
      if (next === 'planned') patch.completed_at = null;

      const { error } = await supabase.from('dates').update(patch).eq('id', date.id);
      if (error) throw new Error(error.message);

      const actor = profile?.display_name || 'Someone';
      if (next === 'completed') {
        await logActivity({
          coupleId,
          userId: user.id,
          action: 'date_completed',
          entityType: 'date',
          entityId: date.id,
          summary: `${actor} marked ${date.title} as completed`
        });
        toast('Saved to memories ', 'success');
        void notifyPartner({
          coupleId,
          actorId: user.id,
          type: 'system',
          title: 'A date was added to Memories',
          body: `${actor} marked "${date.title}" as complete. Your shared scrapbook is updated.`,
          link: `/calendar/${date.id}`
        });
        setCompletionPromptOpen(true);
      } else if (next === 'cancelled') {
        await logActivity({
          coupleId,
          userId: user.id,
          action: 'date_cancelled',
          entityType: 'date',
          entityId: date.id,
          summary: `${actor} cancelled ${date.title}`
        });
        void notifyPartner({
          coupleId,
          actorId: user.id,
          type: 'date_cancelled',
          title: '💔 A date was cancelled',
          body: `${actor} cancelled "${date.title}".`,
          link: `/calendar/${date.id}`
        });
        toast('Date cancelled', 'info');
      } else {
        await logActivity({
          coupleId,
          userId: user.id,
          action: 'date_updated',
          entityType: 'date',
          entityId: date.id,
          summary: `${actor} reopened ${date.title}`
        });
        toast('Date reopened', 'success');
      }
      void load();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not update status.', 'error');
    } finally {
      setStatusBusy(false);
    }
  };

  const deleteDate = async () => {
    if (!date || !coupleId || !user) return;
    setDeleting(true);
    try {
      const paths = [...media.map((m) => m.storage_path), ...music.map((m) => m.storage_path).filter(Boolean) as string[]];
      const { error } = await supabase.from('dates').delete().eq('id', date.id);
      if (error) throw new Error(error.message);
      for (const p of paths) await removeFromBucket(p);
      await logActivity({
        coupleId,
        userId: user.id,
        action: 'date_deleted',
        entityType: 'date',
        entityId: date.id,
        summary: `${profile?.display_name || 'Someone'} deleted ${date.title}`
      });
      toast('Date deleted', 'success');
      navigate('/calendar', { replace: true });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete date.', 'error');
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  if (loading) {
    return (
      <div>
        <PageHeader title="Date" backTo="/calendar" />
        <PageSkeleton label="Opening this date…" />
      </div>
    );
  }

  if (notFound || !date || !coupleId || !user) {
    return (
      <div>
        <PageHeader title="Not found" backTo="/calendar" />
        <p className="rounded-3xl border border-beige bg-white/70 p-6 text-center text-sm text-charcoal-muted">
          This date doesn't exist or you don't have access to it.
        </p>
      </div>
    );
  }

  const meta = DATE_STATUS_META[date.status];
  const isActive = date.status === 'planned' || date.status === 'upcoming';
  const hasPassed = new Date(date.starts_at).getTime() <= Date.now();
  const canDelete = isSuperuser || date.created_by === user.id;

  return (
    <div className="space-y-7 animate-fade-in">
      <PageHeader
        stacked
        title={date.title}
        subtitle={formatDateTime(date.starts_at)}
        backTo="/calendar"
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
              aria-label="Edit date"
            >
              <Pencil className="h-4 w-4" />
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-beige bg-white/80 text-rose-600 shadow-card transition hover:bg-rose-50"
                aria-label="Delete date"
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
          alt={date.title}
          canEdit
          onReorder={(ordered) => void reorderMedia(ordered)}
          onDelete={(item) => setPendingMediaDelete(item)}
        />
        <ImageUploader
          coupleId={coupleId}
          owner={{ dateId: date.id }}
          uploadedBy={user.id}
          nextOrder={media.length}
          onUploaded={(rows) => void handleUploaded(rows)}
          label="Add photos to this date"
        />
      </section>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={meta.badge}>{meta.label}</Badge>
          {date.completed_at && (
            <span className="rounded-full bg-beige px-2.5 py-1 text-xs text-charcoal-light">
              Completed {formatDateTime(date.completed_at)}
            </span>
          )}
        </div>
        <p className="flex items-center gap-2 text-sm text-charcoal-light">
          <CalendarDays className="h-4 w-4 text-rose-400" /> {formatDateTime(date.starts_at)}
        </p>
        {location ? (
          <Link to={`/map/${location.id}`} className="flex items-center gap-2 text-sm font-medium text-rose-600 hover:text-rose-700">
            <MapPin className="h-4 w-4" /> {location.name}
          </Link>
        ) : (
          <p className="text-sm text-charcoal-muted">No location linked yet.</p>
        )}
        {date.description && (
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-charcoal-light">{date.description}</p>
        )}

        {isActive && (
          <div className="pt-1">
            <CountdownCapsule startsAt={date.starts_at} />
          </div>
        )}

        <div className="flex flex-wrap gap-2 border-t border-beige pt-3">
          {date.status !== 'completed' && (
            <Button size="sm" variant="sage" onClick={() => void setStatus('completed')} loading={statusBusy}>
              <CheckCircle2 className="h-4 w-4" /> {hasPassed ? 'Mark date complete' : 'Mark completed'}
            </Button>
          )}
          {date.status === 'completed' && (
            <Button size="sm" variant="sage" onClick={() => setCompletionPromptOpen(true)}>
              <Images className="h-4 w-4" /> Add photos &amp; music
            </Button>
          )}
          {date.status !== 'cancelled' && (
            <Button size="sm" variant="outline" onClick={() => void setStatus('cancelled')} loading={statusBusy}>
              <XCircle className="h-4 w-4" /> Cancel date
            </Button>
          )}
          {(date.status === 'cancelled' || date.status === 'completed') && (
            <Button size="sm" variant="ghost" onClick={() => void setStatus('planned')} loading={statusBusy}>
              <RotateCcw className="h-4 w-4" /> Reopen
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setEditOpen(true)}>
            <Clock className="h-4 w-4" /> Reschedule
          </Button>
        </div>
      </Card>

      <MusicManager
        coupleId={coupleId}
        owner={{ dateId: date.id }}
        userId={user.id}
        tracks={music}
        autoPlayFirstTrack
        onChanged={() => void load()}
      />

      <NotesPanel
        coupleId={coupleId}
        owner={{ dateId: date.id }}
        userId={user.id}
        isSuperuser={isSuperuser}
        notes={notes}
        profiles={profiles}
        onChanged={() => void load()}
        onNoteAdded={() => {
          void logActivity({
            coupleId,
            userId: user.id,
            action: 'note_added',
            entityType: 'date',
            entityId: date.id,
            summary: `${profile?.display_name || 'Someone'} left a note on ${date.title}`
          });
          void notifyPartner({
            coupleId,
            actorId: user.id,
            type: 'note_added',
            title: '💌 A new note was added',
            body: `${profile?.display_name || 'Your partner'} left a note on ${date.title}.`,
            link: `/calendar/${date.id}`
          });
        }}
      />

      {partner && (
        <p className="pb-2 text-center text-xs text-charcoal-muted">
          Shared privately between {profile?.display_name || 'you'} & {partner.display_name}
        </p>
      )}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit date" size="md">
        <DateForm
          coupleId={coupleId}
          userId={user.id}
          actorName={profile?.display_name || 'Someone'}
          locations={allLocations}
          editing={date}
          onCancel={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false);
            void load();
          }}
        />
      </Modal>

      <Modal open={completionPromptOpen} onClose={() => setCompletionPromptOpen(false)} title="Add to your memories?" size="md">
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-charcoal-light">
            Your date is saved in Memories. Add photos and a song to make its scrapbook page yours.
          </p>
          <ImageUploader
            coupleId={coupleId}
            owner={{ dateId: date.id }}
            uploadedBy={user.id}
            nextOrder={media.length}
            onUploaded={(rows) => void handleUploaded(rows)}
            label="Add memory photos"
          />
          <MusicDraftField coupleId={coupleId} value={completionMusicDraft} onChange={setCompletionMusicDraft} />
          {completionMusicError && <p role="alert" className="text-sm text-rose-600">{completionMusicError}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => void addCompletionMusic()}
              loading={completionMusicBusy}
              disabled={!completionMusicDraft.audioFile && !completionMusicDraft.youtubeUrl.trim()}
            >
              Add music
            </Button>
            <Button variant="ghost" onClick={() => setCompletionPromptOpen(false)}>Done for now</Button>
          </div>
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
        title="Delete this date?"
        message="This will permanently delete the date and its photos, music, and notes for both of you."
        confirmLabel="Delete date"
        loading={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void deleteDate()}
      />
    </div>
  );
}
