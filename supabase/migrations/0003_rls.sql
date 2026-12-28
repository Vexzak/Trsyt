-- ============================================================================
-- TRYST — 0003 Row Level Security
-- Every private table is locked to the two members of the same couple.
-- Superuser-only tables (invites, login audit) are restricted further.
-- ============================================================================

alter table public.couples enable row level security;
alter table public.profiles enable row level security;
alter table public.couple_members enable row level security;
alter table public.invites enable row level security;
alter table public.locations enable row level security;
alter table public.dates enable row level security;
alter table public.media enable row level security;
alter table public.music enable row level security;
alter table public.notes enable row level security;
alter table public.favorites enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_logs enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.login_events enable row level security;
alter table public.notification_preferences enable row level security;

-- Force RLS for table owners too (service_role bypasses via BYPASSRLS).
alter table public.couples force row level security;
alter table public.locations force row level security;
alter table public.dates force row level security;
alter table public.media force row level security;
alter table public.music force row level security;
alter table public.notes force row level security;
alter table public.favorites force row level security;
alter table public.notifications force row level security;
alter table public.activity_logs force row level security;
alter table public.login_events force row level security;

-- ── couples ──────────────────────────────────────────────────────────────────
drop policy if exists "couples_select_members" on public.couples;
create policy "couples_select_members" on public.couples
  for select to authenticated
  using (public.is_couple_member(id));

drop policy if exists "couples_update_members" on public.couples;
create policy "couples_update_members" on public.couples
  for update to authenticated
  using (public.is_couple_member(id))
  with check (public.is_couple_member(id));

-- ── profiles ─────────────────────────────────────────────────────────────────
drop policy if exists "profiles_select_own_or_partner" on public.profiles;
create policy "profiles_select_own_or_partner" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.shares_couple(id) or public.is_superuser());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ── couple_members (managed through security-definer RPCs only) ──────────────
drop policy if exists "couple_members_select_members" on public.couple_members;
create policy "couple_members_select_members" on public.couple_members
  for select to authenticated
  using (public.is_couple_member(couple_id) or user_id = auth.uid() or public.is_superuser());

-- ── invites (superuser read; mutations via admin RPCs) ───────────────────────
drop policy if exists "invites_select_superuser" on public.invites;
create policy "invites_select_superuser" on public.invites
  for select to authenticated
  using (public.is_superuser() and public.is_couple_member(couple_id));

-- ── locations ────────────────────────────────────────────────────────────────
drop policy if exists "locations_select_members" on public.locations;
create policy "locations_select_members" on public.locations
  for select to authenticated
  using (public.is_couple_member(couple_id));

drop policy if exists "locations_insert_members" on public.locations;
create policy "locations_insert_members" on public.locations
  for insert to authenticated
  with check (public.is_couple_member(couple_id) and created_by = auth.uid());

drop policy if exists "locations_update_members" on public.locations;
create policy "locations_update_members" on public.locations
  for update to authenticated
  using (public.is_couple_member(couple_id))
  with check (public.is_couple_member(couple_id));

drop policy if exists "locations_delete_members" on public.locations;
create policy "locations_delete_members" on public.locations
  for delete to authenticated
  using (public.is_couple_member(couple_id));

-- ── dates ────────────────────────────────────────────────────────────────────
drop policy if exists "dates_select_members" on public.dates;
create policy "dates_select_members" on public.dates
  for select to authenticated
  using (public.is_couple_member(couple_id));

drop policy if exists "dates_insert_members" on public.dates;
create policy "dates_insert_members" on public.dates
  for insert to authenticated
  with check (public.is_couple_member(couple_id) and created_by = auth.uid());

drop policy if exists "dates_update_members" on public.dates;
create policy "dates_update_members" on public.dates
  for update to authenticated
  using (public.is_couple_member(couple_id))
  with check (public.is_couple_member(couple_id));

drop policy if exists "dates_delete_members" on public.dates;
create policy "dates_delete_members" on public.dates
  for delete to authenticated
  using (public.is_couple_member(couple_id));

-- ── media ────────────────────────────────────────────────────────────────────
drop policy if exists "media_select_members" on public.media;
create policy "media_select_members" on public.media
  for select to authenticated
  using (public.is_couple_member(couple_id));

drop policy if exists "media_insert_members" on public.media;
create policy "media_insert_members" on public.media
  for insert to authenticated
  with check (public.is_couple_member(couple_id) and uploaded_by = auth.uid());

drop policy if exists "media_update_members" on public.media;
create policy "media_update_members" on public.media
  for update to authenticated
  using (public.is_couple_member(couple_id))
  with check (public.is_couple_member(couple_id));

drop policy if exists "media_delete_members" on public.media;
create policy "media_delete_members" on public.media
  for delete to authenticated
  using (public.is_couple_member(couple_id));

-- ── music ────────────────────────────────────────────────────────────────────
drop policy if exists "music_select_members" on public.music;
create policy "music_select_members" on public.music
  for select to authenticated
  using (public.is_couple_member(couple_id));

drop policy if exists "music_insert_members" on public.music;
create policy "music_insert_members" on public.music
  for insert to authenticated
  with check (public.is_couple_member(couple_id) and created_by = auth.uid());

drop policy if exists "music_update_members" on public.music;
create policy "music_update_members" on public.music
  for update to authenticated
  using (public.is_couple_member(couple_id))
  with check (public.is_couple_member(couple_id));

drop policy if exists "music_delete_members" on public.music;
create policy "music_delete_members" on public.music
  for delete to authenticated
  using (public.is_couple_member(couple_id));

-- ── notes ────────────────────────────────────────────────────────────────────
drop policy if exists "notes_select_members" on public.notes;
create policy "notes_select_members" on public.notes
  for select to authenticated
  using (public.is_couple_member(couple_id));

drop policy if exists "notes_insert_members" on public.notes;
create policy "notes_insert_members" on public.notes
  for insert to authenticated
  with check (public.is_couple_member(couple_id) and author_id = auth.uid());

drop policy if exists "notes_update_own" on public.notes;
create policy "notes_update_own" on public.notes
  for update to authenticated
  using (public.is_couple_member(couple_id) and author_id = auth.uid())
  with check (public.is_couple_member(couple_id) and author_id = auth.uid());

drop policy if exists "notes_delete_own_or_superuser" on public.notes;
create policy "notes_delete_own_or_superuser" on public.notes
  for delete to authenticated
  using (public.is_couple_member(couple_id) and (author_id = auth.uid() or public.is_superuser()));

-- ── favorites ────────────────────────────────────────────────────────────────
drop policy if exists "favorites_select_members" on public.favorites;
create policy "favorites_select_members" on public.favorites
  for select to authenticated
  using (public.is_couple_member(couple_id));

drop policy if exists "favorites_insert_own" on public.favorites;
create policy "favorites_insert_own" on public.favorites
  for insert to authenticated
  with check (public.is_couple_member(couple_id) and user_id = auth.uid());

drop policy if exists "favorites_delete_own" on public.favorites;
create policy "favorites_delete_own" on public.favorites
  for delete to authenticated
  using (public.is_couple_member(couple_id) and user_id = auth.uid());

-- ── notifications ────────────────────────────────────────────────────────────
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select to authenticated
  using (user_id = auth.uid() and public.is_couple_member(couple_id));

drop policy if exists "notifications_insert_for_couple" on public.notifications;
create policy "notifications_insert_for_couple" on public.notifications
  for insert to authenticated
  with check (
    public.is_couple_member(couple_id)
    and exists (
      select 1 from public.couple_members cm
      where cm.couple_id = notifications.couple_id and cm.user_id = notifications.user_id
    )
  );

drop policy if exists "notifications_update_own" on public.notifications;
create policy "notifications_update_own" on public.notifications
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "notifications_delete_own" on public.notifications;
create policy "notifications_delete_own" on public.notifications
  for delete to authenticated
  using (user_id = auth.uid());

-- ── activity_logs (append-only shared feed) ──────────────────────────────────
drop policy if exists "activity_logs_select_members" on public.activity_logs;
create policy "activity_logs_select_members" on public.activity_logs
  for select to authenticated
  using (public.is_couple_member(couple_id));

drop policy if exists "activity_logs_insert_members" on public.activity_logs;
create policy "activity_logs_insert_members" on public.activity_logs
  for insert to authenticated
  with check (public.is_couple_member(couple_id) and user_id = auth.uid());

-- ── push_subscriptions (own devices only) ────────────────────────────────────
drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own" on public.push_subscriptions
  for insert to authenticated
  with check (user_id = auth.uid() and public.is_couple_member(couple_id));

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own" on public.push_subscriptions
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own" on public.push_subscriptions
  for delete to authenticated
  using (user_id = auth.uid());

-- ── login_events (superuser audit; own history; writes via RPC/service role) ──
drop policy if exists "login_events_select_own_or_superuser" on public.login_events;
create policy "login_events_select_own_or_superuser" on public.login_events
  for select to authenticated
  using (public.is_superuser() or user_id = auth.uid());

-- ── notification_preferences (own row only) ──────────────────────────────────
drop policy if exists "notification_preferences_select_own" on public.notification_preferences;
create policy "notification_preferences_select_own" on public.notification_preferences
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "notification_preferences_insert_own" on public.notification_preferences;
create policy "notification_preferences_insert_own" on public.notification_preferences
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "notification_preferences_update_own" on public.notification_preferences;
create policy "notification_preferences_update_own" on public.notification_preferences
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
