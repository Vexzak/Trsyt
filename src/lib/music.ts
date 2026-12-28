import { parseYouTubeId } from './utils';
import { supabase } from './supabase';
import { removeFromBucket, uploadToBucket } from './storage';
import type { MusicRow } from '../types';

export const ACCEPTED_AUDIO = ['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm'];
export const MAX_AUDIO_MB = 25;

export interface MusicDraft {
  source: 'youtube' | 'upload';
  youtubeUrl: string;
  audioFile: File | null;
  startAt: string;
  endAt: string;
}

export const EMPTY_MUSIC_DRAFT: MusicDraft = {
  source: 'youtube',
  youtubeUrl: '',
  audioFile: null,
  startAt: '0:00',
  endAt: ''
};

export function parseMusicTime(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parts = trimmed.split(':');
  if (parts.length < 2 || parts.length > 3 || parts.some((part) => !/^\d+$/.test(part))) return null;
  const numbers = parts.map(Number);
  if (numbers.slice(1).some((part) => part > 59)) return null;
  return numbers.length === 2 ? numbers[0] * 60 + numbers[1] : numbers[0] * 3600 + numbers[1] * 60 + numbers[2];
}

function audioFileError(file: File): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase();
  const extensionMime = extension === 'mp3' ? 'audio/mpeg' : extension === 'm4a' ? 'audio/mp4' : `audio/${extension}`;
  if (!ACCEPTED_AUDIO.includes(file.type) && !ACCEPTED_AUDIO.includes(extensionMime)) {
    return 'Unsupported audio format. Try MP3, M4A, AAC, WAV, or OGG.';
  }
  if (file.size > MAX_AUDIO_MB * 1024 * 1024) return `Audio files must be under ${MAX_AUDIO_MB} MB.`;
  return null;
}

export function validateMusicDraft(draft: MusicDraft, requireContent = false): string | null {
  if (draft.source === 'upload') {
    if (!draft.audioFile) return requireContent ? 'Choose an audio file to upload.' : null;
    return audioFileError(draft.audioFile);
  }

  if (!draft.youtubeUrl.trim()) return requireContent ? 'Paste a YouTube music link.' : null;
  if (!parseYouTubeId(draft.youtubeUrl)) return 'Enter a valid YouTube URL (watch, youtu.be, or shorts).';

  const start = draft.startAt.trim() ? parseMusicTime(draft.startAt) : 0;
  const end = draft.endAt.trim() ? parseMusicTime(draft.endAt) : null;
  if (start === null) return 'Enter the start time as minutes:seconds, such as 0:30.';
  if (draft.endAt.trim() && end === null) return 'Enter the end time as minutes:seconds, such as 1:45.';
  if (end !== null && end <= start) return 'The end time must be after the start time.';
  return null;
}

export async function uploadAudioTrack(
  coupleId: string,
  userId: string,
  file: File,
  owner: { dateId?: string; locationId?: string }
): Promise<MusicRow> {
  const ownerId = owner.dateId || owner.locationId;
  if (!ownerId) throw new Error('Missing music owner.');
  const fileError = audioFileError(file);
  if (fileError) throw new Error(fileError);

  const upload = await uploadToBucket(coupleId, 'music', file, ownerId);
  if ('error' in upload) throw new Error(upload.error);

  const title = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 120) || 'Uploaded music';
  const { data, error } = await supabase
    .from('music')
    .insert({
      couple_id: coupleId,
      date_id: owner.dateId ?? null,
      location_id: owner.locationId ?? null,
      created_by: userId,
      title,
      artist: null,
      source: 'upload',
      storage_path: upload.path,
      youtube_url: null
    })
    .select('*')
    .single();

  if (error || !data) {
    await removeFromBucket(upload.path);
    throw new Error(error?.message || 'Could not save the uploaded music.');
  }
  return data as MusicRow;
}

export async function saveYouTubeTrack(
  coupleId: string,
  userId: string,
  draft: MusicDraft,
  owner: { dateId?: string; locationId?: string }
): Promise<MusicRow> {
  const ownerId = owner.dateId || owner.locationId;
  if (!ownerId) throw new Error('Missing music owner.');
  const validationError = validateMusicDraft(draft, true);
  if (validationError) throw new Error(validationError);

  const url = new URL(draft.youtubeUrl.trim());
  const startSeconds = draft.startAt.trim() ? parseMusicTime(draft.startAt) ?? 0 : 0;
  const endSeconds = draft.endAt.trim() ? parseMusicTime(draft.endAt) : null;
  url.searchParams.set('tryst_start', String(startSeconds));
  if (endSeconds !== null) url.searchParams.set('tryst_end', String(endSeconds));
  else url.searchParams.delete('tryst_end');

  const { data, error } = await supabase
    .from('music')
    .insert({
      couple_id: coupleId,
      date_id: owner.dateId ?? null,
      location_id: owner.locationId ?? null,
      created_by: userId,
      title: 'YouTube music',
      artist: null,
      source: 'youtube',
      storage_path: null,
      youtube_url: url.toString()
    })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message || 'Could not save the YouTube link.');
  return data as MusicRow;
}

export async function saveMusicDraft(
  coupleId: string,
  userId: string,
  draft: MusicDraft,
  owner: { dateId?: string; locationId?: string }
): Promise<MusicRow | null> {
  const error = validateMusicDraft(draft);
  if (error) throw new Error(error);
  if (draft.source === 'upload') {
    return draft.audioFile ? uploadAudioTrack(coupleId, userId, draft.audioFile, owner) : null;
  }
  return draft.youtubeUrl.trim() ? saveYouTubeTrack(coupleId, userId, draft, owner) : null;
}
