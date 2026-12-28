import { useEffect, useState } from 'react';
import { getSignedUrl } from '../lib/storage';

export function useSignedUrl(path: string | null | undefined): { url: string | null; loading: boolean } {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(path));

  useEffect(() => {
    let active = true;
    if (!path) {
      setUrl(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    getSignedUrl(path)
      .then((signed) => {
        if (!active) return;
        setUrl(signed);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [path]);

  return { url, loading };
}
