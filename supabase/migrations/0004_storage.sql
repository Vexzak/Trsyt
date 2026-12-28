-- ============================================================================
-- TRYST — 0004 Storage bucket + RLS policies
-- Private bucket. Files are stored under "<couple_id>/<owner_type>/<uuid>.<ext>".
-- Only the two members of that couple can read or write their folder.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'tryst-media',
  'tryst-media',
  false,
  52428800, -- 50 MB per file
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif',
    'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm'
  ]
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "tryst_media_select_members" on storage.objects;
create policy "tryst_media_select_members" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'tryst-media'
    and (storage.foldername(name))[1] = public.current_couple_id()::text
    and public.is_couple_member((storage.foldername(name))[1]::uuid)
  );

drop policy if exists "tryst_media_insert_members" on storage.objects;
create policy "tryst_media_insert_members" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'tryst-media'
    and (storage.foldername(name))[1] = public.current_couple_id()::text
    and public.is_couple_member((storage.foldername(name))[1]::uuid)
  );

drop policy if exists "tryst_media_update_members" on storage.objects;
create policy "tryst_media_update_members" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'tryst-media'
    and (storage.foldername(name))[1] = public.current_couple_id()::text
    and public.is_couple_member((storage.foldername(name))[1]::uuid)
  )
  with check (
    bucket_id = 'tryst-media'
    and (storage.foldername(name))[1] = public.current_couple_id()::text
    and public.is_couple_member((storage.foldername(name))[1]::uuid)
  );

drop policy if exists "tryst_media_delete_members" on storage.objects;
create policy "tryst_media_delete_members" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'tryst-media'
    and (storage.foldername(name))[1] = public.current_couple_id()::text
    and public.is_couple_member((storage.foldername(name))[1]::uuid)
  );
