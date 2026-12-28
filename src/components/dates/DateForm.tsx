import { useEffect, useState } from 'react';
import { CalendarHeart, ImagePlus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { DATE_STATUS_CHOICES, DATE_STATUS_META, formatDateTime, fromDateTimeLocal, toDateTimeLocal } from '../../lib/utils';
import { logActivity } from '../../lib/activity';
import { notifyPartner } from '../../lib/notifications';
import type { DateRow, DateStatus, LocationRow, MusicRow } from '../../types';
import { Input, Select, Textarea } from '../ui/Input';
import { Button } from '../ui/Button';
import { useToast } from '../../contexts/ToastContext';
import { PlaceField, type Pin } from './PlaceField';
import { uploadDateImages } from '../media/ImageUploader';
import { MusicManager } from '../media/MusicManager';
import { EMPTY_MUSIC_DRAFT, saveMusicDraft, validateMusicDraft, type MusicDraft } from '../../lib/music';
import { MusicDraftField } from '../media/MusicDraftField';

export function DateForm({
  coupleId,
  userId,
  actorName,
  locations,
  editing,
  defaultDate,
  defaultLocationId,
  onSaved,
  onCancel
}: {
  coupleId: string;
  userId: string;
  actorName: string;
  locations: Pick<LocationRow, 'id' | 'name'>[];
  editing?: DateRow | null;
  defaultDate?: Date | null;
  defaultLocationId?: string | null;
  onSaved: (date: DateRow) => void;
  onCancel: () => void;
}) {
  const { toast } = useToast();
  const defaultStart = () => {
    if (editing) return toDateTimeLocal(editing.starts_at);
    const base = defaultDate ? new Date(defaultDate) : new Date();
    base.setHours(18, 0, 0, 0);
    return toDateTimeLocal(base);
  };

  const [title, setTitle] = useState(editing?.title ?? '');
  const [startsAt, setStartsAt] = useState(defaultStart);
  const [description, setDescription] = useState(editing?.description ?? '');
  const [status, setStatus] = useState<DateStatus>(
    !editing || editing.status === 'upcoming' ? 'planned' : editing.status
  );
  const [saving, setSaving] = useState(false);
  const [placeImages, setPlaceImages] = useState<File[]>([]);
  const [musicDraft, setMusicDraft] = useState<MusicDraft>(EMPTY_MUSIC_DRAFT);
  const [createdDate, setCreatedDate] = useState<DateRow | null>(null);
  const [createdMusic, setCreatedMusic] = useState<MusicRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [newPlaces, setNewPlaces] = useState<Pick<LocationRow, 'id' | 'name'>[]>([]);
  // Places saved from this form, until the page's own list catches up.
  const places = [...locations, ...newPlaces.filter((p) => !locations.some((l) => l.id === p.id))];

  const initialPlaceId = editing?.location_id ?? defaultLocationId ?? null;
  // null until the field is touched, so the current place shows even if the list loads late.
  const [typed, setTyped] = useState<string | null>(null);
  const where = typed ?? places.find((p) => p.id === initialPlaceId)?.name ?? '';
  const sameName = (name: string) => name.trim().toLowerCase() === where.trim().toLowerCase();
  const match =
    typed === null
      ? places.find((p) => p.id === initialPlaceId)
      : where.trim()
        ? places.find((p) => sameName(p.name))
        : undefined;
  const matchId = match?.id ?? null;
  const [pin, setPin] = useState<Pin | null>(null);
  const [pinChanged, setPinChanged] = useState(false);

  const refreshCreatedMusic = async (dateId: string) => {
    const { data, error: musicError } = await supabase
      .from('music')
      .select('*')
      .eq('date_id', dateId)
      .order('created_at', { ascending: true });
    if (musicError) {
      toast(musicError.message, 'error');
      return;
    }
    setCreatedMusic((data as MusicRow[] | null) ?? []);
  };

  const changeWhere = (next: string) => setTyped(next);

  // Show a saved place's pin. A pin the user just set is left alone.
  useEffect(() => {
    if (pinChanged) return;
    setPin(null);
    if (!matchId) return;
    let stale = false;
    void supabase
      .from('locations')
      .select('latitude, longitude')
      .eq('id', matchId)
      .maybeSingle()
      .then(({ data }) => {
        if (!stale && data && typeof data.latitude === 'number' && typeof data.longitude === 'number') {
          setPin({ lat: data.latitude, lng: data.longitude });
        }
      });
    return () => {
      stale = true;
    };
  }, [matchId, pinChanged]);

  /** The typed text becomes a saved place, so no extra database field is needed. */
  const resolvePlace = async (): Promise<{ id: string; name: string } | null> => {
    // Untouched: keep whatever the date already had.
    if (typed === null && !pinChanged) return initialPlaceId ? { id: initialPlaceId, name: where } : null;

    const name = where.trim() || (pin ? pin.address?.split(',')[0]?.trim() || 'Pinned spot' : '');
    if (!name) return null;
    const coords = pin ? { latitude: pin.lat, longitude: pin.lng, ...(pin.address ? { address: pin.address } : {}) } : null;
    // A saved place's pin can be moved from here, never erased.

    if (match) {
      if (pinChanged && coords) {
        const { error: pinError } = await supabase
          .from('locations')
          .update(coords)
          .eq('id', match.id);
        if (pinError) throw new Error(pinError.message);
      }
      return match;
    }

    const { data, error: placeError } = await supabase
      .from('locations')
      .insert({ name: name.slice(0, 120), category: 'saved', ...(coords ?? {}), couple_id: coupleId, created_by: userId })
      .select('id, name')
      .single();
    if (placeError || !data) throw new Error(placeError?.message || 'Could not save the place.');

    const place = data as { id: string; name: string };
    // Remembered straight away so a retry reuses it instead of adding a twin.
    setNewPlaces((prev) => [...prev, place]);
    setTyped(place.name);
    await logActivity({
      coupleId,
      userId,
      action: 'location_added',
      entityType: 'location',
      entityId: place.id,
      summary: `${actorName} pinned ${place.name}`
    });
    return place;
  };

  const submit = async () => {
    setError(null);
    if (!title.trim()) {
      setError('Give this date a name.');
      return;
    }
    if (!startsAt) {
      setError('Choose a date and time.');
      return;
    }
    const musicError = validateMusicDraft(musicDraft);
    if (musicError) {
      setError(musicError);
      return;
    }

    setSaving(true);
    try {
      const newStartsAt = fromDateTimeLocal(startsAt);
      const place = await resolvePlace();
      const payload = {
        title: title.trim(),
        location_id: place?.id ?? null,
        starts_at: newStartsAt,
        description: description.trim() || null,
        status,
        completed_at: status === 'completed' ? editing?.completed_at ?? new Date().toISOString() : null
      };

      if (editing) {
        const timeChanged = new Date(editing.starts_at).getTime() !== new Date(newStartsAt).getTime();
        const { data, error: updateError } = await supabase
          .from('dates')
          .update(payload)
          .eq('id', editing.id)
          .select('*')
          .single();
        if (updateError || !data) throw new Error(updateError?.message || 'Could not update date.');

        const updated = data as DateRow;
        if (placeImages.length > 0) {
          try {
            await uploadDateImages(placeImages, coupleId, updated.id, userId);
          } catch (err) {
            toast(err instanceof Error ? `Date saved, but a photo could not be added: ${err.message}` : 'Date saved, but a photo could not be added.', 'error');
          }
        }
        if (musicDraft.audioFile || musicDraft.youtubeUrl.trim()) {
          try {
            await saveMusicDraft(coupleId, userId, musicDraft, { dateId: updated.id });
          } catch (err) {
            toast(err instanceof Error ? `Date saved, but music could not be added: ${err.message}` : 'Date saved, but music could not be added.', 'error');
          }
        }
        const locName = place?.name;

        if (status === 'cancelled' && editing.status !== 'cancelled') {
          await logActivity({
            coupleId,
            userId,
            action: 'date_cancelled',
            entityType: 'date',
            entityId: updated.id,
            summary: `${actorName} cancelled ${updated.title}`
          });
          void notifyPartner({
            coupleId,
            actorId: userId,
            type: 'date_cancelled',
            title: '💔 A date was cancelled',
            body: `${actorName} cancelled "${updated.title}".`,
            link: `/calendar/${updated.id}`
          });
        } else if (timeChanged || (status === 'rescheduled' && editing.status !== 'rescheduled')) {
          await logActivity({
            coupleId,
            userId,
            action: 'date_rescheduled',
            entityType: 'date',
            entityId: updated.id,
            summary: `${actorName} rescheduled ${updated.title} to ${formatDateTime(updated.starts_at)}`
          });
          void notifyPartner({
            coupleId,
            actorId: userId,
            type: 'date_rescheduled',
            title: '📅 A date was rescheduled',
            body: `${actorName} moved "${updated.title}" to ${formatDateTime(updated.starts_at)}.`,
            link: `/calendar/${updated.id}`
          });
        } else if (status === 'completed' && editing.status !== 'completed') {
          await logActivity({
            coupleId,
            userId,
            action: 'date_completed',
            entityType: 'date',
            entityId: updated.id,
            summary: `${actorName} marked ${updated.title} as completed${locName ? ` at ${locName}` : ''}`
          });
        } else {
          await logActivity({
            coupleId,
            userId,
            action: 'date_updated',
            entityType: 'date',
            entityId: updated.id,
            summary: `${actorName} updated ${updated.title}`
          });
        }
        toast('Date updated', 'success');
        onSaved(updated);
      } else {
        const { data, error: insertError } = await supabase
          .from('dates')
          .insert({ ...payload, couple_id: coupleId, created_by: userId })
          .select('*')
          .single();
        if (insertError || !data) throw new Error(insertError?.message || 'Could not create date.');

        const created = data as DateRow;
        if (placeImages.length > 0) {
          try {
            await uploadDateImages(placeImages, coupleId, created.id, userId);
          } catch (err) {
            toast(err instanceof Error ? `Date planned, but a photo could not be added: ${err.message}` : 'Date planned, but a photo could not be added.', 'error');
          }
        }
        const uploadedMusic: MusicRow[] = [];
        if (musicDraft.audioFile || musicDraft.youtubeUrl.trim()) {
          try {
            const track = await saveMusicDraft(coupleId, userId, musicDraft, { dateId: created.id });
            if (track) uploadedMusic.push(track);
          } catch (err) {
            toast(err instanceof Error ? `Date planned, but music could not be added: ${err.message}` : 'Date planned, but music could not be added.', 'error');
          }
        }
        const locName = place?.name;
        await logActivity({
          coupleId,
          userId,
          action: 'date_created',
          entityType: 'date',
          entityId: created.id,
          summary: `${actorName} planned ${created.title}${locName ? ` at ${locName}` : ''}`
        });
        void notifyPartner({
          coupleId,
          actorId: userId,
          type: 'date_created',
          title: '❤️ You have a new date planned!',
          body: `${actorName} added a new date to Tryst. ${created.title}${locName ? ` · ${locName}` : ''} · ${formatDateTime(created.starts_at)}`,
          link: `/calendar/${created.id}`
        });
        toast('Date planned', 'success');
        setCreatedMusic(uploadedMusic);
        setCreatedDate(created);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  };

  if (createdDate) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-charcoal-light">
          <span className="font-semibold text-charcoal">{createdDate.title}</span> is planned. Add music now, or open the date to continue.
        </p>
        <MusicManager
          coupleId={coupleId}
          owner={{ dateId: createdDate.id }}
          userId={userId}
          tracks={createdMusic}
          onChanged={() => void refreshCreatedMusic(createdDate.id)}
        />
        <div className="flex justify-end pt-1">
          <Button type="button" onClick={() => onSaved(createdDate)}>Open date</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      <Input label="What" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Sunset picnic" required />
      <PlaceField
        text={where}
        onTextChange={changeWhere}
        pin={pin}
        onPinChange={(next) => {
          setPin(next);
          setPinChanged(next !== null);
        }}
        removable={pinChanged}
        suggestions={places.map((p) => p.name)}
      />
      <Input label="When" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
      <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as DateStatus)}>
        {DATE_STATUS_CHOICES.map((s) => (
          <option key={s} value={s}>
            {DATE_STATUS_META[s].label}
          </option>
        ))}
      </Select>
      <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Plans, ideas, what to bring…" rows={3} />
      <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-sand bg-white/50 px-4 py-3 text-sm text-charcoal-light transition hover:border-rose-300 hover:bg-rose-50/40">
        <ImagePlus className="h-5 w-5 shrink-0 text-rose-500" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-charcoal">Add date photos <span className="font-normal text-muted">(optional)</span></span>
          <span className="block truncate text-xs text-muted">{placeImages.length ? placeImages.map((file) => file.name).join(', ') : 'Add photos to this date'}</span>
        </span>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/gif,.heic,.heif" multiple className="sr-only" onChange={(event) => setPlaceImages(Array.from(event.target.files ?? []))} />
      </label>
      <MusicDraftField coupleId={coupleId} value={musicDraft} onChange={setMusicDraft} />
      {error && <p className="rounded-2xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{error}</p>}
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="hidden items-center gap-1.5 text-xs text-charcoal-muted sm:flex">
          <CalendarHeart className="h-3.5 w-3.5" /> Photos and music can be added here or later.
        </span>
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void submit()} loading={saving}>
            {editing ? 'Save changes' : 'Plan this date'}
          </Button>
        </div>
      </div>
    </div>
  );
}
