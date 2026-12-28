-- Scope Tryst's Auth hooks so they can coexist with other apps in one project.
-- Tryst's signup flow tags users with raw_user_meta_data.app = 'tryst'.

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

create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if lower(coalesce(new.email, '')) <> lower(coalesce(old.email, '')) then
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
