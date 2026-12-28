import { useEffect, useRef, useState } from 'react';

interface PlayerLike {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  destroy: () => void;
}

interface YouTubeApi {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      playerVars: Record<string, number | string>;
      events: { onReady: (event: { target: PlayerLike }) => void };
    }
  ) => PlayerLike;
}

type YouTubeWindow = Window & { YT?: YouTubeApi; onYouTubeIframeAPIReady?: () => void };

let apiPromise: Promise<YouTubeApi> | null = null;

function loadYouTubeApi(): Promise<YouTubeApi> {
  const win = window as YouTubeWindow;
  if (win.YT) return Promise.resolve(win.YT);
  if (apiPromise) return apiPromise;

  const pending = new Promise<YouTubeApi>((resolve, reject) => {
    const previousReady = win.onYouTubeIframeAPIReady;
    const script = document.querySelector<HTMLScriptElement>('script[data-tryst-youtube-api]') ?? document.createElement('script');
    const timeout = window.setTimeout(() => reject(new Error('YouTube preview took too long to load.')), 15000);
    win.onYouTubeIframeAPIReady = () => {
      previousReady?.();
      window.clearTimeout(timeout);
      if (win.YT) resolve(win.YT);
      else reject(new Error('YouTube preview is unavailable.'));
    };
    if (!script.src) {
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.dataset.trystYoutubeApi = 'true';
      script.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('YouTube preview could not load.'));
      };
      document.head.appendChild(script);
    }
  }).catch((error: unknown) => {
    apiPromise = null;
    throw error;
  });
  apiPromise = pending;
  return pending;
}

export function prepareYouTubeClipPreview(): void {
  void loadYouTubeApi().catch(() => undefined);
}

export function YouTubeClipPreview({ videoId, start, end }: { videoId: string; start: number; end: number }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<PlayerLike | null>(null);
  const startRef = useRef(start);
  const endRef = useRef(end);
  const skipEndCheckUntilRef = useRef(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    startRef.current = start;
    endRef.current = end;
    if (playerRef.current) {
      skipEndCheckUntilRef.current = Date.now() + 700;
      playerRef.current.seekTo(start, true);
      playerRef.current.playVideo();
    }
  }, [start, end]);

  useEffect(() => {
    let cancelled = false;
    void loadYouTubeApi().then((api) => {
      if (cancelled || !containerRef.current) return;
      playerRef.current = new api.Player(containerRef.current, {
        videoId,
        playerVars: {
          autoplay: 1,
          controls: 1,
          enablejsapi: 1,
          playsinline: 1,
          start: Math.floor(startRef.current),
          end: Math.floor(endRef.current),
          origin: window.location.origin
        },
        events: {
          onReady: ({ target }) => {
            target.seekTo(startRef.current, true);
            target.playVideo();
          }
        }
      });
    }).catch(() => setError(true));

    return () => {
      cancelled = true;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [videoId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (player && Date.now() >= skipEndCheckUntilRef.current && player.getCurrentTime() >= endRef.current) player.pauseVideo();
    }, 250);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="overflow-hidden rounded-xl bg-charcoal">
      <div ref={containerRef} className="aspect-video w-full" />
      {error && <p className="px-3 py-2 text-xs text-white/80">YouTube preview could not start. Use the player controls to try again.</p>}
    </div>
  );
}
