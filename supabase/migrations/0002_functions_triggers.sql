-- ============================================================================
-- TRYST — 0002 Helper functions, auth triggers, admin RPCs
-- ============================================================================

-- ── Membership helpers ───────────────────────────────────────────────────────
create or replace function public.current_couple_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select couple_id from public.couple_members where user_id = auth.uid() limit 1;
$$;

create or replace function public.is_superuser()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'superuser'
  );
$$;

create or replace function public.is_couple_member(p_couple_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.couple_members
    where couple_id = p_couple_id and user_id = auth.uid()
  );
$$;

create or replace function public.shares_couple(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.couple_members me
    join public.couple_members them on them.couple_id = me.couple_id
    where me.user_id = auth.uid() and them.user_id = p_user_id
  );
$$;

-- ── Signup allowlist (runs BEFORE a new auth.users row is created) ───────────
create or replace function public.enforce_signup_allowlist()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(new.email, ''));
  v_superuser text := lower(coalesce(current_setting('app.superuser_email', true), 'iamprogod17@gmail.com'));
begin
  -- This trigger is installed on the project's shared auth.users table. Only
  -- signup requests explicitly belonging to Tryst should use Tryst's allowlist.
  if new.raw_user_meta_data->>'app' is distinct from 'tryst' then
    return new;
  end if;

  if v_email = '' then
    raise exception 'TRYST_INVITE_ONLY: An email address is required.';
  end if;

  if v_email = v_superuser then
    return new;
  end if;

  if exists (
    select 1 from public.invites
    where lower(email) = v_email
      and status = 'pending'
      and expires_at > now()
  ) then
    return new;
  end if;

  raise exception 'TRYST_INVITE_ONLY: Registration is invitation-only.';
end;
$$;

-- ── New user provisioning: profile, prefs, couple, invite acceptance ─────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(new.email, ''));
  v_superuser text := lower(coalesce(current_setting('app.superuser_email', true), 'iamprogod17@gmail.com'));
  v_role text := case when v_email = v_superuser then 'superuser' else 'member' end;
  v_name text := nullif(trim(coalesce(new.raw_user_meta_data->>'display_name', split_part(v_email, '@', 1))), '');
  v_couple_id uuid;
  v_invite public.invites%rowtype;
begin
  -- Other apps can share this Supabase project without getting Tryst profiles.
  if new.raw_user_meta_data->>'app' is distinct from 'tryst' then
    return new;
  end if;

  insert into public.profiles (id, email, display_name, role)
  values (new.id, v_email, coalesce(v_name, 'Lovebird'), v_role)
  on conflict (id) do nothing;

  insert into public.notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  if v_role = 'superuser' then
    -- Bootstrap the single shared couple for the owner.
    select couple_id into v_couple_id from public.couple_members where user_id = new.id limit 1;
    if v_couple_id is null then
      insert into public.couples (name) values ('Our Story') returning id into v_couple_id;
      insert into public.couple_members (couple_id, user_id, member_role)
      values (v_couple_id, new.id, 'owner');
    end if;
  else
    select * into v_invite
    from public.invites
    where lower(email) = v_email and status = 'pending' and expires_at > now()
    order by created_at desc
    limit 1;

    if found then
      insert into public.couple_members (couple_id, user_id, member_role)
      values (v_invite.couple_id, new.id, 'partner')
      on conflict (user_id) do nothing;

      update public.invites
      set status = 'accepted', accepted_at = now()
      where id = v_invite.id;

      insert into public.login_events (user_id, email, event_type, device_label, metadata)
      values (new.id, v_email, 'invite_accepted', 'Invitation', jsonb_build_object('invite_id', v_invite.id));
    end if;
  end if;

  return new;
end;
$$;

-- ── Email change audit ───────────────────────────────────────────────────────
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(coalesce(new.email, '')) <> lower(coalesce(old.email, '')) then
    -- Only audit email changes for accounts provisioned in Tryst.
    if not exists (select 1 from public.profiles where id = new.id) then
      return new;
    end if;

    update public.profiles
      set email = lower(new.email)
      where id = new.id;

    insert into public.login_events (user_id, email, event_type, device_label, metadata)
    values (new.id, lower(new.email), 'email_change', 'Account', jsonb_build_object('old_email', old.email, 'new_email', new.email));

    insert into public.notifications (couple_id, user_id, type, title, body, link, dedupe_key, data)
    select cm.couple_id, p.id, 'security', 'Account email changed',
           coalesce(old.email, 'An account') || ' changed email to ' || lower(new.email) || '.',
           '/security', 'security-email-change-' || new.id || '-' || extract(epoch from now())::text,
           jsonb_build_object('event', 'email_change')
    from public.profiles p
    join public.couple_members cm on cm.user_id = p.id
    where p.role = 'superuser';
  end if;
  return new;
end;
$$;

-- ── Role / email escalation guard on profiles ────────────────────────────────
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Service role / direct SQL (no JWT) is allowed to change role & email.
  if auth.uid() is not null then
    if new.role is distinct from old.role then
      raise exception 'Only the server can change a member role.';
    end if;
    if lower(new.email) <> lower(old.email) then
      raise exception 'Email can only be changed through Supabase Auth.';
    end if;
  end if;
  return new;
end;
$$;

-- Attach auth triggers (safe to run as postgres in Supabase migrations).
drop trigger if exists tryst_enforce_signup_allowlist on auth.users;
create trigger tryst_enforce_signup_allowlist
  before insert on auth.users
  for each row execute function public.enforce_signup_allowlist();

drop trigger if exists tryst_handle_new_user on auth.users;
create trigger tryst_handle_new_user
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists tryst_handle_user_email_change on auth.users;
create trigger tryst_handle_user_email_change
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

drop trigger if exists profiles_protect_fields on public.profiles;
create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ── Secure superuser bootstrap (for an auth user created via dashboard/API) ──
create or replace function public.bootstrap_superuser()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_couple_id uuid;
begin
  select id into v_uid from auth.users where lower(email) = 'iamprogod17@gmail.com' limit 1;
  if v_uid is null then
    raise exception 'Superuser auth account does not exist yet. Create iamprogod17@gmail.com in Supabase Auth first.';
  end if;

  insert into public.profiles (id, email, display_name, role)
  values (v_uid, 'iamprogod17@gmail.com', 'Essak', 'superuser')
  on conflict (id) do update set role = 'superuser', email = excluded.email;

  insert into public.notification_preferences (user_id)
  values (v_uid) on conflict (user_id) do nothing;

  select couple_id into v_couple_id from public.couple_members where user_id = v_uid limit 1;
  if v_couple_id is null then
    insert into public.couples (name) values ('Our Story') returning id into v_couple_id;
    insert into public.couple_members (couple_id, user_id, member_role)
    values (v_couple_id, v_uid, 'owner');
  end if;

  return v_couple_id;
end;
$$;

-- ── Invitation lookup for onboarding (token is the secret) ───────────────────
create or replace function public.get_invite(p_token uuid)
returns table (email text, status text, expires_at timestamptz, couple_name text)
language sql
stable
security definer
set search_path = public
as $$
  select i.email, i.status, i.expires_at, c.name
  from public.invites i
  join public.couples c on c.id = i.couple_id
  where i.token = p_token
  limit 1;
$$;

-- ── Superuser: invite partner ────────────────────────────────────────────────
create or replace function public.admin_invite_partner(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_couple_id uuid;
  v_email text := lower(trim(p_email));
  v_invite public.invites%rowtype;
  v_members int;
begin
  if not public.is_superuser() then
    raise exception 'Forbidden: superuser only.' using errcode = '42501';
  end if;

  if v_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then
    raise exception 'Please enter a valid email address.';
  end if;

  if v_email = lower(coalesce(current_setting('app.superuser_email', true), 'iamprogod17@gmail.com')) then
    raise exception 'The superuser account cannot be invited as a partner.';
  end if;

  select couple_id into v_couple_id from public.couple_members where user_id = auth.uid() limit 1;
  if v_couple_id is null then
    raise exception 'No couple found for this account.';
  end if;

  select count(*) into v_members from public.couple_members where couple_id = v_couple_id;
  if v_members >= 2 then
    raise exception 'This couple already has two members. Remove the current partner first.';
  end if;

  if exists (
    select 1 from public.profiles p
    join public.couple_members cm on cm.user_id = p.id
    where cm.couple_id = v_couple_id and lower(p.email) = v_email
  ) then
    raise exception 'That person is already a member of this couple.';
  end if;

  update public.invites
    set status = 'revoked'
    where couple_id = v_couple_id and lower(email) = v_email and status = 'pending';

  insert into public.invites (couple_id, email, invited_by)
  values (v_couple_id, v_email, auth.uid())
  returning * into v_invite;

  insert into public.login_events (user_id, email, event_type, device_label, metadata)
  values (auth.uid(), v_email, 'invite_created', 'Invitation', jsonb_build_object('invite_id', v_invite.id));

  insert into public.activity_logs (couple_id, user_id, action, entity_type, entity_id, summary, metadata)
  values (v_couple_id, auth.uid(), 'invite_created', 'invite', v_invite.id,
          'Invited ' || v_email || ' to Tryst', jsonb_build_object('email', v_email));

  return jsonb_build_object(
    'id', v_invite.id,
    'token', v_invite.token,
    'email', v_invite.email,
    'expires_at', v_invite.expires_at,
    'status', v_invite.status
  );
end;
$$;

create or replace function public.admin_revoke_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.invites%rowtype;
begin
  if not public.is_superuser() then
    raise exception 'Forbidden: superuser only.' using errcode = '42501';
  end if;

  select * into v_invite from public.invites where id = p_invite_id;
  if not found then raise exception 'Invite not found.'; end if;
  if not public.is_couple_member(v_invite.couple_id) then raise exception 'Forbidden.'; end if;

  update public.invites set status = 'revoked' where id = p_invite_id and status = 'pending';

  insert into public.login_events (user_id, email, event_type, device_label, metadata)
  values (auth.uid(), v_invite.email, 'invite_revoked', 'Invitation', jsonb_build_object('invite_id', p_invite_id));
end;
$$;

-- ── Superuser: remove partner ────────────────────────────────────────────────
create or replace function public.admin_remove_partner(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_couple_id uuid;
  v_role text;
begin
  if not public.is_superuser() then
    raise exception 'Forbidden: superuser only.' using errcode = '42501';
  end if;

  select couple_id into v_couple_id from public.couple_members where user_id = auth.uid() limit 1;

  select role into v_role from public.profiles where id = p_user_id;
  if v_role = 'superuser' then
    raise exception 'The superuser account cannot be removed.';
  end if;

  if not exists (select 1 from public.couple_members where couple_id = v_couple_id and user_id = p_user_id) then
    raise exception 'That account is not a member of your couple.';
  end if;

  delete from public.couple_members where couple_id = v_couple_id and user_id = p_user_id;

  begin
    delete from auth.sessions where user_id = p_user_id;
  exception when others then null;
  end;

  begin
    delete from auth.users where id = p_user_id;
  exception when others then null;
  end;

  insert into public.activity_logs (couple_id, user_id, action, entity_type, entity_id, summary, metadata)
  values (v_couple_id, auth.uid(), 'partner_removed', 'profile', p_user_id,
          'Removed partner access', jsonb_build_object('removed_user_id', p_user_id));

  insert into public.login_events (user_id, event_type, device_label, metadata)
  values (auth.uid(), 'session_revoked_all', 'Admin', jsonb_build_object('target_user_id', p_user_id));
end;
$$;

-- ── Superuser: list active auth sessions ─────────────────────────────────────
create or replace function public.admin_list_sessions()
returns table (
  id text,
  user_id uuid,
  email text,
  display_name text,
  role text,
  created_at timestamptz,
  updated_at timestamptz,
  not_after timestamptz,
  user_agent text,
  ip text
)
language sql
stable
security definer
set search_path = public
as $$
  select s.id::text, s.user_id, p.email, p.display_name, p.role,
         s.created_at, s.updated_at, s.not_after, s.user_agent, s.ip::text
  from auth.sessions s
  join public.profiles p on p.id = s.user_id
  where public.is_superuser()
  order by s.updated_at desc
  limit 100;
$$;

-- ── Superuser: revoke a session ──────────────────────────────────────────────
create or replace function public.admin_revoke_session(p_session_id text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_count int := 0;
begin
  if not public.is_superuser() then
    raise exception 'Forbidden: superuser only.' using errcode = '42501';
  end if;

  select user_id into v_user_id from auth.sessions where id::text = p_session_id;

  begin
    delete from auth.sessions where id::text = p_session_id;
    get diagnostics v_count = row_count;
  exception when others then
    v_count := 0;
  end;

  update public.login_events
    set revoked_at = now()
    where session_id = p_session_id and revoked_at is null;

  insert into public.login_events (user_id, session_id, event_type, device_label, metadata)
  values (coalesce(v_user_id, auth.uid()), p_session_id, 'session_revoked', 'Admin',
          jsonb_build_object('revoked_by', auth.uid(), 'deleted', v_count > 0));

  insert into public.activity_logs (couple_id, user_id, action, entity_type, entity_id, summary, metadata)
  select couple_id, auth.uid(), 'session_revoked', 'session', null,
         'Revoked an active session', jsonb_build_object('session_id', p_session_id)
  from public.couple_members where user_id = auth.uid() limit 1;

  return v_count > 0;
end;
$$;

create or replace function public.admin_revoke_all_sessions(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int := 0;
begin
  if not public.is_superuser() then
    raise exception 'Forbidden: superuser only.' using errcode = '42501';
  end if;

  begin
    delete from auth.sessions where user_id = p_user_id;
    get diagnostics v_count = row_count;
  exception when others then
    v_count := 0;
  end;

  update public.login_events set revoked_at = now()
    where user_id = p_user_id and revoked_at is null;

  insert into public.login_events (user_id, event_type, device_label, metadata)
  values (p_user_id, 'session_revoked_all', 'Admin',
          jsonb_build_object('revoked_by', auth.uid(), 'deleted', v_count));

  return v_count;
end;
$$;

-- ── Client-callable security event logger ────────────────────────────────────
-- Records logins/logouts/password changes, detects new devices and always
-- creates an in-app security notification for the superuser (no preference gate).
create or replace function public.log_security_event(
  p_event_type text,
  p_session_id text default null,
  p_device_label text default null,
  p_browser text default null,
  p_os text default null,
  p_user_agent text default null,
  p_metadata jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_couple_id uuid;
  v_recognized boolean := false;
  v_new_device boolean := false;
  v_event public.login_events%rowtype;
  v_notify boolean := false;
  v_title text;
  v_body text;
  v_super record;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_event_type not in ('login', 'logout', 'password_change', 'password_reset', 'session_revoked') then
    raise exception 'Unsupported security event type.';
  end if;

  select email into v_email from public.profiles where id = v_uid;
  select couple_id into v_couple_id from public.couple_members where user_id = v_uid limit 1;

  if p_event_type = 'login' then
    v_recognized := exists (
      select 1 from public.login_events le
      where le.user_id = v_uid
        and le.event_type = 'login'
        and le.is_recognized = true
        and coalesce(le.browser, '') = coalesce(p_browser, '')
        and coalesce(le.os, '') = coalesce(p_os, '')
        and coalesce(le.device_label, '') = coalesce(p_device_label, '')
        and le.revoked_at is null
    );
    v_new_device := not v_recognized;
    v_notify := v_new_device;
    v_title := 'New device signed in';
    v_body := coalesce(v_email, 'An account') || ' signed in from ' ||
              coalesce(nullif(p_device_label, ''), 'Unknown device') || ' · ' ||
              coalesce(nullif(p_browser, ''), 'Unknown browser') || '.';
  elsif p_event_type in ('password_change', 'password_reset') then
    v_notify := true;
    v_title := 'Password changed';
    v_body := coalesce(v_email, 'An account') || ' changed its password.';
  else
    v_title := null;
  end if;

  insert into public.login_events (user_id, email, session_id, event_type, device_label, browser, os, user_agent, is_recognized, is_new_device, metadata)
  values (v_uid, v_email, p_session_id, p_event_type, p_device_label, p_browser, p_os, p_user_agent,
          case when p_event_type = 'login' then v_recognized else true end,
          v_new_device, coalesce(p_metadata, '{}'::jsonb))
  returning * into v_event;

  if v_notify and v_couple_id is not null then
    for v_super in
      select p.id from public.profiles p
      join public.couple_members cm on cm.user_id = p.id
      where cm.couple_id = v_couple_id and p.role = 'superuser'
    loop
      insert into public.notifications (couple_id, user_id, actor_id, type, title, body, link, data, dedupe_key)
      values (v_couple_id, v_super.id, v_uid, 'security', v_title, v_body, '/security',
              jsonb_build_object('event_id', v_event.id, 'event_type', p_event_type, 'new_device', v_new_device),
              'security-event-' || v_event.id)
      on conflict (dedupe_key) do nothing;
    end loop;
  end if;

  return jsonb_build_object(
    'event_id', v_event.id,
    'is_new_device', v_new_device,
    'is_recognized', v_recognized,
    'needs_alert', v_notify
  );
end;
$$;

-- ── Convert a dream destination into a planned trip (keeps all info) ─────────
create or replace function public.convert_dream_to_trip(
  p_location_id uuid,
  p_title text,
  p_starts_at timestamptz
)
returns public.dates
language plpgsql
security definer
set search_path = public
as $$
declare
  v_loc public.locations%rowtype;
  v_date public.dates%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  select * into v_loc from public.locations where id = p_location_id;
  if not found then raise exception 'Destination not found.'; end if;
  if not public.is_couple_member(v_loc.couple_id) then raise exception 'Forbidden.' using errcode = '42501'; end if;
  if v_loc.category <> 'dream' then raise exception 'This destination is already a planned trip.'; end if;
  if p_title is null or char_length(trim(p_title)) = 0 then raise exception 'A trip title is required.'; end if;

  insert into public.dates (couple_id, location_id, created_by, title, description, starts_at, status)
  values (v_loc.couple_id, v_loc.id, auth.uid(), trim(p_title),
          coalesce(v_loc.why_here, v_loc.description), p_starts_at, 'planned')
  returning * into v_date;

  update public.locations
    set category = 'upcoming', converted_at = now(), converted_date_id = v_date.id
    where id = v_loc.id;

  insert into public.activity_logs (couple_id, user_id, action, entity_type, entity_id, summary, metadata)
  values (v_loc.couple_id, auth.uid(), 'dream_converted', 'location', v_loc.id,
          'Turned ' || v_loc.name || ' into a planned trip',
          jsonb_build_object('date_id', v_date.id));

  return v_date;
end;
$$;

-- ── Function privileges ──────────────────────────────────────────────────────
revoke all on function public.enforce_signup_allowlist() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.handle_user_email_change() from public, anon, authenticated;
revoke all on function public.protect_profile_fields() from public, anon, authenticated;
revoke all on function public.bootstrap_superuser() from public, anon, authenticated;
revoke all on function public.admin_invite_partner(text) from public, anon;
revoke all on function public.admin_revoke_invite(uuid) from public, anon;
revoke all on function public.admin_remove_partner(uuid) from public, anon;
revoke all on function public.admin_list_sessions() from public, anon;
revoke all on function public.admin_revoke_session(text) from public, anon;
revoke all on function public.admin_revoke_all_sessions(uuid) from public, anon;
revoke all on function public.log_security_event(text, text, text, text, text, text, jsonb) from public, anon;
revoke all on function public.convert_dream_to_trip(uuid, text, timestamptz) from public, anon;
revoke all on function public.get_invite(uuid) from public;

grant execute on function public.admin_invite_partner(text) to authenticated;
grant execute on function public.admin_revoke_invite(uuid) to authenticated;
grant execute on function public.admin_remove_partner(uuid) to authenticated;
grant execute on function public.admin_list_sessions() to authenticated;
grant execute on function public.admin_revoke_session(text) to authenticated;
grant execute on function public.admin_revoke_all_sessions(uuid) to authenticated;
grant execute on function public.log_security_event(text, text, text, text, text, text, jsonb) to authenticated;
grant execute on function public.convert_dream_to_trip(uuid, text, timestamptz) to authenticated;
grant execute on function public.get_invite(uuid) to anon, authenticated;
grant execute on function public.bootstrap_superuser() to service_role;
grant execute on function public.current_couple_id() to authenticated;
grant execute on function public.is_superuser() to authenticated;
grant execute on function public.is_couple_member(uuid) to authenticated;
grant execute on function public.shares_couple(uuid) to authenticated;
