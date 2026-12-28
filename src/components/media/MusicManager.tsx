import { useEffect, useState } from 'react';
import { Music2, Plus, Trash2, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { removeFromBucket } from '../../lib/storage';
import { EMPTY_MUSIC_DRAFT, saveMusicDraft, validateMusicDraft, type MusicDraft } from '../../lib/music';
import type { MusicRow } from '../../types';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { AudioPlayer } from './AudioPlayer';
import { YouTubeEmbed } from './YouTubeEmbed';
import { MusicDraftField } from './MusicDraftField';
import { useToast } from '../../contexts/ToastContext';

export function MusicManager({
  coupleId,
  owner,
  userId,
  tracks,
  autoPlayFirstTrack = false,
  onChanged
}: {
  coupleId: string;
  owner: { locationId?: string; dateId?: string };
  userId: string;
  tracks: MusicRow[];
  autoPlayFirstTrack?: boolean;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<MusicDraft>(EMPTY_MUSIC_DRAFT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedTrack, setExpandedTrack] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<MusicRow | null>(null);
  const autoPlayTrackId = autoPlayFirstTrack ? tracks[0]?.id : undefined;

  useEffect(() => {
    const first = autoPlayFirstTrack ? tracks[0] : undefined;
    if (first?.source === 'youtube') setExpandedTrack(first.id);
  }, [autoPlayFirstTrack, tracks]);

  const reset = () => {
    setDraft(EMPTY_MUSIC_DRAFT);
    setError(null);
  };

  const submit = async () => {
    setError(null);
    const ownerId = owner.locationId || owner.dateId;
    if (!ownerId) {
      setError('Missing owner.');
      return;
    }

    const validationError = validateMusicDraft(draft, true);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    try {
      await saveMusicDraft(coupleId, userId, draft, owner);
      toast('Music added', 'success');
      reset();
      setAdding(false);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add music.');
    } finally {
      setSaving(false);
    }
  };

  const removeTrack = async (track: MusicRow) => {
    const { error: deleteError } = await supabase.from('music').delete().eq('id', track.id);
    if (deleteError) {
      toast(deleteError.message, 'error');
      return;
    }
    if (track.storage_path) await removeFromBucket(track.storage_path);
    if (track.cover_path) await removeFromBucket(track.cover_path);
    toast('Track removed', 'success');
    onChanged();
  };

  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-charcoal">
          <Music2 className="h-5 w-5 text-rose-400" /> Our soundtrack
        </h2>
        <Button
          size="sm"
          variant={adding ? 'secondary' : 'outline'}
          onClick={() => {
            setAdding((v) => !v);
            if (adding) reset();
          }}
        >
          {adding ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {adding ? 'Close' : 'Add music'}
        </Button>
      </div>
      {autoPlayFirstTrack && (
        <p className="mb-3 text-xs text-charcoal-muted">The first track tries to play automatically when this page opens.</p>
      )}

      {adding && (
        <div className="mb-4 space-y-3 rounded-3xl border border-beige bg-white/80 p-4 shadow-card animate-slide-up">
          <MusicDraftField coupleId={coupleId} value={draft} onChange={setDraft} />
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <Button onClick={() => void submit()} loading={saving} className="w-full">
            Save music
          </Button>
        </div>
      )}

      {tracks.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-sand bg-white/40 px-4 py-5 text-center text-sm text-charcoal-muted">
          Add a song that reminds you of this date or place.
        </p>
      ) : (
        <div className="space-y-2.5">
          {tracks.map((track) => (
            <div key={track.id} className="space-y-2">
              {track.source === 'upload' && track.storage_path ? (
                <div className="flex items-center gap-2">
                  <AudioPlayer
                    path={track.storage_path}
                    title={track.title}
                    artist={track.artist}
                    autoPlay={track.id === autoPlayTrackId}
                    className="flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => setPendingRemove(track)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-beige/70 text-charcoal-muted transition hover:bg-rose-100 hover:text-rose-600"
                    aria-label={`Remove ${track.title}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-beige bg-white/80 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-charcoal">{track.title}</p>
                      <p className="truncate text-xs text-charcoal-muted">
                        {track.source === 'youtube' ? 'YouTube music' : track.artist || 'Uploaded audio'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setExpandedTrack(expandedTrack === track.id ? null : track.id)}
                      >
                        {expandedTrack === track.id ? 'Hide' : 'Play'}
                      </Button>
                      <button
                        type="button"
                        onClick={() => setPendingRemove(track)}
                        className="flex h-11 w-11 items-center justify-center rounded-full bg-beige/70 text-charcoal-muted transition hover:bg-rose-100 hover:text-rose-600"
                        aria-label={`Remove ${track.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  {expandedTrack === track.id && track.youtube_url && (
                    <div className="mt-3 animate-fade-in">
                      <YouTubeEmbed url={track.youtube_url} title={track.title} autoPlay={track.id === autoPlayTrackId} />
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={Boolean(pendingRemove)}
        title="Remove this song?"
        message={`"${pendingRemove?.title ?? ''}" will be removed for both of you.`}
        confirmLabel="Remove song"
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) void removeTrack(pendingRemove);
          setPendingRemove(null);
        }}
      />
    </section>
  );
}
