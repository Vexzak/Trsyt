import { supabase, MEDIA_BUCKET } from './supabase';

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

function sanitizeFileName(name: string): string {
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot).toLowerCase().replace(/[^a-z0-9.]/g, '') : '';
  return `${crypto.randomUUID()}${ext || '.bin'}`;
}

export async function uploadToBucket(
  coupleId: string,
  folder: 'locations' | 'dates' | 'music' | 'covers' | 'avatars',
  file: File,
  ownerId: string
): Promise<{ path: string } | { error: string }> {
  const path = `${coupleId}/${folder}/${ownerId}/${sanitizeFileName(file.name)}`;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type || undefined
  });
  if (error) return { error: error.message };
  return { path };
}

export async function getSignedUrl(path: string, expiresIn = 3600): Promise<string | null> {
  const cached = signedUrlCache.get(path);
  if (cached && cached.expiresAt > Date.now() + 30_000) return cached.url;

  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(path, expiresIn);
  if (error || !data?.signedUrl) return null;
  signedUrlCache.set(path, { url: data.signedUrl, expiresAt: Date.now() + expiresIn * 1000 });
  return data.signedUrl;
}

export async function removeFromBucket(path: string): Promise<void> {
  signedUrlCache.delete(path);
  await supabase.storage.from(MEDIA_BUCKET).remove([path]);
}

export function invalidateSignedUrl(path: string): void {
  signedUrlCache.delete(path);
}
