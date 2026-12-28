import { parseYouTubeId } from '../../lib/utils';

/** Official YouTube iframe embed. Does not bypass restrictions or extract audio. */
export function YouTubeEmbed({ url, title, autoPlay = false }: { url: string; title: string; autoPlay?: boolean }) {
  const id = parseYouTubeId(url);
  if (!id) {
    return (
      <div className="rounded-2xl border border-beige bg-beige/40 p-4 text-sm text-charcoal-muted">
        This YouTube link could not be embedded. Use a standard watch, youtu.be, or shorts URL.
      </div>
    );
  }
  let startSeconds = 0;
  let endSeconds: number | null = null;
  try {
    const savedUrl = new URL(url);
    startSeconds = Number(savedUrl.searchParams.get('tryst_start')) || 0;
    const endValue = savedUrl.searchParams.get('tryst_end');
    endSeconds = endValue ? Number(endValue) : null;
  } catch {
    // A valid YouTube ID can still be embedded without an optional saved segment.
  }
  const params = new URLSearchParams({ rel: '0', playsinline: '1', autoplay: autoPlay ? '1' : '0' });
  if (startSeconds > 0) params.set('start', String(Math.floor(startSeconds)));
  if (endSeconds !== null && endSeconds > startSeconds) params.set('end', String(Math.floor(endSeconds)));
  return (
    <div className="overflow-hidden rounded-2xl border border-beige bg-black shadow-card">
      <div className="aspect-video w-full">
        <iframe
          className="h-full w-full"
          src={`https://www.youtube.com/embed/${id}?${params.toString()}`}
          title={title}
          allow="autoplay; accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    </div>
  );
}
