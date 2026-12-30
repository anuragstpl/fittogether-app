-- ---------------------------------------------------------------- crew functions
alter table public.profiles add column if not exists plan jsonb check (pg_column_size(plan) < 60000);
grant update (plan) on public.profiles to authenticated;

create or replace function public.create_crew(crew_name text) returns public.crews
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  c public.crews;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not public.is_pro(me) and (select count(*) from public.crews x where x.owner_id = me) >= 1 then
    raise exception 'FREE_CREW_LIMIT' using hint = 'Free accounts can run one crew. Go Pro for more.';
  end if;
  insert into public.crews (name, owner_id, invite_code) values (trim(crew_name), me, public.new_invite_code()) returning * into c;
  insert into public.crew_members (crew_id, user_id, role) values (c.id, me, 'owner');
  return c;
end;
$$;

create or replace function public.add_member(crew uuid, who uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.crew_members m where m.crew_id = crew and m.user_id = who) then return; end if;
  if (select count(*) from public.crew_members m where m.crew_id = crew) >= public.crew_capacity(crew) then
    raise exception 'CREW_FULL' using hint = 'This crew is full.';
  end if;
  insert into public.crew_members (crew_id, user_id) values (crew, who);
  update public.invites set status = 'accepted'
   where crew_id = crew and status = 'pending' and invitee_id = who;
end;
$$;

create or replace function public.search_users(q text) returns table (id uuid, username text, display_name text, color text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.display_name, p.color
    from public.profiles p
   where char_length(trim(q)) >= 2 and p.username is not null and p.id <> (select auth.uid())
     and p.username like replace(replace(lower(ltrim(trim(q), '@')), '_', '\_'), '%', '') || '%'
   order by p.username limit 8;
$$;

create or replace function public.invite_user(crew uuid, who uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  inv uuid;
begin
  if not public.is_member(crew) then raise exception 'Not in this crew'; end if;
  if exists (select 1 from public.crew_members m where m.crew_id = crew and m.user_id = who) then raise exception 'ALREADY_MEMBER'; end if;
  if (select count(*) from public.invites i where i.inviter_id = me and i.created_at > now() - interval '1 day') >= 30 then
    raise exception 'TOO_MANY_INVITES';
  end if;
  insert into public.invites (crew_id, inviter_id, invitee_id) values (crew, me, who)
  on conflict do nothing returning id into inv;
  return inv;
end;
$$;

-- For the send-invite function: records the invite and says whether that email already has an account.
create or replace function public.invite_email(crew uuid, address text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  existing uuid;
  inv uuid;
  c public.crews;
begin
  if not public.is_member(crew) then raise exception 'Not in this crew'; end if;
  if (select count(*) from public.invites i where i.inviter_id = me and i.email is not null and i.created_at > now() - interval '1 day') >= 15 then
    raise exception 'TOO_MANY_INVITES';
  end if;
  select u.id into existing from auth.users u where lower(u.email) = lower(trim(address)) limit 1;
  if existing is not null and exists (select 1 from public.crew_members m where m.crew_id = crew and m.user_id = existing) then
    raise exception 'ALREADY_MEMBER';
  end if;
  insert into public.invites (crew_id, inviter_id, invitee_id, email) values (crew, me, existing, lower(trim(address)))
  on conflict do nothing returning id into inv;
  select * into c from public.crews x where x.id = crew;
  return jsonb_build_object(
    'id', inv, 'existing', existing is not null, 'code', c.invite_code, 'crew_name', c.name,
    'inviter_name', (select coalesce(nullif(p.display_name, ''), p.username, 'A friend') from public.profiles p where p.id = me)
  );
end;
$$;

create or replace function public.respond_invite(invite uuid, accept boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  i public.invites;
begin
  select * into i from public.invites x where x.id = invite and x.status = 'pending'
    and (x.invitee_id = me or lower(x.email) = lower((select auth.jwt() ->> 'email')));
  if not found then raise exception 'Invite not found'; end if;
  if accept then
    perform public.add_member(i.crew_id, me);
    update public.invites set status = 'accepted', invitee_id = me where id = i.id;
  else
    update public.invites set status = 'declined', invitee_id = me where id = i.id;
  end if;
  return i.crew_id;
end;
$$;

create or replace function public.join_by_code(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  crew uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select c.id into crew from public.crews c where c.invite_code = upper(trim(code));
  if crew is null then raise exception 'CODE_NOT_FOUND'; end if;
  perform public.add_member(crew, me);
  return crew;
end;
$$;

-- What an invite shows before joining (name, members, plan summary), by code.
create or replace function public.crew_preview(code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id, 'name', c.name, 'members', (select count(*) from public.crew_members m where m.crew_id = c.id),
    'plan_name', c.plan ->> 'name', 'week', c.plan -> 'week',
    'faces', (select coalesce(jsonb_agg(jsonb_build_object('name', coalesce(nullif(p.display_name, ''), p.username), 'color', p.color)), '[]'::jsonb)
                from (select * from public.crew_members m where m.crew_id = c.id order by m.joined_at limit 5) m
                join public.profiles p on p.id = m.user_id)
  ) from public.crews c where c.invite_code = upper(trim(code)) and (select auth.uid()) is not null;
$$;

-- One row per member for a day: progress always (if shared), names/steps/water only when shared.
create or replace function public.crew_today(crew uuid, d date)
returns table (user_id uuid, name text, username text, color text, role text, shares boolean,
               workout_done boolean, workout_minutes int, workout_name text, distance_km numeric,
               steps int, water_ml int, rest_day boolean, cheers bigint, cheered_by_me boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member(crew) then raise exception 'Not in this crew'; end if;
  return query
  select m.user_id, coalesce(nullif(p.display_name, ''), p.username, 'Member'), p.username, p.color, m.role,
         p.share_progress or m.user_id = (select auth.uid()),
         case when p.share_progress or m.user_id = (select auth.uid()) then coalesce(l.workout_done, false) end,
         case when p.share_progress or m.user_id = (select auth.uid()) then coalesce(l.workout_minutes, 0) end,
         case when (p.share_progress and p.share_workouts) or m.user_id = (select auth.uid()) then l.workout_name end,
         case when p.share_progress or m.user_id = (select auth.uid()) then coalesce(l.distance_km, 0) end,
         case when p.share_steps or m.user_id = (select auth.uid()) then coalesce(l.steps, 0) end,
         case when p.share_steps or m.user_id = (select auth.uid()) then coalesce(l.water_ml, 0) end,
         case when p.share_progress or m.user_id = (select auth.uid()) then coalesce(l.rest_day, false) end,
         (select count(*) from public.cheers ch where ch.crew_id = crew and ch.to_id = m.user_id and ch.day = d),
         exists (select 1 from public.cheers ch where ch.crew_id = crew and ch.to_id = m.user_id and ch.day = d and ch.from_id = (select auth.uid()))
    from public.crew_members m
    join public.profiles p on p.id = m.user_id
    left join public.daily_logs l on l.user_id = m.user_id and l.day = d
   where m.crew_id = crew
   order by m.joined_at;
end;
$$;

-- Done (2) / partly (1) / not (0) per member per day of a week.
create or replace function public.crew_week(crew uuid, monday date)
returns table (user_id uuid, day date, state int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member(crew) then raise exception 'Not in this crew'; end if;
  return query
  select m.user_id, g.day::date,
         case when not (p.share_progress or m.user_id = (select auth.uid())) then 0
              when l.workout_done then 2
              when coalesce(l.workout_minutes, 0) > 0 or coalesce(l.steps, 0) >= 4000 or coalesce(l.rest_day, false) then 1
              else 0 end
    from public.crew_members m
    join public.profiles p on p.id = m.user_id
    cross join generate_series(monday, monday + 6, interval '1 day') g(day)
    left join public.daily_logs l on l.user_id = m.user_id and l.day = g.day::date
   where m.crew_id = crew;
end;
$$;

-- The crew goal's running total (shared progress only).
create or replace function public.crew_goal_total(crew uuid)
returns table (user_id uuid, total numeric)
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.crews;
begin
  if not public.is_member(crew) then raise exception 'Not in this crew'; end if;
  select * into c from public.crews x where x.id = crew;
  return query
  select m.user_id,
         coalesce(sum(case c.goal_unit when 'km' then l.distance_km
                                       when 'minutes' then l.workout_minutes
                                       else case when l.workout_done then 1 else 0 end end), 0)::numeric
    from public.crew_members m
    join public.profiles p on p.id = m.user_id and (p.share_progress or m.user_id = (select auth.uid()))
    left join public.daily_logs l on l.user_id = m.user_id
         and l.day >= coalesce(c.goal_start, c.created_at::date) and l.day <= coalesce(c.goal_end, current_date)
   where m.crew_id = crew
   group by m.user_id;
end;
$$;

-- Recent finished workouts in a crew, newest first.
create or replace function public.crew_feed(crew uuid, max_rows int default 20)
returns table (user_id uuid, name text, color text, day date, workout_name text, distance_km numeric, minutes int, cheers bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member(crew) then raise exception 'Not in this crew'; end if;
  return query
  select l.user_id, coalesce(nullif(p.display_name, ''), p.username, 'Member'), p.color, l.day,
         case when p.share_workouts or l.user_id = (select auth.uid()) then l.workout_name end,
         l.distance_km, l.workout_minutes,
         (select count(*) from public.cheers ch where ch.crew_id = crew and ch.to_id = l.user_id and ch.day = l.day)
    from public.daily_logs l
    join public.crew_members m on m.user_id = l.user_id and m.crew_id = crew
    join public.profiles p on p.id = l.user_id
   where l.workout_done and (p.share_progress or l.user_id = (select auth.uid())) and l.day >= current_date - 14
   order by l.day desc, l.updated_at desc
   limit least(max_rows, 50);
end;
$$;

-- Everything stored about the signed-in person, for "Download my data".
create or replace function public.export_my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'profile', (select to_jsonb(p) - 'pro_source' from public.profiles p where p.id = (select auth.uid())),
    'health', (select h.data from public.health_profiles h where h.user_id = (select auth.uid())),
    'days', (select coalesce(jsonb_agg(to_jsonb(l) - 'user_id' order by l.day), '[]') from public.daily_logs l where l.user_id = (select auth.uid())),
    'weight', (select coalesce(jsonb_agg(jsonb_build_object('day', b.day, 'kg', b.weight_kg) order by b.day), '[]') from public.body_logs b where b.user_id = (select auth.uid())),
    'goals', (select coalesce(jsonb_agg(to_jsonb(g) - 'user_id'), '[]') from public.goals g where g.user_id = (select auth.uid())),
    'crews', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'role', m.role, 'joined', m.joined_at)), '[]')
                from public.crew_members m join public.crews c on c.id = m.crew_id where m.user_id = (select auth.uid()))
  );
$$;

-- Before an account is deleted (by the delete-account function), crews the person owns pass to
-- their longest-standing member; crews they run alone go with the account.
create or replace function public.hand_over_crews() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  c record;
  heir uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  for c in select x.id from public.crews x where x.owner_id = me loop
    select m.user_id into heir from public.crew_members m where m.crew_id = c.id and m.user_id <> me order by m.joined_at limit 1;
    if heir is not null then
      update public.crews set owner_id = heir where id = c.id;
      update public.crew_members set role = 'owner' where crew_id = c.id and user_id = heir;
    end if;
  end loop;
end;
$$;

-- Only signed-in people may call the functions.
revoke execute on all functions in schema public from public, anon;
revoke execute on function public.new_invite_code(), public.crew_capacity(uuid), public.add_member(uuid, uuid), public.handle_new_user() from authenticated;
grant execute on function public.create_crew(text), public.search_users(text), public.invite_user(uuid, uuid),
  public.invite_email(uuid, text), public.respond_invite(uuid, boolean), public.join_by_code(text),
  public.crew_preview(text), public.crew_today(uuid, date), public.crew_week(uuid, date),
  public.crew_goal_total(uuid), public.crew_feed(uuid, int), public.export_my_data(), public.hand_over_crews(),
  public.is_member(uuid), public.is_owner(uuid), public.shares_crew(uuid), public.is_pro(uuid)
  to authenticated;
