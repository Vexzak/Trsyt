import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2 } from 'lucide-react';
import { getSignedUrl } from '../../lib/storage';
import { cn } from '../../lib/utils';

function fmt(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Compact custom audio player for uploaded tracks. Playback starts on tap. */
export function AudioPlayer({
  path,
  title,
  artist,
  autoPlay = false,
  className
}: {
  path: string;
  title: string;
  artist?: string | null;
  autoPlay?: boolean;
  className?: string;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
  }, []);

  useEffect(() => {
    let active = true;
    setUrl(null);
    setError(null);
    getSignedUrl(path).then((signed) => {
      if (!active) return;
      if (signed) setUrl(signed);
      else setError('Could not load audio.');
    });
    return () => {
      active = false;
    };
  }, [path]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !url || !autoPlay) return;
    let active = true;
    void audio.play().then(() => {
      if (active) setPlaying(true);
    }).catch(() => {
      if (active) setError('Tap play to start audio. Your browser blocked autoplay.');
    });
    return () => {
      active = false;
    };
  }, [url, autoPlay]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setCurrent(audio.currentTime);
    const onMeta = () => setDuration(audio.duration || 0);
    const onEnd = () => {
      setPlaying(false);
      setCurrent(0);
    };
    const onErr = () => setError('Playback failed.');
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('ended', onEnd);
    audio.addEventListener('error', onErr);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('ended', onEnd);
      audio.removeEventListener('error', onErr);
    };
  }, [url]);

  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio || !url) return;
    try {
      if (playing) {
        audio.pause();
        setPlaying(false);
      } else {
        await audio.play();
        setPlaying(true);
      }
    } catch {
      setError('Tap again to allow playback.');
      setPlaying(false);
    }
  };

  return (
    <div className={cn('flex items-center gap-3 rounded-2xl border border-beige bg-white/80 p-3', className)}>
      {url && <audio ref={audioRef} src={url} preload="metadata" />}
      <button
        type="button"
        onClick={() => void toggle()}
        disabled={!url}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-500 text-white shadow-card transition hover:bg-rose-600 disabled:opacity-50"
        aria-label={playing ? `Pause ${title}` : `Play ${title}`}
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-charcoal">{title}</p>
        <p className="truncate text-xs text-charcoal-muted">{artist || 'Our song'}</p>
        <div className="mt-1.5 flex items-center gap-2">
          <div
            className="h-1.5 flex-1 cursor-pointer overflow-hidden rounded-full bg-beige"
            onClick={(e) => {
              const audio = audioRef.current;
              if (!audio || !duration) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              audio.currentTime = ratio * duration;
              setCurrent(audio.currentTime);
            }}
          >
            <div
              className="h-full rounded-full bg-rose-400 transition-[width]"
              style={{ width: `${duration ? Math.min(100, (current / duration) * 100) : 0}%` }}
            />
          </div>
          <span className="w-16 shrink-0 text-right text-[10px] tabular-nums text-charcoal-muted">
            {fmt(current)} / {fmt(duration)}
          </span>
        </div>
        {error && <p className="mt-1 text-[11px] text-rose-600">{error}</p>}
      </div>
      <Volume2 className="hidden h-4 w-4 shrink-0 text-charcoal-muted sm:block" />
    </div>
  );
}
