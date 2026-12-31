-- Daily log privacy check (1.1). Runs as two made-up users inside one block and ends with an
-- error on purpose, so nothing it creates is kept. Expected result:
--   draft_hidden=true shared_steps=8000 notes=hidden weight=hidden custom_shared=3 custom_private=hidden
--   meals={"lunch": {"done": true}} b_sees_settings=0 b_metric_shared=blocked b_adds_tip=blocked
--   b_reads_tips=19 weight_when_shared=72.5 today_steps=8000
do $test$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  crew public.crews;
  inv uuid;
  n int;
  m jsonb;
  t text;
  out text := '';
begin
  insert into auth.users (id, email, aud, role, raw_user_meta_data, created_at, updated_at, instance_id)
  values (a, 'log-a@fittogether.test', 'authenticated', 'authenticated', '{}', now(), now(), '00000000-0000-0000-0000-000000000000'),
         (b, 'log-b@fittogether.test', 'authenticated', 'authenticated', '{}', now(), now(), '00000000-0000-0000-0000-000000000000');
  update public.profiles set username = 'loga.test', display_name = 'Ava' where id = a;
  update public.profiles set username = 'logb.test', display_name = 'Ben' where id = b;

  -- Ava shares steps, meals and one custom metric; keeps notes, weight, calories and the other private.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated', 'email', 'log-a@fittogether.test')::text, true);
  execute 'set local role authenticated';
  insert into public.user_settings (log_settings) values ('{"setup":true,"share":{"steps":true,"meals":true,"notes":false,"weight":false,"calories_in":false,"c:c1":true,"c:c2":false},"custom":[{"id":"c1","name":"Glasses of water","kind":"number"},{"id":"c2","name":"Insulin units","kind":"number"}]}');
  insert into public.daily_logs (day, steps, notes, status, calories_in, meal_log, custom)
  values (current_date, 8000, 'private note', 'draft', 1800, '{"lunch":{"done":true,"kcal":600}}', '{"c1":3,"c2":12}');
  insert into public.body_logs (day, weight_kg) values (current_date, 72.5);
  crew := public.create_crew('Log Testers');
  inv := public.invite_user(crew.id, b);
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated', 'email', 'log-b@fittogether.test')::text, true);
  execute 'set local role authenticated';
  perform public.respond_invite(inv, true);
  select l.metrics into m from public.crew_logs(crew.id, current_date) l where l.user_id = a;
  out := out || 'draft_hidden=' || (m is null);
  execute 'reset role';

  -- Ava submits.
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated', 'email', 'log-a@fittogether.test')::text, true);
  execute 'set local role authenticated';
  update public.daily_logs set status = 'submitted', submitted_at = now() where day = current_date;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated', 'email', 'log-b@fittogether.test')::text, true);
  execute 'set local role authenticated';
  select l.metrics into m from public.crew_logs(crew.id, current_date) l where l.user_id = a;
  out := out || ' shared_steps=' || coalesce(m ->> 'steps', 'hidden')
             || ' notes=' || coalesce(m ->> 'notes', 'hidden')
             || ' weight=' || coalesce(m ->> 'weight_kg', 'hidden')
             || ' custom_shared=' || coalesce(m -> 'custom' ->> 'Glasses of water', 'hidden')
             || ' custom_private=' || coalesce(m -> 'custom' ->> 'Insulin units', 'hidden')
             || ' meals=' || coalesce((m -> 'meals')::text, 'hidden');
  select count(*) into n from public.user_settings;
  out := out || ' b_sees_settings=' || n;
  begin
    perform public.metric_shared(a, 'notes');
    out := out || ' b_metric_shared=ALLOWED(bad)';
  exception when others then out := out || ' b_metric_shared=blocked';
  end;
  begin
    insert into public.health_tips (body, published) values ('Ben says crew members can publish tips.', true);
    out := out || ' b_adds_tip=ALLOWED(bad)';
  exception when others then out := out || ' b_adds_tip=blocked';
  end;
  select count(*) into n from public.health_tips;
  out := out || ' b_reads_tips=' || n;
  execute 'reset role';

  -- Ava turns weight sharing on: now it shows.
  update public.user_settings set log_settings = jsonb_set(log_settings, '{share,weight}', 'true') where user_id = a;
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated', 'email', 'log-b@fittogether.test')::text, true);
  execute 'set local role authenticated';
  select l.metrics into m from public.crew_logs(crew.id, current_date) l where l.user_id = a;
  out := out || ' weight_when_shared=' || coalesce(m ->> 'weight_kg', 'hidden');
  select coalesce(c.steps::text, 'hidden') into t from public.crew_today(crew.id, current_date) c where c.user_id = a;
  out := out || ' today_steps=' || t;
  execute 'reset role';

  raise exception 'RESULT: %', out;
end;
$test$;
