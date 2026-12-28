import { ImageOff } from 'lucide-react';
import { useSignedUrl } from '../../hooks/useSignedUrl';
import { cn } from '../../lib/utils';

export function StorageImage({
  path,
  alt,
  className,
  imgClassName,
  onClick
}: {
  path: string | null | undefined;
  alt: string;
  className?: string;
  imgClassName?: string;
  onClick?: () => void;
}) {
  const { url, loading } = useSignedUrl(path);

  return (
    <div className={cn('relative overflow-hidden bg-beige/70', className)} onClick={onClick}>
      {loading && <div className="absolute inset-0 animate-pulse bg-beige" />}
      {!loading && url && (
        <img
          src={url}
          alt={alt}
          loading="lazy"
          draggable={false}
          className={cn('h-full w-full object-cover', imgClassName)}
        />
      )}
      {!loading && !url && (
        <div className="flex h-full w-full items-center justify-center text-charcoal-muted">
          <ImageOff className="h-6 w-6 opacity-50" />
        </div>
      )}
    </div>
  );
}
