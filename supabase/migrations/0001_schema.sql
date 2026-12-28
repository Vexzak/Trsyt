-- ============================================================================
-- TRYST — 0001 Schema
-- Private couples date planner. Exactly two authorized accounts per couple.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ── Shared updated_at trigger ────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ── couples ──────────────────────────────────────────────────────────────────
create table public.couples (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Our Story' check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger couples_set_updated_at
  before update on public.couples
  for each row execute function public.set_updated_at();

-- ── profiles (1:1 with auth.users) ───────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null default 'Lovebird' check (char_length(display_name) between 1 and 60),
  role text not null default 'member' check (role in ('superuser', 'member')),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ── couple_members (each user belongs to exactly one couple) ─────────────────
create table public.couple_members (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  member_role text not null default 'partner' check (member_role in ('owner', 'partner')),
  joined_at timestamptz not null default now(),
  unique (couple_id, user_id)
);

create index couple_members_couple_idx on public.couple_members(couple_id);
create index couple_members_user_idx on public.couple_members(user_id);

-- ── invites (server-side allowlist + invitation onboarding) ──────────────────
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  email text not null,
  token uuid not null unique default gen_random_uuid(),
  invited_by uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index invites_email_idx on public.invites(lower(email));
create index invites_couple_idx on public.invites(couple_id);
create index invites_status_idx on public.invites(status);

-- ── locations (places, saved spots, visited spots & dream destinations) ─────
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  name text not null check (char_length(name) between 1 and 120),
  address text,
  description text,
  why_here text,
  country text,
  category text not null default 'saved'
    check (category in ('upcoming', 'visited', 'saved', 'dream', 'hold')),
  latitude double precision check (latitude is null or (latitude between -90 and 90)),
  longitude double precision check (longitude is null or (longitude between -180 and 180)),
  estimated_budget numeric(12, 2) check (estimated_budget is null or estimated_budget >= 0),
  target_date date,
  converted_at timestamptz,
  converted_date_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index locations_couple_idx on public.locations(couple_id);
create index locations_category_idx on public.locations(couple_id, category);
create index locations_created_at_idx on public.locations(created_at desc);

create trigger locations_set_updated_at
  before update on public.locations
  for each row execute function public.set_updated_at();

-- ── dates ────────────────────────────────────────────────────────────────────
create table public.dates (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  location_id uuid references public.locations(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null check (char_length(title) between 1 and 140),
  description text,
  starts_at timestamptz not null,
  status text not null default 'planned'
    check (status in ('planned', 'upcoming', 'completed', 'rescheduled', 'cancelled')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index dates_couple_idx on public.dates(couple_id);
create index dates_starts_at_idx on public.dates(couple_id, starts_at);
create index dates_location_idx on public.dates(location_id);
create index dates_status_idx on public.dates(couple_id, status);

create trigger dates_set_updated_at
  before update on public.dates
  for each row execute function public.set_updated_at();

alter table public.locations
  add constraint locations_converted_date_fk
  foreign key (converted_date_id) references public.dates(id) on delete set null;

-- ── media (images attached to a location and/or a date) ──────────────────────
create table public.media (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  location_id uuid references public.locations(id) on delete cascade,
  date_id uuid references public.dates(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  storage_path text not null unique,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  caption text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint media_has_owner check (location_id is not null or date_id is not null)
);

create index media_couple_idx on public.media(couple_id);
create index media_location_idx on public.media(location_id, sort_order);
create index media_date_idx on public.media(date_id, sort_order);

-- ── music (uploaded audio or official YouTube embeds) ────────────────────────
create table public.music (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  location_id uuid references public.locations(id) on delete cascade,
  date_id uuid references public.dates(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null check (char_length(title) between 1 and 140),
  artist text,
  source text not null check (source in ('upload', 'youtube')),
  storage_path text,
  youtube_url text,
  cover_path text,
  created_at timestamptz not null default now(),
  constraint music_has_owner check (location_id is not null or date_id is not null),
  constraint music_source_fields check (
    (source = 'upload' and storage_path is not null and youtube_url is null)
    or (source = 'youtube' and youtube_url is not null and storage_path is null)
  )
);

create index music_couple_idx on public.music(couple_id);
create index music_location_idx on public.music(location_id);
create index music_date_idx on public.music(date_id);

-- ── notes (shared private notes on dates & locations) ────────────────────────
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  location_id uuid references public.locations(id) on delete cascade,
  date_id uuid references public.dates(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete restrict,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notes_has_owner check (location_id is not null or date_id is not null)
);

create index notes_couple_idx on public.notes(couple_id);
create index notes_location_idx on public.notes(location_id, created_at desc);
create index notes_date_idx on public.notes(date_id, created_at desc);

create trigger notes_set_updated_at
  before update on public.notes
  for each row execute function public.set_updated_at();

-- ── favorites ────────────────────────────────────────────────────────────────
create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  location_id uuid references public.locations(id) on delete cascade,
  date_id uuid references public.dates(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint favorites_one_target check (
    (location_id is not null and date_id is null)
    or (location_id is null and date_id is not null)
  )
);

create unique index favorites_user_location_uniq
  on public.favorites(user_id, location_id) where location_id is not null;
create unique index favorites_user_date_uniq
  on public.favorites(user_id, date_id) where date_id is not null;
create index favorites_couple_idx on public.favorites(couple_id);

-- ── notifications (in-app inbox + delivery tracking + dedupe) ────────────────
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  type text not null check (type in (
    'date_created', 'date_rescheduled', 'date_cancelled', 'date_reminder',
    'location_added', 'photos_added', 'note_added', 'dream_added',
    'security', 'system'
  )),
  title text not null check (char_length(title) between 1 and 160),
  body text,
  link text,
  data jsonb not null default '{}'::jsonb,
  dedupe_key text unique,
  read_at timestamptz,
  email_sent_at timestamptz,
  email_error text,
  push_sent_at timestamptz,
  push_error text,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications(user_id, created_at desc);
create index notifications_couple_idx on public.notifications(couple_id, created_at desc);
create index notifications_unread_idx on public.notifications(user_id) where read_at is null;

-- ── activity_logs (shared activity feed) ─────────────────────────────────────
create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id uuid,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index activity_logs_couple_idx on public.activity_logs(couple_id, created_at desc);

-- ── push_subscriptions ───────────────────────────────────────────────────────
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  couple_id uuid not null references public.couples(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  failure_count integer not null default 0,
  last_failure_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions(user_id);

create trigger push_subscriptions_set_updated_at
  before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

-- ── login_events (security / session audit) ──────────────────────────────────
create table public.login_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  email text,
  session_id text,
  event_type text not null check (event_type in (
    'login', 'failed_login', 'logout', 'password_change', 'password_reset',
    'email_change', 'session_revoked', 'session_revoked_all',
    'unauthorized_signup', 'invite_created', 'invite_accepted', 'invite_revoked'
  )),
  device_label text,
  browser text,
  os text,
  user_agent text,
  is_recognized boolean not null default false,
  is_new_device boolean not null default false,
  alert_sent_at timestamptz,
  alert_error text,
  revoked_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index login_events_user_idx on public.login_events(user_id, created_at desc);
create index login_events_created_idx on public.login_events(created_at desc);
create index login_events_session_idx on public.login_events(session_id);

-- ── notification_preferences (ordinary prefs; security alerts are always on) ─
create table public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  email_enabled boolean not null default true,
  push_enabled boolean not null default true,
  new_dates boolean not null default true,
  new_locations boolean not null default true,
  new_media boolean not null default true,
  new_notes boolean not null default true,
  reminders boolean not null default true,
  updated_at timestamptz not null default now()
);

create trigger notification_preferences_set_updated_at
  before update on public.notification_preferences
  for each row execute function public.set_updated_at();
