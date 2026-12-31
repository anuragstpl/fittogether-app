-- FitTogether 1.1: the customisable daily log, per-metric crew sharing, health tips and
-- recommended resources (feedback of 31 Dec 2026).
--
-- Privacy, as before, is enforced here and not in the app:
--   * Each metric of the daily log has its own "share with my crew" switch, kept in
--     user_settings.log_settings -> 'share'. Crew mates only ever get a metric through
--     crew_logs() / crew_today() / crew_feed(), which check that switch, and only from logs
--     the person has submitted. Anything not switched on stays private (weight included).
--   * daily_logs and body_logs stay owner-only.
--   * Tips and resources are read-only for the app; only admins (by email, in public.admins)
--     can add, edit or remove them, from the admin page.
-- Everything here is additive, so app 1.0.0 keeps working against it.

-- ---------------------------------------------------------------- profiles and settings
-- New accounts start in US units; anyone can switch to metric.
alter table public.profiles alter column units set default 'imperial';

-- What someone tracks, what they share and their tip preferences. Owner-only (custom metric
-- names can be personal); the crew functions read it to decide what to show.
--   log_settings: { "setup": true, "track": ["calories_in", ...], "share": { "steps": true, ... },
--                   "custom": [ { "id": "c1", "name": "Water", "kind": "number", "unit": "glasses" } ] }
--   tip_settings: { "notify": true, "time": "09:00", "popups": true }
create table if not exists public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  log_settings jsonb not null default '{}'::jsonb check (pg_column_size(log_settings) < 16000),
  tip_settings jsonb not null default '{}'::jsonb check (pg_column_size(tip_settings) < 2000),
  updated_at timestamptz not null default now()
);
alter table public.user_settings enable row level security;
create policy "settings: owner only" on public.user_settings for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.user_settings to authenticated;
revoke all on public.user_settings from anon;

-- ---------------------------------------------------------------- daily log
alter table public.daily_logs
  add column if not exists status text not null default 'draft' check (status in ('draft', 'submitted')),
  add column if not exists submitted_at timestamptz,
  add column if not exists calories_in int check (calories_in between 0 and 20000),
  add column if not exists calories_burned int check (calories_burned between 0 and 20000),
  add column if not exists protein_g numeric(6, 1) check (protein_g between 0 and 2000),
  add column if not exists carbs_g numeric(6, 1) check (carbs_g between 0 and 3000),
  add column if not exists fat_g numeric(6, 1) check (fat_g between 0 and 2000),
  add column if not exists meal_log jsonb not null default '{}'::jsonb check (pg_column_size(meal_log) < 4000),
  add column if not exists sleep_hours numeric(4, 1) check (sleep_hours between 0 and 24),
  add column if not exists fasted_hours numeric(4, 1) check (fasted_hours between 0 and 96),
  add column if not exists walked_km numeric(6, 2) check (walked_km between 0 and 300),
  add column if not exists accomplishment text check (char_length(accomplishment) <= 500),
  add column if not exists notes text check (char_length(notes) <= 2000),
  add column if not exists custom jsonb not null default '{}'::jsonb check (pg_column_size(custom) < 8000);
-- One log per person per day stays the primary key (user_id, day): no duplicates.

-- Is this metric shared? Unknown keys and anything not switched on are private. Steps,
-- water and workout names fall back to the old profile switches until the person sets them.
create or replace function public.metric_shared(who uuid, metric text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select case when jsonb_typeof(s.log_settings -> 'share' -> metric) = 'boolean' then (s.log_settings -> 'share' ->> metric)::boolean end
       from public.user_settings s where s.user_id = who),
    (select case metric
              when 'steps' then p.share_steps
              when 'water' then p.share_steps
              when 'workout' then p.share_workouts
              else false
            end
       from public.profiles p where p.id = who),
    false);
$$;

-- Today, for each crew mate: progress (if they share it), names, steps and water by their switches.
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
         case when (p.share_progress and public.metric_shared(m.user_id, 'workout')) or m.user_id = (select auth.uid()) then l.workout_name end,
         case when p.share_progress or m.user_id = (select auth.uid()) then coalesce(l.distance_km, 0) end,
         case when public.metric_shared(m.user_id, 'steps') or m.user_id = (select auth.uid()) then coalesce(l.steps, 0) end,
         case when public.metric_shared(m.user_id, 'water') or m.user_id = (select auth.uid()) then coalesce(l.water_ml, 0) end,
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

create or replace function public.crew_feed(crew uuid, max_rows int default 20)
returns table (user_id uuid, name text, color text, day date, workout_name text, distance_km numeric, minutes int, cheers bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member(crew) then raise exception 'Not in this crew'; end if;
  return query
  select l.user_id, coalesce(nullif(p.display_name, ''), p.username, 'Member'), p.color, l.day,
         case when public.metric_shared(l.user_id, 'workout') or l.user_id = (select auth.uid()) then l.workout_name end,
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

-- The submitted daily logs of a crew for a day, each with only the metrics its owner shares.
create or replace function public.crew_logs(crew uuid, d date)
returns table (user_id uuid, name text, color text, submitted boolean, metrics jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member(crew) then raise exception 'Not in this crew'; end if;
  return query
  select m.user_id, coalesce(nullif(p.display_name, ''), p.username, 'Member'), p.color,
         coalesce(l.status = 'submitted', false),
         case when l.status = 'submitted' then jsonb_strip_nulls(jsonb_build_object(
           'calories_in', case when public.metric_shared(m.user_id, 'calories_in') then l.calories_in end,
           'calories_burned', case when public.metric_shared(m.user_id, 'calories_burned') then l.calories_burned end,
           'protein_g', case when public.metric_shared(m.user_id, 'macros') then l.protein_g end,
           'carbs_g', case when public.metric_shared(m.user_id, 'macros') then l.carbs_g end,
           'fat_g', case when public.metric_shared(m.user_id, 'macros') then l.fat_g end,
           -- Meals: which were eaten; their calories only when calories are shared too.
           'meals', case when public.metric_shared(m.user_id, 'meals') then (
              select jsonb_object_agg(k.key, case when public.metric_shared(m.user_id, 'calories_in')
                                                  then jsonb_build_object('done', coalesce(k.value -> 'done' = 'true'::jsonb, false), 'kcal', k.value -> 'kcal')
                                                  else jsonb_build_object('done', coalesce(k.value -> 'done' = 'true'::jsonb, false)) end)
                from jsonb_each(l.meal_log) k where jsonb_typeof(k.value) = 'object') end,
           'energy', case when public.metric_shared(m.user_id, 'energy') then l.energy end,
           'weight_kg', case when public.metric_shared(m.user_id, 'weight') then (select b.weight_kg from public.body_logs b where b.user_id = m.user_id and b.day = d) end,
           'sleep_hours', case when public.metric_shared(m.user_id, 'sleep') then l.sleep_hours end,
           'fasted_hours', case when public.metric_shared(m.user_id, 'fasted') then l.fasted_hours end,
           'steps', case when public.metric_shared(m.user_id, 'steps') then l.steps end,
           'walked_km', case when public.metric_shared(m.user_id, 'walked') then l.walked_km end,
           'water_ml', case when public.metric_shared(m.user_id, 'water') then l.water_ml end,
           'workout_done', case when public.metric_shared(m.user_id, 'workout') then l.workout_done end,
           'workout_name', case when public.metric_shared(m.user_id, 'workout') then l.workout_name end,
           'rest_day', case when public.metric_shared(m.user_id, 'rest_day') then l.rest_day end,
           'accomplishment', case when public.metric_shared(m.user_id, 'accomplishment') then l.accomplishment end,
           'notes', case when public.metric_shared(m.user_id, 'notes') then l.notes end,
           'custom', (select jsonb_object_agg(cm ->> 'name', l.custom -> (cm ->> 'id'))
                        from public.user_settings us,
                             jsonb_array_elements(case when jsonb_typeof(us.log_settings -> 'custom') = 'array' then us.log_settings -> 'custom' else '[]'::jsonb end) cm
                       where us.user_id = m.user_id and public.metric_shared(m.user_id, 'c:' || (cm ->> 'id')) and l.custom ? (cm ->> 'id'))
         )) end
    from public.crew_members m
    join public.profiles p on p.id = m.user_id
    left join public.daily_logs l on l.user_id = m.user_id and l.day = d
   where m.crew_id = crew
   order by m.joined_at;
end;
$$;

-- ---------------------------------------------------------------- admins
create table if not exists public.admins (
  email text primary key check (email = lower(email) and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);
alter table public.admins enable row level security;
-- No policies: nobody reads or writes this table through the API. Add admins with SQL.
insert into public.admins (email) values ('anuraginsg@gmail.com') on conflict do nothing;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.email = lower((select auth.jwt() ->> 'email')));
$$;

-- ---------------------------------------------------------------- recommended resources
create table if not exists public.resources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 600),
  category text not null check (category in ('hydration', 'protein', 'supplements', 'equipment', 'food', 'gut_health', 'accessories')),
  image_url text check (image_url is null or image_url ~ '^https://'),
  affiliate_url text check (affiliate_url is null or affiliate_url ~ '^https://'),
  discount_code text check (char_length(discount_code) <= 40),
  sort int not null default 0,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.resources enable row level security;
create policy "resources: read published" on public.resources for select to authenticated using (published or public.is_admin());
create policy "resources: admins add" on public.resources for insert to authenticated with check (public.is_admin());
create policy "resources: admins edit" on public.resources for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "resources: admins remove" on public.resources for delete to authenticated using (public.is_admin());
grant select, insert, update, delete on public.resources to authenticated;
revoke all on public.resources from anon;

-- ---------------------------------------------------------------- health tips
create table if not exists public.health_tips (
  id uuid primary key default gen_random_uuid(),
  -- The tip, shown under "Did you know?": e.g. "Eating more fiber can help stabilize your blood sugar."
  body text not null check (char_length(body) between 10 and 400),
  topics text[] not null default '{}',
  -- Optional: show more to people with these goals or diets.
  goals text[] not null default '{}',
  diets text[] not null default '{}',
  -- Optional: a recommended resource (a product or a category of products).
  resource_id uuid references public.resources on delete set null,
  resource_category text check (resource_category is null or resource_category in ('hydration', 'protein', 'supplements', 'equipment', 'food', 'gut_health', 'accessories')),
  resource_label text check (char_length(resource_label) <= 80),
  published boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.health_tips enable row level security;
create policy "tips: read published" on public.health_tips for select to authenticated using (published or public.is_admin());
create policy "tips: admins add" on public.health_tips for insert to authenticated with check (public.is_admin());
create policy "tips: admins edit" on public.health_tips for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "tips: admins remove" on public.health_tips for delete to authenticated using (public.is_admin());
grant select, insert, update, delete on public.health_tips to authenticated;
revoke all on public.health_tips from anon;

-- ---------------------------------------------------------------- images for resources
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('resources', 'resources', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;
create policy "resource images: admins upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'resources' and public.is_admin());
create policy "resource images: admins replace" on storage.objects for update to authenticated
  using (bucket_id = 'resources' and public.is_admin());
create policy "resource images: admins remove" on storage.objects for delete to authenticated
  using (bucket_id = 'resources' and public.is_admin());

-- ---------------------------------------------------------------- download my data
create or replace function public.export_my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'profile', (select to_jsonb(p) - 'pro_source' from public.profiles p where p.id = (select auth.uid())),
    'settings', (select jsonb_build_object('log', s.log_settings, 'tips', s.tip_settings) from public.user_settings s where s.user_id = (select auth.uid())),
    'health', (select h.data from public.health_profiles h where h.user_id = (select auth.uid())),
    'days', (select coalesce(jsonb_agg(to_jsonb(l) - 'user_id' order by l.day), '[]') from public.daily_logs l where l.user_id = (select auth.uid())),
    'weight', (select coalesce(jsonb_agg(jsonb_build_object('day', b.day, 'kg', b.weight_kg) order by b.day), '[]') from public.body_logs b where b.user_id = (select auth.uid())),
    'goals', (select coalesce(jsonb_agg(to_jsonb(g) - 'user_id'), '[]') from public.goals g where g.user_id = (select auth.uid())),
    'crews', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'role', m.role, 'joined', m.joined_at)), '[]')
                from public.crew_members m join public.crews c on c.id = m.crew_id where m.user_id = (select auth.uid()))
  );
$$;

-- ---------------------------------------------------------------- permissions
revoke execute on function public.crew_logs(uuid, date), public.is_admin(), public.metric_shared(uuid, text) from public, anon;
grant execute on function public.crew_logs(uuid, date), public.is_admin() to authenticated;
-- metric_shared is only used inside the crew functions (it would say what others share).
revoke execute on function public.metric_shared(uuid, text) from authenticated;
