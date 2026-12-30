-- FitTogether database.
--
-- Privacy model, enforced here and not in the app:
--   * health_profiles, body_logs and daily_logs are readable and writable only by their owner.
--   * Crew mates see each other's day only through crew_today / crew_week / crew_feed, which
--     return progress (and workout names, steps and water only when the person shares them).
--     Health details and weight are never returned to anyone but the owner.
--   * Crews, members and invites change only through the functions at the bottom, which check
--     membership, the free/Pro limits and who may do what.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique check (username ~ '^[a-z0-9._]{3,20}$'),
  display_name text not null default '' check (char_length(display_name) <= 40),
  color text not null default '#ffd166' check (color ~ '^#[0-9a-f]{6}$'),
  units text not null default 'metric' check (units in ('metric', 'imperial')),
  share_progress boolean not null default true,
  share_workouts boolean not null default true,
  share_steps boolean not null default false,
  reminder_time time,
  onboarded boolean not null default false,
  pro_until timestamptz,
  pro_source text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Nobody but the purchase check (service role) may change Pro.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (username, display_name, color, units, share_progress, share_workouts, share_steps, reminder_time, onboarded)
  on public.profiles to authenticated;

-- ---------------------------------------------------------------- private health data
create table public.health_profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 8000),
  updated_at timestamptz not null default now()
);
alter table public.health_profiles enable row level security;
create policy "health: owner only" on public.health_profiles for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.body_logs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  weight_kg numeric(5, 1) not null check (weight_kg between 20 and 400),
  primary key (user_id, day)
);
alter table public.body_logs enable row level security;
create policy "body: owner only" on public.body_logs for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.daily_logs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  workout_minutes int not null default 0 check (workout_minutes between 0 and 1440),
  workout_done boolean not null default false,
  workout_name text check (char_length(workout_name) <= 80),
  moves_done jsonb not null default '[]'::jsonb check (pg_column_size(moves_done) < 4000),
  distance_km numeric(6, 2) not null default 0 check (distance_km between 0 and 500),
  steps int not null default 0 check (steps between 0 and 200000),
  water_ml int not null default 0 check (water_ml between 0 and 20000),
  meals jsonb not null default '{}'::jsonb check (pg_column_size(meals) < 4000),
  energy text check (energy in ('low', 'ok', 'good', 'great')),
  rest_day boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.daily_logs enable row level security;
create policy "logs: owner only" on public.daily_logs for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------- goals
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  kind text not null default 'custom' check (kind in ('distance', 'time', 'frequency', 'weight', 'custom')),
  target numeric,
  current numeric not null default 0,
  unit text check (char_length(unit) <= 12),
  due date,
  visibility text not null default 'shared' check (visibility in ('private', 'shared')),
  created_at timestamptz not null default now(),
  -- Weight goals never leave their owner.
  check (kind <> 'weight' or visibility = 'private')
);
alter table public.goals enable row level security;
create index goals_user on public.goals (user_id);

-- ---------------------------------------------------------------- crews
create table public.crews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  owner_id uuid not null references auth.users on delete cascade,
  invite_code text not null unique,
  goal_title text check (char_length(goal_title) <= 80),
  goal_target numeric check (goal_target > 0),
  goal_unit text check (goal_unit in ('km', 'workouts', 'minutes')),
  goal_start date,
  goal_end date,
  plan jsonb check (pg_column_size(plan) < 60000),
  created_at timestamptz not null default now()
);
alter table public.crews enable row level security;
create index crews_owner on public.crews (owner_id);

create table public.crew_members (
  crew_id uuid not null references public.crews on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  notify boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (crew_id, user_id)
);
alter table public.crew_members enable row level security;
create index crew_members_user on public.crew_members (user_id);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.crews on delete cascade,
  inviter_id uuid not null references auth.users on delete cascade,
  invitee_id uuid references auth.users on delete cascade,
  email text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 254),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  emailed_at timestamptz,
  created_at timestamptz not null default now(),
  check (invitee_id is not null or email is not null)
);
alter table public.invites enable row level security;
create unique index invites_one_pending_user on public.invites (crew_id, invitee_id) where status = 'pending' and invitee_id is not null;
create unique index invites_one_pending_email on public.invites (crew_id, lower(email)) where status = 'pending' and email is not null;
create index invites_invitee on public.invites (invitee_id) where status = 'pending';
create index invites_inviter on public.invites (inviter_id);

create table public.cheers (
  crew_id uuid not null references public.crews on delete cascade,
  from_id uuid not null default auth.uid() references auth.users on delete cascade,
  to_id uuid not null references auth.users on delete cascade,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (crew_id, from_id, to_id, day),
  check (from_id <> to_id)
);
alter table public.cheers enable row level security;
create index cheers_to on public.cheers (crew_id, to_id, day);

