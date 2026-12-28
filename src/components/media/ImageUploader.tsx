import { useRef, useState } from 'react';
import { ImagePlus, Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { uploadToBucket } from '../../lib/storage';
import type { MediaRow } from '../../types';

const MAX_IMAGE_MB = 15;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif'];

export async function uploadDateImages(files: File[], coupleId: string, dateId: string, uploadedBy: string, nextOrder = 0): Promise<MediaRow[]> {
  const created: MediaRow[] = [];
  for (const [index, file] of files.entries()) {
    if (!ACCEPTED.includes(file.type) && !/\.(heic|heif)$/i.test(file.name)) throw new Error(`${file.name} is not a supported image type.`);
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) throw new Error(`${file.name} is larger than ${MAX_IMAGE_MB} MB.`);
    const upload = await uploadToBucket(coupleId, 'dates', file, dateId);
    if ('error' in upload) throw new Error(upload.error);
    const { data, error } = await supabase.from('media').insert({
      couple_id: coupleId, date_id: dateId, uploaded_by: uploadedBy,
      storage_path: upload.path, mime_type: file.type || null, size_bytes: file.size,
      sort_order: nextOrder + index
    }).select('*').single();
    if (error || !data) throw new Error(error?.message || 'Could not save photo.');
    created.push(data as MediaRow);
  }
  return created;
}

export function ImageUploader({
  coupleId,
  owner,
  uploadedBy,
  nextOrder,
  onUploaded,
  label = 'Add photos',
  compact = false
}: {
  coupleId: string;
  owner: { locationId?: string; dateId?: string };
  uploadedBy: string;
  nextOrder: number;
  onUploaded: (rows: MediaRow[]) => void;
  label?: string;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setBusy(true);
    const files = Array.from(fileList);
    const created: MediaRow[] = [];

    try {
      let order = nextOrder;
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setProgress(`Uploading ${i + 1} of ${files.length}…`);

        if (!ACCEPTED.includes(file.type) && !/\.(heic|heif)$/i.test(file.name)) {
          throw new Error(`${file.name} is not a supported image type.`);
        }
        if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
          throw new Error(`${file.name} is larger than ${MAX_IMAGE_MB} MB.`);
        }

        const ownerId = owner.locationId || owner.dateId;
        if (!ownerId) throw new Error('Missing owner for upload.');

        const upload = await uploadToBucket(coupleId, owner.locationId ? 'locations' : 'dates', file, ownerId);
        if ('error' in upload) throw new Error(upload.error);

        const { data, error: insertError } = await supabase
          .from('media')
          .insert({
            couple_id: coupleId,
            location_id: owner.locationId ?? null,
            date_id: owner.dateId ?? null,
            uploaded_by: uploadedBy,
            storage_path: upload.path,
            mime_type: file.type || null,
            size_bytes: file.size,
            sort_order: order
          })
          .select('*')
          .single();

        if (insertError || !data) throw new Error(insertError?.message || 'Could not save photo.');
        created.push(data as MediaRow);
        order += 1;
      }
      onUploaded(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
      if (created.length > 0) onUploaded(created);
    } finally {
      setBusy(false);
      setProgress('');
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED.join(',') + ',.heic,.heif'}
        multiple
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        className={
          compact
            ? 'inline-flex h-9 items-center gap-1.5 rounded-full border border-beige bg-white/80 px-3.5 text-xs font-medium text-charcoal-light transition hover:bg-white disabled:opacity-60'
            : 'flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-sand bg-white/50 px-4 py-4 text-sm font-medium text-charcoal-light transition hover:border-rose-300 hover:bg-rose-50/40 disabled:opacity-60'
        }
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
        {busy ? progress || 'Uploading…' : label}
      </button>
      {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
