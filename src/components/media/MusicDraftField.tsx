import { useEffect, useState } from 'react';
import { Bookmark, LoaderCircle, Music2, Search, Upload, Youtube } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ACCEPTED_AUDIO, MAX_AUDIO_MB, parseMusicTime, type MusicDraft } from '../../lib/music';
import { parseYouTubeId } from '../../lib/utils';
import { prepareYouTubeClipPreview, YouTubeClipPreview } from './YouTubeClipPreview';

type CatalogTab = 'for-you' | 'trending' | 'saved';
interface VideoItem {
  id: string;
  title: string;
  channel: string;
  thumbnail: string;
  duration: number;
}
interface YouTubeVideoResponse {
  items?: Array<{
    id?: string;
    snippet?: {
      title?: string;
      channelTitle?: string;
      thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
    };
    contentDetails?: { duration?: string };
  }>;
  error?: { message?: string };
}
interface YouTubeSearchResponse {
  items?: Array<{
    id?: { videoId?: string };
    snippet?: {
      title?: string;
      channelTitle?: string;
      thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
    };
  }>;
  error?: { message?: string };
}

const tabs: Array<{ id: CatalogTab; label: string }> = [
  { id: 'for-you', label: 'For you' },
  { id: 'trending', label: 'Trending' },
  { id: 'saved', label: 'Saved' }
];

function durationInSeconds(value = ''): number {
  const match = value.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  return Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
}

function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

function apiError(payload: { error?: { message?: string } }, fallback: string): Error {
  return new Error(payload.error?.message || fallback);
}

async function fetchPopularMusic(key: string, regionCode: string): Promise<VideoItem[]> {
  const params = new URLSearchParams({
    part: 'snippet,contentDetails',
    chart: 'mostPopular',
    regionCode,
    videoCategoryId: '10',
    maxResults: '15',
    key
  });
  const response = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params}`);
  const payload = await response.json() as YouTubeVideoResponse;
  if (!response.ok) throw apiError(payload, 'Could not load music videos.');
  return (payload.items ?? []).flatMap((item) => item.id ? [{
    id: item.id,
    title: item.snippet?.title ?? 'YouTube music',
    channel: item.snippet?.channelTitle ?? 'YouTube',
    thumbnail: item.snippet?.thumbnails?.medium?.url ?? item.snippet?.thumbnails?.default?.url ?? '',
    duration: durationInSeconds(item.contentDetails?.duration)
  }] : []);
}

async function fetchVideosById(key: string, ids: string[]): Promise<VideoItem[]> {
  if (!ids.length) return [];
  const params = new URLSearchParams({ part: 'snippet,contentDetails', id: ids.join(','), key });
  const response = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params}`);
  const payload = await response.json() as YouTubeVideoResponse;
  if (!response.ok) throw apiError(payload, 'Could not load these music videos.');
  return (payload.items ?? []).flatMap((item) => item.id ? [{
    id: item.id,
    title: item.snippet?.title ?? 'YouTube music',
    channel: item.snippet?.channelTitle ?? 'YouTube',
    thumbnail: item.snippet?.thumbnails?.medium?.url ?? item.snippet?.thumbnails?.default?.url ?? '',
    duration: durationInSeconds(item.contentDetails?.duration)
  }] : []);
}

async function searchVideos(key: string, query: string): Promise<VideoItem[]> {
  const params = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoEmbeddable: 'true',
    maxResults: '15',
    q: query,
    key
  });
  const response = await fetch(`https://www.googleapis.com/youtube/v3/search?${params}`);
  const payload = await response.json() as YouTubeSearchResponse;
  if (!response.ok) throw apiError(payload, 'YouTube search failed.');
  const items = (payload.items ?? []).flatMap((item) => {
    const id = item.id?.videoId;
    if (!id) return [];
    return [{
      id,
      title: item.snippet?.title ?? 'YouTube music',
      channel: item.snippet?.channelTitle ?? 'YouTube',
      thumbnail: item.snippet?.thumbnails?.medium?.url ?? item.snippet?.thumbnails?.default?.url ?? '',
      duration: 0
    }];
  });
  const details = await fetchVideosById(key, items.map((item) => item.id));
  const byId = new Map(details.map((item) => [item.id, item]));
  return items.map((item) => ({ ...item, duration: byId.get(item.id)?.duration ?? 0 }));
}

export function MusicDraftField({
  value,
  onChange,
  coupleId
}: {
  value: MusicDraft;
  onChange: (next: MusicDraft) => void;
  coupleId: string;
}) {
  useEffect(() => {
    prepareYouTubeClipPreview();
  }, []);

  const [tab, setTab] = useState<CatalogTab>('for-you');
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<VideoItem[]>([]);
  const [selectedVideo, setSelectedVideo] = useState<VideoItem | null>(null);
  const [clipLength, setClipLength] = useState(30);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const selectVideo = (video: VideoItem) => {
    const length = Math.min(30, video.duration || 30);
    setSelectedVideo(video);
    setClipLength(length);
    onChange({
      ...value,
      youtubeUrl: `https://www.youtube.com/watch?v=${video.id}`,
      startAt: '0:00',
      endAt: formatTime(length)
    });
  };

  const searchYouTube = async () => {
    const query = search.trim();
    if (!query) return;
    const key = import.meta.env.VITE_YOUTUBE_API_KEY;
    if (!key) {
      setSearchError('Add VITE_YOUTUBE_API_KEY to .env and restart Tryst to search music.');
      return;
    }
    setTab('for-you');
    setSearching(true);
    setSearchError(null);
    try {
      setResults(await searchVideos(key, query));
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'YouTube search failed.');
    } finally {
      setSearching(false);
    }
  };

  const loadTab = async (nextTab: CatalogTab) => {
    setTab(nextTab);
    setSearching(true);
    setSearchError(null);
    setResults([]);
    const key = import.meta.env.VITE_YOUTUBE_API_KEY;
    if (!key) {
      setSearchError('Add VITE_YOUTUBE_API_KEY to .env and restart Tryst to browse music.');
      setSearching(false);
      return;
    }
    try {
      if (nextTab === 'for-you') {
        setResults(await fetchPopularMusic(key, 'PH'));
      } else if (nextTab === 'trending') {
        setResults(await fetchPopularMusic(key, 'US'));
      } else {
        const { data, error } = await supabase
          .from('music')
          .select('youtube_url, created_at')
          .eq('couple_id', coupleId)
          .eq('source', 'youtube')
          .order('created_at', { ascending: false })
          .limit(50);
        if (error) throw new Error(error.message);
        const ids = [...new Set((data ?? []).flatMap((row) => {
          const id = row.youtube_url ? parseYouTubeId(row.youtube_url) : null;
          return id ? [id] : [];
        }))];
        setResults(await fetchVideosById(key, ids));
      }
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Could not load music.');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    void loadTab('for-you');
    // Load the default catalog once when this picker opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentId = parseYouTubeId(value.youtubeUrl);
  const duration = selectedVideo?.id === currentId ? selectedVideo.duration : 0;
  const start = parseMusicTime(value.startAt) ?? 0;
  const clip = Math.min(clipLength, duration || clipLength);
  const maxStart = Math.max(0, duration - clip);

  return (
    <div className="space-y-3 rounded-2xl border border-dashed border-sand bg-white/50 p-3">
      <div className="flex items-center gap-2 text-sm font-medium text-charcoal">
        <Music2 className="h-4 w-4 text-rose-500" /> Add music <span className="font-normal text-muted">(optional)</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onChange({ ...value, source: 'youtube' })}
          className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm transition ${
            value.source === 'youtube' ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-beige bg-white text-charcoal-light'
          }`}
        >
          <Youtube className="h-4 w-4" /> YouTube music
        </button>
        <button
          type="button"
          onClick={() => onChange({ ...value, source: 'upload' })}
          className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-3 text-sm transition ${
            value.source === 'upload' ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-beige bg-white text-charcoal-light'
          }`}
        >
          <Upload className="h-4 w-4" /> Upload audio
        </button>
      </div>

      {value.source === 'youtube' ? (
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              aria-label="Search YouTube music"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void searchYouTube();
                }
              }}
              placeholder="Search music"
              className="min-w-0 flex-1 rounded-xl border border-beige bg-white px-3 py-2.5 text-sm text-charcoal outline-none placeholder:text-charcoal-muted focus:border-rose-300 focus:ring-2 focus:ring-rose-100"
            />
            <button
              type="button"
              onClick={() => void searchYouTube()}
              disabled={searching || !search.trim()}
              className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 text-sm font-medium text-white disabled:opacity-60"
            >
              {searching ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              Search
            </button>
          </div>

          <div className="flex gap-1 rounded-xl bg-rose-50 p-1">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void loadTab(item.id)}
                className={`flex-1 rounded-lg px-2 py-2 text-xs font-medium transition ${
                  tab === item.id ? 'bg-white text-rose-700 shadow-sm' : 'text-charcoal-muted hover:text-charcoal'
                }`}
              >
                {item.id === 'saved' && <Bookmark className="mr-1 inline h-3.5 w-3.5" />}{item.label}
              </button>
            ))}
          </div>

          {searching ? (
            <div className="flex items-center justify-center gap-2 py-5 text-sm text-charcoal-muted">
              <LoaderCircle className="h-4 w-4 animate-spin" /> Finding music…
            </div>
          ) : searchError ? (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{searchError}</p>
          ) : results.length > 0 ? (
            <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-beige bg-white p-1.5">
              {results.map((video) => (
                <button
                  key={video.id}
                  type="button"
                  onClick={() => selectVideo(video)}
                  className={`flex w-full items-center gap-3 rounded-lg p-2 text-left transition ${currentId === video.id ? 'bg-rose-50' : 'hover:bg-rose-50'}`}
                >
                  {video.thumbnail ? <img src={video.thumbnail} alt="" className="h-11 w-16 shrink-0 rounded-md object-cover" /> : <Youtube className="h-8 w-8 shrink-0 text-rose-500" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-charcoal">{video.title}</span>
                    <span className="block truncate text-xs text-charcoal-muted">{video.channel}</span>
                  </span>
                  {video.duration > 0 && <span className="shrink-0 text-xs text-charcoal-muted">{formatTime(video.duration)}</span>}
                </button>
              ))}
            </div>
          ) : (
            <p className="py-2 text-center text-xs text-charcoal-muted">
              {tab === 'saved' ? 'Songs you have added to dates and places will show here.' : 'Search for a song, or open a music tab to browse.'}
            </p>
          )}

          {selectedVideo && selectedVideo.id === currentId && duration > 0 ? (
            <div className="space-y-2 rounded-xl border border-rose-100 bg-white p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-charcoal">Choose the music part</p>
                  <p className="truncate text-xs text-charcoal-muted">{selectedVideo.title}</p>
                </div>
                <select
                  aria-label="Music clip length"
                  value={clipLength}
                  onChange={(event) => {
                    const nextLength = Math.min(Number(event.target.value), duration);
                    const nextStart = Math.min(start, Math.max(0, duration - nextLength));
                    setClipLength(nextLength);
                    onChange({ ...value, startAt: formatTime(nextStart), endAt: formatTime(nextStart + nextLength) });
                  }}
                  className="rounded-lg border border-beige bg-white px-2 py-1.5 text-xs text-charcoal"
                >
                  {[15, 30, 40].filter((length) => length <= duration).map((length) => (
                    <option key={length} value={length}>{length} sec</option>
                  ))}
                  {!([15, 30, 40].some((length) => length === clipLength)) && <option value={clipLength}>{clipLength} sec</option>}
                </select>
              </div>

              <div className="relative h-9 overflow-hidden rounded-full bg-rose-50 px-2">
                <div className="absolute inset-y-0 flex items-center gap-[5px] px-2" aria-hidden="true">
                  {Array.from({ length: 32 }, (_, index) => (
                    <span key={index} className="w-1 rounded-full bg-rose-200" style={{ height: `${8 + ((index * 17) % 19)}px` }} />
                  ))}
                </div>
                <div
                  className="absolute inset-y-1 rounded-full border-2 border-rose-500 bg-white/70"
                  style={{ left: `${(start / duration) * 100}%`, width: `${Math.max((clip / duration) * 100, 5)}%` }}
                  aria-hidden="true"
                />
              <span
                className="pointer-events-none absolute left-0 top-1/2 z-10 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-rose-600 bg-white shadow-sm"
                style={{ left: `${maxStart > 0 ? (Math.min(start, maxStart) / maxStart) * 100 : 0}%` }}
                aria-hidden="true"
              />
                <input
                  aria-label="Select where the music clip starts"
                  type="range"
                  min="0"
                  max={maxStart}
                  step="1"
                  value={Math.min(start, maxStart)}
                  onChange={(event) => {
                    const nextStart = Number(event.target.value);
                    onChange({ ...value, startAt: formatTime(nextStart), endAt: formatTime(nextStart + clip) });
                  }}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </div>
              <div className="flex items-center justify-between text-xs text-charcoal-muted">
                <span>Start {formatTime(start)}</span>
                <span className="font-medium text-rose-700">{formatTime(start)} – {formatTime(start + clip)}</span>
                <span>{formatTime(duration)}</span>
              </div>
              <YouTubeClipPreview videoId={selectedVideo.id} start={start} end={start + clip} />
            </div>
          ) : (
            <p className="text-xs text-charcoal-muted">Select a song above to choose the part that plays.</p>
          )}
        </div>
      ) : (
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-beige bg-white px-3 py-2.5 text-sm text-charcoal-light transition hover:border-rose-300">
          <Upload className="h-4 w-4 shrink-0 text-rose-500" />
          <span className="min-w-0 flex-1 truncate">{value.audioFile?.name ?? `Choose audio · up to ${MAX_AUDIO_MB} MB`}</span>
          <input
            type="file"
            accept={`${ACCEPTED_AUDIO.join(',')},.mp3,.m4a,.aac,.wav,.ogg`}
            className="sr-only"
            onChange={(event) => onChange({ ...value, audioFile: event.target.files?.[0] ?? null })}
          />
        </label>
      )}
    </div>
  );
}
