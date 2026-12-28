-- ============================================================================
-- TRYST — 0005 Superuser bootstrap + realtime publication
-- ============================================================================

-- Ensure the designated owner account has the SUPERUSER role and a couple.
-- Safe to run repeatedly: if the auth user does not exist yet, it does nothing
-- (create the user first, then re-run or let the auth trigger provision it).
do $$
declare
  v_uid uuid;
begin
  select id into v_uid from auth.users where lower(email) = 'iamprogod17@gmail.com' limit 1;
  if v_uid is not null then
    perform public.bootstrap_superuser();
  end if;
end;
$$;

-- Realtime: broadcast row changes so both partners see updates instantly.
-- (RLS still applies to realtime subscriptions.)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.locations;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.dates;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.media;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.music;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.notes;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.favorites;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.notifications;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.activity_logs;
    exception when duplicate_object then null; end;
  end if;
end;
$$;
