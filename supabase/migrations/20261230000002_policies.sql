-- ---------------------------------------------------------------- helpers
create or replace function public.is_member(crew uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crew_members m where m.crew_id = crew and m.user_id = (select auth.uid()));
$$;

create or replace function public.is_owner(crew uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.crews c where c.id = crew and c.owner_id = (select auth.uid()));
$$;

create or replace function public.shares_crew(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.crew_members a join public.crew_members b on a.crew_id = b.crew_id
    where a.user_id = (select auth.uid()) and b.user_id = other
  );
$$;

create or replace function public.is_pro(who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.pro_until > now() from public.profiles p where p.id = who), false);
$$;

create or replace function public.new_invite_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  code text;
begin
  loop
    code := '';
    for i in 1..4 loop
      code := code || substr(letters, 1 + floor(random() * length(letters))::int, 1);
    end loop;
    code := code || '-' || lpad(floor(random() * 10000)::int::text, 4, '0');
    exit when not exists (select 1 from public.crews c where c.invite_code = code);
  end loop;
  return code;
end;
$$;

create or replace function public.crew_capacity(crew uuid) returns int
language sql stable security definer set search_path = '' as $$
  select case when public.is_pro(c.owner_id) then 20 else 5 end from public.crews c where c.id = crew;
$$;

-- ---------------------------------------------------------------- row policies
create policy "profiles: self" on public.profiles for select using (id = (select auth.uid()));
create policy "profiles: crew mates" on public.profiles for select using (public.shares_crew(id));
create policy "profiles: update self" on public.profiles for update
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "goals: owner" on public.goals for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "goals: shared with crew mates" on public.goals for select
  using (visibility = 'shared' and public.shares_crew(user_id));

create policy "crews: members read" on public.crews for select using (public.is_member(id));
create policy "crews: owner edits" on public.crews for update using (public.is_owner(id)) with check (owner_id = (select auth.uid()));
create policy "crews: owner deletes" on public.crews for delete using (public.is_owner(id));
revoke update on public.crews from anon, authenticated;
grant update (name, goal_title, goal_target, goal_unit, goal_start, goal_end, plan) on public.crews to authenticated;

create policy "members: crew reads" on public.crew_members for select using (public.is_member(crew_id));
create policy "members: leave or remove" on public.crew_members for delete
  using (user_id = (select auth.uid()) and role <> 'owner' or public.is_owner(crew_id) and user_id <> (select auth.uid()));
create policy "members: own notify setting" on public.crew_members for update
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke update on public.crew_members from anon, authenticated;
grant update (notify) on public.crew_members to authenticated;

create policy "invites: crew and invitee read" on public.invites for select using (
  public.is_member(crew_id)
  or invitee_id = (select auth.uid())
  or (email is not null and lower(email) = lower((select auth.jwt() ->> 'email')))
);

create policy "cheers: crew reads" on public.cheers for select using (public.is_member(crew_id));
create policy "cheers: give" on public.cheers for insert with check (
  from_id = (select auth.uid()) and public.is_member(crew_id)
  and exists (select 1 from public.crew_members m where m.crew_id = cheers.crew_id and m.user_id = cheers.to_id)
  and day between current_date - 2 and current_date + 1
);
create policy "cheers: take back" on public.cheers for delete using (from_id = (select auth.uid()));

-- Crews, members and invites are created through the functions below only.
revoke insert on public.crews, public.crew_members, public.invites from anon, authenticated;
revoke all on public.health_profiles, public.body_logs, public.daily_logs, public.goals, public.cheers from anon;

-- ---------------------------------------------------------------- new accounts
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(split_part(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), ' ', 1), ''), ''))
  on conflict (id) do nothing;
  -- Invites sent to this email before the account existed now belong to it.
  update public.invites set invitee_id = new.id
   where invitee_id is null and status = 'pending' and lower(email) = lower(new.email);
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

