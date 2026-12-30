-- Privacy and limits check. Runs as three made-up users inside one block and ends with an
-- error on purpose, so nothing it creates is kept. Expected result (Dec 2026):
--   profiles=3 crew=Morning Movers code_ok=true second_crew=blocked search_ma=1 invited=true
--   b_sees_health=0 b_sees_logs=0 b_sees_crews_before=0 b_sees_invite=1 members=2
--   [Alex done=true steps=hidden name=Lower body] [Maya done=false steps=0 name=hidden]
--   b_sees_profiles=2 stranger_today=blocked c_sees_profiles=1 self_pro=blocked after_code_join=3
do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  c uuid := gen_random_uuid();
  crew public.crews;
  inv uuid;
  n int;
  out text := '';
  r record;
begin
  insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at, instance_id)
  values (a, 'test-a@fittogether.test', 'authenticated', 'authenticated', '{"full_name":"Alex Test"}', now(), now(), '00000000-0000-0000-0000-000000000000'),
         (b, 'test-b@fittogether.test', 'authenticated', 'authenticated', '{}', now(), now(), '00000000-0000-0000-0000-000000000000'),
         (c, 'test-c@fittogether.test', 'authenticated', 'authenticated', '{}', now(), now(), '00000000-0000-0000-0000-000000000000');
  select count(*) into n from public.profiles where id in (a, b, c);
  out := out || 'profiles=' || n;
  update public.profiles set username = 'alex.test', display_name = 'Alex' where id = a;
  update public.profiles set username = 'maya.test', display_name = 'Maya', share_steps = false where id = b;

  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated', 'email', 'test-a@fittogether.test')::text, true);
  execute 'set local role authenticated';
  insert into public.health_profiles (data) values ('{"conditions":["knee_pain"]}');
  insert into public.daily_logs (day, workout_done, workout_minutes, workout_name, steps, water_ml) values (current_date, true, 35, 'Lower body', 6000, 1500);
  crew := public.create_crew('Morning Movers');
  out := out || ' crew=' || crew.name || ' code_ok=' || (crew.invite_code ~ '^[A-Z]{4}-[0-9]{4}$');
  begin
    perform public.create_crew('Second');
    out := out || ' second_crew=ALLOWED(bad)';
  exception when others then out := out || ' second_crew=blocked';
  end;
  select count(*) into n from public.search_users('ma');
  out := out || ' search_ma=' || n;
  inv := public.invite_user(crew.id, b);
  out := out || ' invited=' || (inv is not null);
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated', 'email', 'test-b@fittogether.test')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.health_profiles;
  out := out || ' b_sees_health=' || n;
  select count(*) into n from public.daily_logs;
  out := out || ' b_sees_logs=' || n;
  select count(*) into n from public.crews;
  out := out || ' b_sees_crews_before=' || n;
  select count(*) into n from public.invites;
  out := out || ' b_sees_invite=' || n;
  perform public.respond_invite(inv, true);
  select count(*) into n from public.crew_members where crew_id = crew.id;
  out := out || ' members=' || n;
  for r in select * from public.crew_today(crew.id, current_date) loop
    out := out || ' [' || r.name || ' done=' || coalesce(r.workout_done::text, 'null') || ' steps=' || coalesce(r.steps::text, 'hidden') || ' name=' || coalesce(r.workout_name, 'hidden') || ']';
  end loop;
  insert into public.cheers (crew_id, to_id, day) values (crew.id, a, current_date);
  select count(*) into n from public.profiles;
  out := out || ' b_sees_profiles=' || n;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', c, 'role', 'authenticated', 'email', 'test-c@fittogether.test')::text, true);
  execute 'set local role authenticated';
  begin
    perform * from public.crew_today(crew.id, current_date);
    out := out || ' stranger_today=ALLOWED(bad)';
  exception when others then out := out || ' stranger_today=blocked';
  end;
  select count(*) into n from public.profiles;
  out := out || ' c_sees_profiles=' || n;
  begin
    update public.profiles set pro_until = now() + interval '1 year' where id = c;
    out := out || ' self_pro=ALLOWED(bad)';
  exception when others then out := out || ' self_pro=blocked';
  end;
  perform public.join_by_code(crew.invite_code);
  select count(*) into n from public.crew_members where crew_id = crew.id;
  out := out || ' after_code_join=' || n;
  execute 'reset role';

  raise exception 'TEST RESULT: %', out;
end
$test$;
