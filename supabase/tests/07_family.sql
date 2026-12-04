begin;
create extension if not exists pgtap with schema extensions;
select plan(336);

-- Cast: A, B grown-ups (A's family is in America/Los_Angeles, B's in the default America/New_York).
-- D1 = device paired to A's child Maya, D2 = device paired to B's child Zed, U = unpaired anonymous user,
-- D3 = anonymous user that pairs during the test, D4 = device used by the status fixtures.
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-fam-a@example.test', false),
  ('b0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-fam-b@example.test', false),
  ('c0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c4000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c5000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c6000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c7000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true);
update public.profiles set timezone = 'America/Los_Angeles' where id = 'a0000000-0000-0000-0000-000000000001';

insert into public.children (id, owner_id, nickname, created_at) values
  ('11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Maya', '2020-01-01'),
  ('11111111-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Theo', '2020-01-02'),
  ('11111111-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', 'Zed', '2020-01-01'),
  ('11111111-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'Nia', '2020-01-04'),
  ('11111111-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'Pip', '2020-01-03'),
  ('11111111-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000001', 'Sam', '2020-01-05'),
  ('11111111-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000001', 'Late', '2020-01-06'),
  ('11111111-0000-0000-0000-000000000008', 'a0000000-0000-0000-0000-000000000001', 'Emp', '2020-01-07');
insert into public.devices (user_id, child_id, label) values
  ('c0000000-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000001', 'Maya iPad'),
  ('c4000000-0000-0000-0000-000000000004', '11111111-0000-0000-0000-000000000003', 'Zed tablet');

-- Test helpers (rolled back with the transaction).
create function public.t_start(p_subject text, p_lesson uuid default null) returns uuid
language plpgsql security definer set search_path = public
as $$
declare q uuid;
begin
  q := (public.start_quest(p_subject, p_lesson) ->> 'quest_id')::uuid;
  update public.quest_tokens set started_at = now() - interval '5 minutes' where id = q;
  return q;
end $$;
create function public.t_quest(p_subject text, p_correct int, p_detail jsonb default null, p_lesson uuid default null) returns json
language sql security definer set search_path = public
as $$ select public.award_quest(public.t_start(p_subject, p_lesson), p_correct, p_detail) $$;
create function public.t_detail(n int, okc int, skill text default 'math.add10') returns jsonb
language sql immutable
as $$
  select jsonb_agg(jsonb_build_object('s', skill, 'ok', g <= okc, 'q', 'What is ' || g || ' + 1?', 'a', g::text, 'c', g::text) order by g)
  from generate_series(1, n) g
$$;
create function public.t_base_sched() returns jsonb
language sql immutable
as $$ select '{"v":1,"enabled":false,"schoolDays":[1,2,3,4,5],"school":{"playFrom":"15:00","playUntil":"19:30","bedtime":"20:00"},"free":{"playFrom":"08:00","playUntil":"19:30","bedtime":"20:30"},"wake":"07:00"}'::jsonb $$;
create function public.t_flat_sched() returns jsonb
language sql immutable
as $$ select public.t_base_sched() || '{"enabled":true,"free":{"playFrom":"15:00","playUntil":"19:30","bedtime":"20:00"}}'::jsonb $$;
-- A whole-hour time zone in which the current local hour is p_hour (so local time can be steered in live RPC tests).
create function public.t_tz_for_hour(p_hour int) returns text
language plpgsql stable
as $$
declare h int := ((p_hour - extract(hour from now() at time zone 'utc')::int + 36) % 24) - 12;
begin
  return case when h = 0 then 'UTC' when h > 0 then 'Etc/GMT-' || h else 'Etc/GMT+' || (-h) end;
end $$;
create function public.t_err(p_sql text) returns text
language plpgsql
as $$
declare m text; d text;
begin
  execute p_sql;
  return 'no error';
exception when others then
  get stacked diagnostics m = message_text, d = pg_exception_detail;
  return m || '|' || coalesce(d, '');
end $$;

-- ===========================================================================
-- 1. Validators
-- ===========================================================================
select ok(public.valid_schedule(public.t_base_sched()), 'the default schedule is valid');
select ok(not public.valid_schedule(jsonb_set(public.t_base_sched(), '{school,playFrom}', '"19:30"')), 'playFrom must be before playUntil');
select ok(not public.valid_schedule(jsonb_set(public.t_base_sched(), '{free,bedtime}', '"23:35"')), 'bedtime after 23:30 is rejected');
select ok(public.valid_schedule(jsonb_set(public.t_base_sched(), '{free,bedtime}', '"23:30"')), 'bedtime 23:30 is allowed');
select ok(not public.valid_schedule(jsonb_set(jsonb_set(jsonb_set(public.t_base_sched(), '{school,playFrom}', '"08:00"'), '{school,playUntil}', '"12:00"'), '{school,bedtime}', '"17:55"')),
          'bedtime before 18:00 is rejected');
select ok(not public.valid_schedule(jsonb_set(public.t_base_sched(), '{school,bedtime}', '"19:00"')), 'playUntil may not be after bedtime');
select ok(not public.valid_schedule(jsonb_set(public.t_base_sched(), '{wake}', '"04:55"')), 'wake before 05:00 is rejected');
select ok(public.valid_schedule(jsonb_set(public.t_base_sched(), '{wake}', '"05:00"')), 'wake 05:00 is allowed');
select ok(public.valid_schedule(jsonb_set(public.t_base_sched(), '{wake}', '"09:30"')), 'wake 09:30 is allowed');
select ok(not public.valid_schedule(jsonb_set(public.t_base_sched(), '{wake}', '"09:35"')), 'wake after 09:30 is rejected');
select ok(not public.valid_schedule(jsonb_set(public.t_base_sched(), '{wake}', '"07:03"')), 'times must be in 5-minute steps');
select ok(not public.valid_schedule(public.t_base_sched() || '{"x":1}'), 'unknown schedule keys are rejected');
select ok(not public.valid_schedule(jsonb_set(public.t_base_sched(), '{school,extra}', '1')), 'unknown window keys are rejected');
select ok(not public.valid_schedule(jsonb_set(public.t_base_sched(), '{schoolDays}', '[1,1]')), 'duplicate school days are rejected');
select ok(not public.valid_schedule(jsonb_set(public.t_base_sched(), '{schoolDays}', '[8]')), 'school day 8 is rejected');
select ok(public.valid_schedule(jsonb_set(public.t_base_sched(), '{schoolDays}', '[]')), 'no school days is allowed');
select ok(public.valid_schedule(jsonb_set(public.t_base_sched(), '{schoolDays}', '[1,2,3,4,5,6,7]')), 'all seven days is allowed');
select ok(not public.valid_schedule(jsonb_set(public.t_base_sched(), '{v}', '2')), 'only version 1 is valid');
select ok(not public.valid_schedule(jsonb_set(public.t_base_sched(), '{enabled}', '"yes"')), 'enabled must be a boolean');
select ok(not public.valid_schedule('[]'::jsonb) and not public.valid_schedule('null'::jsonb), 'a schedule must be an object');
select ok(not public.valid_hhmm('"24:00"') and not public.valid_hhmm('5') and public.valid_hhmm('"23:55"'), 'valid_hhmm');

select ok(public.valid_word_list('["cat","dog","don''t","well-known"]'), 'a normal word list is valid');
select ok(public.valid_word_list('["Cat","Ice cream"]') and not public.valid_word_list('["Cat","cat"]'), 'capitals and two-word items are kept; distinct ignoring case (family 2)');
select ok(not public.valid_word_list('["a"]'), 'one-letter words are rejected');
select ok(not public.valid_word_list('["dog","dog"]'), 'duplicate words are rejected');
select ok(not public.valid_word_list('["ok!"]') and not public.valid_word_list('[1]') and not public.valid_word_list('{}'), 'bad characters and shapes are rejected');
select ok(public.valid_word_list((select jsonb_agg(chr(97 + g / 26) || chr(97 + g % 26)) from generate_series(1, 30) g)), '30 words are allowed');
select ok(not public.valid_word_list((select jsonb_agg(chr(97 + g / 26) || chr(97 + g % 26)) from generate_series(1, 31) g)), '31 words are rejected');
select ok(public.valid_word_list(jsonb_build_array(repeat('a', 30))) and not public.valid_word_list(jsonb_build_array(repeat('a', 31))), 'words are at most 30 characters (family 2)');

select ok(public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1}'), 'settings without subjects are valid (= all four)');
select ok(public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"subjects":["math","reading"]}'), 'a subject subset is valid');
select ok(not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"subjects":[]}'), 'at least one subject must stay on');
select ok(not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"subjects":["math","math"]}'), 'duplicate subjects are rejected');
select ok(not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"subjects":["music"]}'), 'unknown subjects are rejected');
select ok(not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"subjects":"math"}'), 'subjects must be an array');

select ok(public.valid_quest_detail(public.t_detail(5, 3)), 'a normal question detail is valid');
select ok(not public.valid_quest_detail(jsonb_set(public.t_detail(2, 1), '{0,q}', '"a < b"')), 'detail text with < is rejected');
select ok(not public.valid_quest_detail(jsonb_set(public.t_detail(2, 1), '{0,x}', '1')), 'detail with extra keys is rejected');
select ok(not public.valid_quest_detail(public.t_detail(21, 3)), 'more than 20 questions is rejected');
select ok(not public.valid_quest_detail(public.t_detail(2, 1) #- '{0,c}'), 'detail missing a key is rejected');
select ok(not public.valid_quest_detail(jsonb_set(public.t_detail(2, 1), '{0,s}', '"Bad Skill"')), 'skill ids must look like ids');
select ok(not public.valid_quest_detail(jsonb_set(public.t_detail(2, 1), '{0,ok}', '"yes"')), 'ok must be a boolean');
select ok(not public.valid_quest_detail(jsonb_set(public.t_detail(2, 1), '{0,a}', to_jsonb(repeat('x', 81)))), 'answers are at most 80 characters');

select is(jsonb_array_length(public.jsonb_diff_flat('{"a":1,"b":{"c":2,"d":3}}', '{"a":1,"b":{"c":5,"e":3}}')), 3, 'jsonb_diff_flat finds changed, removed and added keys');
select is(public.jsonb_diff_flat('{"a":{"b":1}}', '{"a":{"b":2}}'), '[{"key":"a.b","from":1,"to":2}]'::jsonb, 'jsonb_diff_flat uses dotted keys');

-- ===========================================================================
-- 2. Direct table writes by grown-ups: columns, validation, profiles
-- ===========================================================================
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select throws_ok($$update public.children set schedule = '{"v":1}' where id = '11111111-0000-0000-0000-000000000001'$$, '23514', null, 'an invalid schedule is refused by the database');
select throws_ok($$update public.children set word_list = '["B@D"]' where id = '11111111-0000-0000-0000-000000000001'$$, '23514', null, 'an invalid word list is refused by the database');
select throws_ok($$update public.children set settings = settings || '{"subjects":[]}' where id = '11111111-0000-0000-0000-000000000001'$$, '23514', null, 'empty subjects are refused by the database');
select lives_ok($$update public.children set schedule = public.t_base_sched() || '{"enabled":true}', word_list = '["cat","dog"]' where id = '11111111-0000-0000-0000-000000000001'$$, 'a valid schedule and word list are accepted');
select throws_ok($$update public.children set balance_seconds = 86400 where id = '11111111-0000-0000-0000-000000000001'$$, '42501', null, 'a parent cannot write the jar directly');
select throws_ok($$update public.children set locked = true where id = '11111111-0000-0000-0000-000000000001'$$, '42501', null, 'a parent cannot lock directly (set_pause is the way)');
select throws_ok($$update public.children set stars = 5 where id = '11111111-0000-0000-0000-000000000001'$$, '42501', null, 'a parent cannot write stars directly');
select throws_ok($$insert into public.children (owner_id, nickname, balance_seconds) values ('a0000000-0000-0000-0000-000000000001', 'Cheat', 5000)$$, '42501', null, 'a parent cannot create a child with a pre-filled jar');
select lives_ok($$insert into public.children (id, owner_id, nickname, avatar, settings, schedule, word_list, videos) values ('11111111-0000-0000-0000-0000000000f1', 'a0000000-0000-0000-0000-000000000001', 'Tmp', 'teal', '{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1}', public.t_base_sched(), '[]', '[]')$$, 'a parent can create a child with the allowed columns');
select throws_ok($$update public.profiles set timezone = 'Mars/Phobos' where id = 'a0000000-0000-0000-0000-000000000001'$$, 'P0001', 'invalid_timezone', 'an unknown time zone is rejected');
select lives_ok($$update public.profiles set timezone = 'America/Los_Angeles', teaching = true, onboarded = true where id = 'a0000000-0000-0000-0000-000000000001'$$, 'a parent can set time zone, teaching and onboarded');
select throws_ok($$update public.profiles set created_at = now() where id = 'a0000000-0000-0000-0000-000000000001'$$, '42501', null, 'profile columns outside the grant stay closed');
select is((select teaching and onboarded from public.profiles where id = 'a0000000-0000-0000-0000-000000000001'), true, 'teaching and onboarded saved');
with u as (update public.profiles set teaching = true where id = 'b0000000-0000-0000-0000-000000000002' returning 1)
  select is((select count(*)::int from u), 0, 'a parent cannot update another parent''s profile');
reset role;
update public.profiles set teaching = false, onboarded = false where id = 'a0000000-0000-0000-0000-000000000001';

-- ===========================================================================
-- 3. Surface: grants, realtime
-- ===========================================================================
select ok(not has_table_privilege('authenticated', 'public.activity_events', 'insert')
      and not has_table_privilege('authenticated', 'public.activity_events', 'update')
      and not has_table_privilege('authenticated', 'public.activity_events', 'delete')
      and has_table_privilege('authenticated', 'public.activity_events', 'select'), 'activity_events: clients can only select');
select ok(not has_table_privilege('authenticated', 'public.time_requests', 'insert')
      and not has_table_privilege('authenticated', 'public.time_requests', 'update')
      and not has_table_privilege('authenticated', 'public.time_requests', 'delete')
      and has_table_privilege('authenticated', 'public.time_requests', 'select'), 'time_requests: clients can only select');
select ok(not has_table_privilege('anon', 'public.activity_events', 'select')
      and not has_table_privilege('anon', 'public.time_requests', 'select'), 'anon has nothing on the new tables');
select ok((select relrowsecurity from pg_class where oid = 'public.activity_events'::regclass)
      and (select relrowsecurity from pg_class where oid = 'public.time_requests'::regclass), 'RLS is on for the new tables');
select ok(not has_function_privilege('authenticated', 'public.play_state(uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.play_state_at(uuid, timestamptz)', 'execute')
      and not has_function_privilege('authenticated', 'public.family_tz(uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.family_day(uuid, timestamptz)', 'execute')
      and not has_function_privilege('authenticated', 'public.log_activity(uuid, text, text, uuid, jsonb, timestamptz, timestamptz)', 'execute')
      and not has_function_privilege('authenticated', 'public.streak_days_at(uuid, date)', 'execute')
      and not has_function_privilege('authenticated', 'public.child_today(uuid, uuid)', 'execute'), 'internal helpers are not callable by clients');
select ok(has_function_privilege('authenticated', 'public.request_time(int, text)', 'execute')
      and has_function_privilege('authenticated', 'public.decide_request(uuid, boolean, int, text)', 'execute')
      and has_function_privilege('authenticated', 'public.weekly_summary(uuid, date)', 'execute')
      and has_function_privilege('authenticated', 'public.set_pause(uuid, text)', 'execute'), 'the client RPCs are callable by signed-in users');
select ok(not has_function_privilege('anon', 'public.request_time(int, text)', 'execute')
      and not has_function_privilege('anon', 'public.today_overview()', 'execute')
      and not has_function_privilege('anon', 'public.decide_request(uuid, boolean, int, text)', 'execute')
      and not has_function_privilege('anon', 'public.kid_state()', 'execute')
      and not has_function_privilege('anon', 'public.award_quest(uuid, int, jsonb)', 'execute')
      and not has_function_privilege('anon', 'public.spend_time(int, uuid, text, text, timestamptz)', 'execute'), 'the signed-out role cannot call any RPC');
select is((select count(*)::int from pg_publication_tables
           where pubname = 'supabase_realtime' and schemaname = 'public'
             and tablename in ('children', 'time_requests', 'activity_events', 'devices')), 4, 'the four live tables are in the realtime publication');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosecdef and not exists (
             select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')), 0,
          'every security definer function pins search_path');

-- ===========================================================================
-- 4. Time zones: the family-local day
-- ===========================================================================
select is(public.family_tz('11111111-0000-0000-0000-000000000001'), 'America/Los_Angeles', 'family_tz reads the owner''s time zone');
select is(public.family_tz('11111111-0000-0000-0000-000000000003'), 'America/New_York', 'the default time zone is America/New_York');
select is(public.family_day('11111111-0000-0000-0000-000000000001', '2026-12-03 07:30:00+00'), '2026-12-02'::date, 'LA 23:30 is still Dec 2 (UTC says Dec 3)');
select is(public.family_day('11111111-0000-0000-0000-000000000001', '2026-12-03 08:30:00+00'), '2026-12-03'::date, 'LA 00:30 is Dec 3');
select is(public.family_day('11111111-0000-0000-0000-000000000003', '2026-12-03 04:30:00+00'), '2026-12-02'::date, 'New York 23:30 is still Dec 2');
select is(public.family_day('11111111-0000-0000-0000-000000000003', '2026-12-03 05:30:00+00'), '2026-12-03'::date, 'New York 00:30 is Dec 3');

-- The daily earning cap resets at local midnight: move the family across a day boundary and earn again.
update public.profiles set timezone = 'Etc/GMT+12' where id = 'a0000000-0000-0000-0000-000000000001';
update public.children set settings = settings || '{"dailyMaxMinutes":5,"minutesPerQuest":10}', balance_seconds = 0,
  earned_date = null, earned_seconds = 0, schedule = public.t_base_sched() where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.r', public.t_quest('math', 5)::text, true);
select is((current_setting('t.r')::jsonb ->> 'seconds_awarded')::int, 300, 'tz A: first set earns up to the 5 minute cap');
select set_config('t.r', public.t_quest('math', 5)::text, true);
select is((current_setting('t.r')::jsonb ->> 'seconds_awarded')::int, 0, 'tz A: the cap is reached, no more time today');
reset role;
select set_config('t.day1', (select earned_date::text from public.children where id = '11111111-0000-0000-0000-000000000001'), true);
select is(current_setting('t.day1')::date, (now() at time zone 'Etc/GMT+12')::date, 'the ledger day is the family-local day');
update public.profiles set timezone = 'Etc/GMT-14' where id = 'a0000000-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.r', public.t_quest('math', 5)::text, true);
select is((current_setting('t.r')::jsonb ->> 'seconds_awarded')::int, 300, 'tz B (a later local day): the cap has reset and the set earns again');
select is((current_setting('t.r')::jsonb ->> 'earned_today_seconds')::int, 300, 'earned_today_seconds counts only the new local day');
select is((public.kid_state() -> 'earned_today_seconds')::text::int, 300, 'kid_state reports the same local-day total');
reset role;
select ok((select earned_date from public.children where id = '11111111-0000-0000-0000-000000000001') > current_setting('t.day1')::date, 'the ledger day moved forward');
update public.profiles set timezone = 'America/Los_Angeles' where id = 'a0000000-0000-0000-0000-000000000001';
update public.children set settings = settings || '{"dailyMaxMinutes":60}', balance_seconds = 0, earned_date = null, earned_seconds = 0
  where id = '11111111-0000-0000-0000-000000000001';

-- ===========================================================================
-- 5. play_state fixtures (LA family: school days Mon-Fri 15:00-19:30 bedtime 20:00, other days 08:00-19:30 bedtime 20:30, wake 07:00)
-- ===========================================================================
update public.children set schedule = public.t_base_sched() || '{"enabled":true}', balance_seconds = 600, locked = false, locked_until = null
  where id in ('11111111-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000003');
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-02 22:00:00+00'),
  '{"can_play":false,"can_practice":true,"block":"before_window","until":"2026-12-02T23:00:00.000Z"}'::jsonb, 'Wed 14:00: before the school-day window');
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-03 00:00:00+00'),
  '{"can_play":true,"can_practice":true,"block":"ok","until":null}'::jsonb, 'Wed 16:00: inside the window');
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-03 03:45:00+00'),
  '{"can_play":false,"can_practice":true,"block":"after_window","until":"2026-12-03T23:00:00.000Z"}'::jsonb, 'Wed 19:45: after the window, next playFrom is Thursday 15:00');
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-03 04:00:00+00'),
  '{"can_play":false,"can_practice":false,"block":"bedtime","until":"2026-12-03T15:00:00.000Z"}'::jsonb, 'Wed 20:00 sharp: bedtime until 07:00');
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-03 14:00:00+00'),
  '{"can_play":false,"can_practice":false,"block":"bedtime","until":"2026-12-03T15:00:00.000Z"}'::jsonb, 'Thu 06:00: still bedtime (before wake)');
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-05 17:00:00+00'),
  '{"can_play":true,"can_practice":true,"block":"ok","until":null}'::jsonb, 'Sat 09:00: the free-day window applies');
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-05 15:30:00+00'),
  '{"can_play":false,"can_practice":true,"block":"before_window","until":"2026-12-05T16:00:00.000Z"}'::jsonb, 'Sat 07:30: awake but before 08:00');
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-05 03:45:00+00'),
  '{"can_play":false,"can_practice":true,"block":"after_window","until":"2026-12-05T16:00:00.000Z"}'::jsonb, 'Fri 19:45: next playFrom is Saturday''s 08:00');
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-06 04:15:00+00'),
  '{"can_play":false,"can_practice":true,"block":"after_window","until":"2026-12-06T16:00:00.000Z"}'::jsonb, 'Sat 20:15: the free-day bedtime is 20:30');
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-06 04:30:00+00'),
  '{"can_play":false,"can_practice":false,"block":"bedtime","until":"2026-12-06T15:00:00.000Z"}'::jsonb, 'Sat 20:30: free-day bedtime');
-- DST: New York spring forward (Mar 8 2026) and fall back (Nov 1 2026)
select is(public.play_state_at('11111111-0000-0000-0000-000000000003', '2026-03-08 02:00:00+00'),
  '{"can_play":false,"can_practice":false,"block":"bedtime","until":"2026-03-08T11:00:00.000Z"}'::jsonb, 'Sat 21:00 EST: bedtime ends Sunday 07:00 EDT (11:00Z)');
select is(public.play_state_at('11111111-0000-0000-0000-000000000003', '2026-11-01 01:00:00+00'),
  '{"can_play":false,"can_practice":false,"block":"bedtime","until":"2026-11-01T12:00:00.000Z"}'::jsonb, 'Sat 21:00 EDT: bedtime ends Sunday 07:00 EST (12:00Z)');
-- Pause, empty jar, precedence
update public.children set locked = true, locked_until = '2026-12-03 02:00:00+00' where id = '11111111-0000-0000-0000-000000000001';
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-03 00:00:00+00'),
  '{"can_play":false,"can_practice":true,"block":"paused","until":"2026-12-03T02:00:00.000Z"}'::jsonb, 'paused until a time: practice allowed, play blocked');
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-03 02:30:00+00'),
  '{"can_play":true,"can_practice":true,"block":"ok","until":null}'::jsonb, 'a pause that has run out no longer blocks');
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-03 04:30:00+00'),
  '{"can_play":false,"can_practice":false,"block":"bedtime","until":"2026-12-03T15:00:00.000Z"}'::jsonb, 'bedtime wins over a pause');
update public.children set locked = true, locked_until = null where id = '11111111-0000-0000-0000-000000000001';
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-03 00:00:00+00'),
  '{"can_play":false,"can_practice":true,"block":"paused","until":null}'::jsonb, 'an indefinite pause has no end');
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-02 22:00:00+00') ->> 'block', 'paused', 'a pause wins over the before-window block');
update public.children set locked = false, locked_until = null, balance_seconds = 0 where id = '11111111-0000-0000-0000-000000000001';
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-03 00:00:00+00'),
  '{"can_play":false,"can_practice":true,"block":"empty","until":null}'::jsonb, 'an empty jar blocks play only');
update public.children set schedule = public.t_base_sched(), balance_seconds = 600 where id = '11111111-0000-0000-0000-000000000001';
select is(public.play_state_at('11111111-0000-0000-0000-000000000001', '2026-12-03 09:00:00+00') ->> 'block', 'ok', 'with the schedule off, 01:00 is fine');
select is(public.play_state('11111111-0000-0000-0000-000000000001')::jsonb ->> 'block', 'ok', 'play_state(child) is play_state_at(child, now())');

-- ===========================================================================
-- 6. start_quest: bedtime and subjects
-- ===========================================================================
update public.profiles set timezone = public.t_tz_for_hour(2) where id = 'a0000000-0000-0000-0000-000000000001';
update public.children set schedule = public.t_base_sched() || '{"enabled":true}', balance_seconds = 600 where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.start_quest('math')$$, 'P0001', 'bedtime', 'start_quest is refused at bedtime');
reset role;
update public.profiles set timezone = public.t_tz_for_hour(12) where id = 'a0000000-0000-0000-0000-000000000001';
update public.children set schedule = public.t_flat_sched() where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select lives_ok($$select public.start_quest('math')$$, 'practice is allowed before the play window');
reset role;
update public.profiles set timezone = public.t_tz_for_hour(17) where id = 'a0000000-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select lives_ok($$select public.start_quest('math')$$, 'practice is allowed inside the play window');
select is((public.kid_state() -> 'play_state' ->> 'block'), 'ok', 'and play is allowed there (jar is not empty)');
reset role;
update public.profiles set timezone = 'America/Los_Angeles' where id = 'a0000000-0000-0000-0000-000000000001';
update public.children set schedule = public.t_base_sched(), settings = settings || '{"subjects":["math","reading"]}' where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.start_quest('spelling')$$, 'P0001', 'subject_off', 'a switched-off subject is refused');
select lives_ok($$select public.start_quest('reading')$$, 'an enabled subject is allowed');
select throws_ok($$select public.start_quest('lesson')$$, 'P0001', 'invalid_input', 'lessons are not governed by the subject switches');
reset role;
update public.children set settings = settings - 'subjects' where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select lives_ok($$select public.start_quest('spelling')$$, 'with no subjects key every subject is on');

-- ===========================================================================
-- 7. request_time / cancel_request
-- ===========================================================================
reset role;
delete from public.time_requests;
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
update public.children set balance_seconds = 120, locked = false, locked_until = null, schedule = public.t_base_sched()
  where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.request_time(7, 'weekend')$$, 'P0001', 'invalid_input', 'minutes must be 5, 10 or 15');
select throws_ok($$select public.request_time(10, 'because')$$, 'P0001', 'invalid_input', 'the reason must be one of the fixed list');
select throws_ok($$select public.request_time(null, 'weekend')$$, 'P0001', 'invalid_input', 'minutes are required');
select set_config('t.req', public.request_time(10, 'finish_video')::text, true);
select is(current_setting('t.req')::jsonb ->> 'status', 'pending', 'a request starts pending');
select is((current_setting('t.req')::jsonb ->> 'minutes')::int, 10, 'it carries the asked minutes');
select ok((current_setting('t.req')::jsonb ->> 'expires_at')::timestamptz = (current_setting('t.req')::jsonb ->> 'created_at')::timestamptz + interval '10 minutes', 'it expires after 10 minutes');
select is(public.request_time(15, 'weekend') ->> 'id', current_setting('t.req')::jsonb ->> 'id', 'a second ask returns the pending request unchanged');
select is(public.request_time(15, 'weekend') ->> 'minutes', '10', 'the pending request keeps its original minutes');
select is((select count(*)::int from public.time_requests), 1, 'the paired device can read its own requests');
select is((public.kid_state() -> 'pending_request' ->> 'id'), current_setting('t.req')::jsonb ->> 'id', 'kid_state returns the pending request');
select is((public.kid_state() ->> 'requests_today')::int, 1, 'kid_state counts the requests today');
reset role;
select set_config('request.jwt.claims', '{"sub":"c4000000-0000-0000-0000-000000000004","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is((select count(*)::int from public.time_requests), 0, 'a device paired to another family sees none of them');
select throws_ok($$select public.cancel_request((select id from public.time_requests limit 1))$$, 'P0001', 'not_found', 'cancel of an unseen request fails');
select throws_ok(format('select public.cancel_request(%L)', current_setting('t.req')::jsonb ->> 'id'), 'P0001', 'not_found', 'another family''s device cannot cancel it');
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is((select count(*)::int from public.time_requests), 1, 'the owner can read the request');
select throws_ok($$insert into public.time_requests (child_id, minutes, reason) values ('11111111-0000-0000-0000-000000000001', 5, 'weekend')$$, '42501', null, 'a parent cannot insert requests');
select throws_ok($$update public.time_requests set status = 'approved'$$, '42501', null, 'a parent cannot edit requests');
reset role;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is((select count(*)::int from public.time_requests), 0, 'another parent cannot read the request');
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$update public.time_requests set status = 'approved'$$, '42501', null, 'a device cannot approve its own request');
select throws_ok($$insert into public.time_requests (child_id, minutes, reason) values ('11111111-0000-0000-0000-000000000001', 5, 'weekend')$$, '42501', null, 'a device cannot insert requests directly');
select lives_ok($$select public.cancel_request((current_setting('t.req')::jsonb ->> 'id')::uuid)$$, 'the device cancels its own pending request');
select throws_ok($$select public.cancel_request((current_setting('t.req')::jsonb ->> 'id')::uuid)$$, 'P0001', 'not_found', 'a cancelled request cannot be cancelled again');
reset role;
select is((select status from public.time_requests where id = (current_setting('t.req')::jsonb ->> 'id')::uuid), 'cancelled', 'status is cancelled');
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select lives_ok($$select public.request_time(5, 'with_friend')$$, 'after a cancel a new request is allowed');
reset role;
update public.time_requests set status = 'denied' where status = 'pending';
update public.children set balance_seconds = 300 where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.request_time(5, 'weekend')$$, 'P0001', 'not_now', 'not_now when the jar already holds 5 minutes');
reset role;
update public.children set balance_seconds = 299, locked = true, locked_until = null where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.request_time(5, 'weekend')$$, 'P0001', 'not_now', 'not_now while paused');
reset role;
update public.children set locked = false, locked_until = null, schedule = public.t_base_sched() || '{"enabled":true}' where id = '11111111-0000-0000-0000-000000000001';
update public.profiles set timezone = public.t_tz_for_hour(2) where id = 'a0000000-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.request_time(5, 'weekend')$$, 'P0001', 'not_now', 'not_now at bedtime');
reset role;
update public.profiles set timezone = public.t_tz_for_hour(12) where id = 'a0000000-0000-0000-0000-000000000001';
update public.children set schedule = public.t_flat_sched() where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.request_time(5, 'weekend')$$, 'P0001', 'not_now', 'not_now before the play window');
reset role;
update public.profiles set timezone = 'America/Los_Angeles' where id = 'a0000000-0000-0000-0000-000000000001';
update public.children set balance_seconds = 0, schedule = public.t_base_sched() where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select lives_ok($$select public.request_time(5, 'weekend')$$, 'an empty jar may ask');
reset role;
update public.time_requests set status = 'cancelled' where status = 'pending';
delete from public.time_requests;
insert into public.time_requests (child_id, minutes, reason, status)
  select '11111111-0000-0000-0000-000000000001', 5, 'weekend', 'expired' from generate_series(1, 5);
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.request_time(5, 'weekend')$$, 'P0001', 'daily_limit', 'five requests in the family-local day is the limit');
reset role;
delete from public.time_requests;
insert into public.time_requests (child_id, minutes, reason, status, created_at, expires_at)
  select '11111111-0000-0000-0000-000000000001', 5, 'weekend', 'expired', now() - interval '2 days', now() - interval '2 days' from generate_series(1, 5);
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select lives_ok($$select public.request_time(5, 'weekend')$$, 'requests from earlier days do not count');
reset role;
select set_config('request.jwt.claims', '{"sub":"c5000000-0000-0000-0000-000000000005","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.request_time(5, 'weekend')$$, 'P0001', 'not_paired', 'an unpaired user cannot ask');
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select throws_ok($$select public.request_time(5, 'weekend')$$, 'P0001', 'not_paired', 'a grown-up has no device to ask from');
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok($$select public.request_time(5, 'weekend')$$, '42501', null, 'the signed-out role cannot call request_time');
select throws_ok($$select * from public.time_requests$$, '42501', null, 'the signed-out role cannot read requests');
select throws_ok($$select * from public.activity_events$$, '42501', null, 'the signed-out role cannot read the activity log');

-- ===========================================================================
-- 8. decide_request
-- ===========================================================================
reset role;
delete from public.time_requests;
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
update public.children set balance_seconds = 120 where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.req', public.request_time(10, 'finish_video')::text, true);
select throws_ok($$select public.decide_request(gen_random_uuid(), true)$$, 'P0001', 'not_owner', 'a device cannot decide requests');
reset role;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select throws_ok($$select public.decide_request((current_setting('t.req')::jsonb ->> 'id')::uuid, true)$$, 'P0001', 'not_found', 'another family''s parent cannot decide (and learns nothing)');
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select throws_ok($$select public.decide_request(gen_random_uuid(), true)$$, 'P0001', 'not_found', 'an unknown request is not_found');
select throws_ok($$select public.decide_request((current_setting('t.req')::jsonb ->> 'id')::uuid, null)$$, 'P0001', 'invalid_input', 'approve must be given');
select throws_ok($$select public.decide_request((current_setting('t.req')::jsonb ->> 'id')::uuid, true, 61)$$, 'P0001', 'invalid_input', 'at most 60 minutes can be given');
select throws_ok($$select public.decide_request((current_setting('t.req')::jsonb ->> 'id')::uuid, true, 0)$$, 'P0001', 'invalid_input', 'at least 1 minute');
select set_config('t.dec', public.decide_request((current_setting('t.req')::jsonb ->> 'id')::uuid, true, 5)::text, true);
select is(current_setting('t.dec')::jsonb, '{"status":"approved","granted_minutes":5,"balance_seconds":420}'::jsonb, 'approving with a smaller amount grants it and returns the new jar');
select is(public.t_err('select public.decide_request(''' || (current_setting('t.req')::jsonb ->> 'id') || ''', false)'), 'not_pending|approved', 'a second decision is not_pending and says what happened');
select is((select balance_seconds from public.children where id = '11111111-0000-0000-0000-000000000001'), 420, 'the jar holds the granted minutes (120 + 300 seconds)');
select is((select count(*)::int from public.time_requests where status = 'approved' and granted_minutes = 5 and decided_by = 'a0000000-0000-0000-0000-000000000001'), 1, 'the request records outcome, amount and who decided');
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is((public.kid_state() ->> 'pending_request'), null, 'the child no longer has a pending request');
select is((public.kid_state() -> 'last_request' ->> 'status'), 'approved', 'the child sees the outcome as last_request');
select is((public.kid_state() -> 'child' ->> 'balance_seconds')::int, 420, 'and the jar shows the minutes');
reset role;
update public.children set balance_seconds = 100 where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.req', public.request_time(15, 'something_else')::text, true);
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is(public.decide_request((current_setting('t.req')::jsonb ->> 'id')::uuid, true) ->> 'granted_minutes', '15', 'approving with no amount grants what was asked');
reset role;
update public.children set balance_seconds = 100 where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.req', public.request_time(5, 'weekend')::text, true);
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is(public.decide_request((current_setting('t.req')::jsonb ->> 'id')::uuid, false)::jsonb, '{"status":"denied","granted_minutes":null,"balance_seconds":100}'::jsonb, 'denying leaves the jar alone');
reset role;
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'decision'), 3, 'each decision is logged');
select is((select data from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'decision' and (data ->> 'approved')::boolean = false),
          jsonb_build_object('request_id', current_setting('t.req')::jsonb ->> 'id', 'approved', false, 'minutes_requested', 5, 'minutes_granted', 0), 'the decision data has the agreed shape');
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'request'), 3, 'each ask is logged (3 so far)');
update public.children set balance_seconds = 0 where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.req', public.request_time(10, 'weekend')::text, true);
reset role;
update public.time_requests set expires_at = now() - interval '1 second' where id = (current_setting('t.req')::jsonb ->> 'id')::uuid;
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is(public.t_err('select public.decide_request(''' || (current_setting('t.req')::jsonb ->> 'id') || ''', true)'), 'not_pending|expired', 'an expired request cannot be approved');
select is((select count(*)::int from public.list_requests(30)), 4, 'the next read marks it expired (four requests so far)');
reset role;
select is((select status from public.time_requests where id = (current_setting('t.req')::jsonb ->> 'id')::uuid), 'expired', 'and it is marked expired');
select is((select balance_seconds from public.children where id = '11111111-0000-0000-0000-000000000001'), 0, 'nothing was granted');
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.req', public.request_time(10, 'weekend')::text, true);
select lives_ok($$select public.cancel_request((current_setting('t.req')::jsonb ->> 'id')::uuid)$$, 'cancelled before the parent answers');
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is(public.t_err('select public.decide_request(''' || (current_setting('t.req')::jsonb ->> 'id') || ''', true)'), 'not_pending|cancelled', 'a cancelled request cannot be approved');
reset role;
update public.children set balance_seconds = 100 where id = '11111111-0000-0000-0000-000000000001';
update public.time_requests set created_at = created_at - interval '2 days' where child_id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.req', public.request_time(15, 'weekend')::text, true);
reset role;
update public.children set balance_seconds = 86300 where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is((public.decide_request((current_setting('t.req')::jsonb ->> 'id')::uuid, true) ->> 'balance_seconds')::int, 86400, 'the jar never exceeds 24 hours');
-- list_requests
select is((select count(*)::int from public.list_requests(30)), 6, 'list_requests returns the owner''s requests in the window');
select is((select (j ->> 'nickname') from public.list_requests(30) j limit 1), 'Maya', 'each row carries the child nickname');
select is((select count(*)::int from public.list_requests(0)), 1, 'the window is clamped to at least a day (only today''s request)');
reset role;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is((select count(*)::int from public.list_requests(30)), 0, 'another parent sees none of them');
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select * from public.list_requests(30)$$, 'P0001', 'not_owner', 'a device cannot list requests');
reset role;
update public.time_requests set status = 'pending', expires_at = now() - interval '1 minute'
  where id = (select id from public.time_requests where status = 'denied' limit 1);
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is((public.kid_state() ->> 'pending_request'), null, 'kid_state expires a stale pending request');
reset role;
select is((select count(*)::int from public.time_requests where status = 'expired'), 2, 'stale pending requests are marked expired (1 earlier, 1 now)');

-- ===========================================================================
-- 9. set_pause, lazy pause_ended
-- ===========================================================================
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
update public.children set locked = false, locked_until = null, balance_seconds = 600 where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is(public.set_pause('11111111-0000-0000-0000-000000000001', 'hour') ->> 'locked', 'true', 'pause for an hour locks');
select is((select locked_until from public.children where id = '11111111-0000-0000-0000-000000000001'), now() + interval '1 hour', 'for exactly one hour');
select ok((public.set_pause('11111111-0000-0000-0000-000000000001', 'tomorrow') ->> 'locked_until')::timestamptz > now(), 'until tomorrow morning is in the future');
select is((select (locked_until at time zone 'America/Los_Angeles')::time from public.children where id = '11111111-0000-0000-0000-000000000001'), '07:00'::time, 'at the schedule''s wake time in the family zone');
select ok((select locked_until <= now() + interval '25 hours' from public.children where id = '11111111-0000-0000-0000-000000000001'), 'and never more than a day away');
select is(public.set_pause('11111111-0000-0000-0000-000000000001', 'indefinite') ->> 'locked_until', null, 'indefinite has no end');
select is((select locked from public.children where id = '11111111-0000-0000-0000-000000000001'), true, 'and stays locked');
select is(public.set_pause('11111111-0000-0000-0000-000000000001', 'off') ->> 'locked', 'false', 'off unlocks');
select throws_ok($$select public.set_pause('11111111-0000-0000-0000-000000000001', 'forever')$$, 'P0001', 'invalid_input', 'unknown pause modes are refused');
select throws_ok($$select public.set_pause('11111111-0000-0000-0000-000000000003', 'hour')$$, 'P0001', 'not_owner', 'a parent cannot pause another family''s child');
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.set_pause('11111111-0000-0000-0000-000000000001', 'off')$$, 'P0001', 'not_owner', 'a device cannot lift a pause');
reset role;
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'pause'), 3, 'three pauses logged exactly once each (no duplicate from the trigger)');
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'resume'), 1, 'one resume logged');
select is((select data ->> 'mode' from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'pause' order by id limit 1), 'hour', 'the pause event records the mode');
select is((select data from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'pause' order by id desc limit 1), '{"until":null,"mode":"indefinite"}'::jsonb, 'indefinite pause data');
select is((select actor || ':' || (actor_id = 'a0000000-0000-0000-0000-000000000001')::text from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'resume'), 'parent:true', 'the actor is the parent');
-- a direct (non-RPC) lock flip is still audited, as an indefinite pause
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
update public.children set locked = true where id = '11111111-0000-0000-0000-000000000001';
select is((select data ->> 'mode' from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'pause'), 'indefinite', 'a direct lock change is audited as an indefinite pause');
-- lazy pause_ended
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
update public.children set locked = true, locked_until = now() - interval '1 minute' where id = '11111111-0000-0000-0000-000000000001';
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is((public.kid_state() -> 'child' ->> 'locked'), 'false', 'kid_state clears a pause that ran out');
select is((public.kid_state() -> 'play_state' ->> 'block'), 'ok', 'and play_state no longer says paused');
reset role;
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'pause_ended'), 1, 'pause_ended is logged once');
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'resume'), 0, 'and is not double-logged as a resume');
select is((select actor from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'pause_ended'), 'system', 'by the system');
update public.children set locked = true, locked_until = now() - interval '1 minute' where id = '11111111-0000-0000-0000-000000000002';
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is(jsonb_array_length(public.today_overview()::jsonb), 8, 'today_overview lists all of the parent''s children (and runs maintenance)');
reset role;
select is((select locked from public.children where id = '11111111-0000-0000-0000-000000000002'), false, 'today_overview also ends expired pauses');
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000002' and kind = 'pause_ended'), 1, 'and logs them');

-- ===========================================================================
-- 10. Rules / words audit, device link events, cascades
-- ===========================================================================
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
update public.children set settings = settings || '{"dailyMaxMinutes":45}' where id = '11111111-0000-0000-0000-000000000001';
reset role;
select is((select data from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'rules'),
          '{"changes":[{"key":"dailyMaxMinutes","from":60,"to":45}]}'::jsonb, 'a rules change logs exactly the changed keys');
select is((select actor || ':' || (actor_id = 'a0000000-0000-0000-0000-000000000001')::text from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'rules'), 'parent:true', 'by the parent');
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
update public.children set schedule = jsonb_set(jsonb_set(schedule, '{enabled}', 'true'), '{school,playFrom}', '"16:00"') where id = '11111111-0000-0000-0000-000000000001';
reset role;
select is((select data from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'rules'),
          '{"changes":[{"key":"schedule.enabled","from":false,"to":true},{"key":"schedule.school.playFrom","from":"15:00","to":"16:00"}]}'::jsonb, 'schedule changes use dotted keys');
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
update public.children set settings = settings || '{"subjects":["math"]}' where id = '11111111-0000-0000-0000-000000000001';
reset role;
select is((select data from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'rules'),
          '{"changes":[{"key":"subjects","from":["math","spelling","reading","patterns"],"to":["math"]}]}'::jsonb, 'an unset subjects key is shown as all four');
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
update public.children set nickname = 'Maya', videos = '[{"id":"abcdefghijk","title":"Frogs"}]' where id = '11111111-0000-0000-0000-000000000001';
reset role;
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001'), 0, 'changes that are not rules or words (name, videos) are not logged');
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
update public.children set word_list = '["cat","dog","bird"]' where id = '11111111-0000-0000-0000-000000000001';
update public.children set word_list = '[]' where id = '11111111-0000-0000-0000-000000000001';
reset role;
select is((select array_agg((data ->> 'count')::int order by id) from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'words'), array[3, 0], 'word list saves are logged with the count');
-- a rewrite of everything at once must still be loggable (payload is capped, never an error)
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select lives_ok($$update public.children set
    settings = '{"minutesPerQuest":15,"dailyMaxMinutes":90,"questionsPerQuest":8,"passMark":6,"difficulty":3,"subjects":["spelling","patterns"]}',
    schedule = '{"v":1,"enabled":false,"schoolDays":[1,3,5],"school":{"playFrom":"16:05","playUntil":"18:05","bedtime":"19:05"},"free":{"playFrom":"09:05","playUntil":"18:35","bedtime":"21:05"},"wake":"06:05"}'
  where id = '11111111-0000-0000-0000-000000000001'$$, 'rewriting every rule at once works');
reset role;
select ok((select pg_column_size(data) <= 1500 and jsonb_array_length(data -> 'changes') >= 10 from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'rules'), 'and logs a full change list under the size limit');
update public.children set settings = '{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1}', schedule = public.t_base_sched(), word_list = '["cat","dog"]'
  where id = '11111111-0000-0000-0000-000000000001';
-- pairing / unlinking events
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000002';
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select set_config('t.code', public.create_pairing_code('11111111-0000-0000-0000-000000000002')::jsonb ->> 'code', true);
reset role;
select set_config('request.jwt.claims', '{"sub":"c6000000-0000-0000-0000-000000000006","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is(public.pair_device(current_setting('t.code'), 'Theo tablet'), '11111111-0000-0000-0000-000000000002'::uuid, 'D3 pairs with the code');
reset role;
select is((select data from public.activity_events where child_id = '11111111-0000-0000-0000-000000000002' and kind = 'device_linked'), '{"label":"Theo tablet"}'::jsonb, 'pairing logs device_linked');
select is((select actor from public.activity_events where child_id = '11111111-0000-0000-0000-000000000002' and kind = 'device_linked'), 'system', 'as a system event');
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select lives_ok($$delete from public.devices where user_id = 'c6000000-0000-0000-0000-000000000006'$$, 'the parent unlinks the device');
reset role;
select is((select data from public.activity_events where child_id = '11111111-0000-0000-0000-000000000002' and kind = 'device_unlinked'), '{"label":"Theo tablet"}'::jsonb, 'unlinking logs device_unlinked');
insert into public.devices (user_id, child_id, label) values ('c6000000-0000-0000-0000-000000000006', '11111111-0000-0000-0000-0000000000f1', 'Temp');
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select lives_ok($$delete from public.children where id = '11111111-0000-0000-0000-0000000000f1'$$, 'removing a child with a linked device cascades without error');
reset role;
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-0000000000f1'), 0, 'and leaves no orphaned log rows');

-- ===========================================================================
-- 11. award_quest: detail, activity, streak, retention
-- ===========================================================================
update public.profiles set timezone = 'America/Los_Angeles' where id = 'a0000000-0000-0000-0000-000000000001';
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
delete from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001';
update public.children set settings = '{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1}',
  schedule = public.t_base_sched(), balance_seconds = 0, earned_date = null, earned_seconds = 0, locked = false, locked_until = null
  where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.q', public.t_start('math')::text, true);
select throws_ok($$select public.award_quest(current_setting('t.q')::uuid, 5, public.t_detail(4, 4))$$, 'P0001', 'invalid_input', 'detail must cover every question');
select throws_ok($$select public.award_quest(current_setting('t.q')::uuid, 4, public.t_detail(5, 3))$$, 'P0001', 'invalid_input', 'the number of right answers in detail must match p_correct');
select throws_ok($$select public.award_quest(current_setting('t.q')::uuid, 5, jsonb_set(public.t_detail(5, 5), '{0,q}', '"<b>hi</b>"'))$$, 'P0001', 'invalid_input', 'markup in detail text is refused');
select throws_ok($$select public.award_quest(current_setting('t.q')::uuid, 5, jsonb_set(public.t_detail(5, 5), '{0,z}', '1'))$$, 'P0001', 'invalid_input', 'extra detail keys are refused');
select set_config('t.r', public.award_quest(current_setting('t.q')::uuid, 5, public.t_detail(5, 5))::text, true);
select is(current_setting('t.r')::jsonb, '{"passed":true,"stars":3,"seconds_awarded":600,"capped":false,"balance_seconds":600,"streak_days":1,"earned_today_seconds":600}'::jsonb,
          'a refused detail does not burn the token; the retry returns the full result');
select is(public.award_quest(current_setting('t.q')::uuid, 0)::jsonb, current_setting('t.r')::jsonb, 'replaying the token returns the stored result, streak included');
select set_config('t.r', public.t_quest('spelling', 3)::text, true);
select is(current_setting('t.r')::jsonb ->> 'passed', 'false', 'a set without detail works (2-arg call)');
select set_config('t.r', public.t_quest('reading', 4, public.t_detail(5, 4, 'read.detail'))::text, true);
reset role;
select is((select detail is not null from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001' and subject = 'math'), true, 'detail is stored on the set');
select is((select detail is null from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001' and subject = 'spelling'), true, 'and is null when not sent');
select is((select array_agg(passed order by id) from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001'), array[true, false, true], 'quest_log.passed is stored');
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'practice'), 3, 'each set logs a practice event');
select is((select data - 'quest_log_id' - 'duration_s' from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'practice' order by id limit 1),
          '{"subject":"math","correct":5,"total":5,"passed":true,"seconds_awarded":600,"capped":false}'::jsonb, 'the practice event has the agreed shape (duration_s is checked in 09)');
select is((select (data ->> 'quest_log_id')::bigint from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'practice' order by id limit 1),
          (select id from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001' and subject = 'math'), 'and points at its quest_log row');
select is((select data ->> 'passed' from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'practice' and data ->> 'subject' = 'spelling'), 'false', 'a failed set is logged as not passed');
-- lesson title in the event, cap flag
insert into public.lessons (id, author_id, title, text, questions, status) values
  ('33333333-0000-0000-0000-0000000000a1', 'a0000000-0000-0000-0000-000000000001', 'Frogs',
   't', '[{"prompt":"Q1","choices":["a","b"],"answer":"a"},{"prompt":"Q2","choices":["a","b"],"answer":"a"}]', 'published');
insert into public.assignments (lesson_id, child_id, assigned_by) values
  ('33333333-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001');
update public.children set settings = settings || '{"dailyMaxMinutes":5}' where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.r', public.t_quest('lesson', 2, public.t_detail(2, 2, 'lesson'), '33333333-0000-0000-0000-0000000000a1')::text, true);
select is(current_setting('t.r')::jsonb ->> 'capped', 'true', 'the daily cap (5 minutes, 10 already earned) caps this set');
reset role;
select is((select data ->> 'lesson_title' || ':' || (data ->> 'capped') from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'practice' and data ->> 'subject' = 'lesson'),
          'Frogs:true', 'lesson sets carry the lesson title and the capped flag');
-- retention: old events and old detail are cleaned up when the child next earns
insert into public.activity_events (child_id, at, kind, actor, data) values ('11111111-0000-0000-0000-000000000001', now() - interval '130 days', 'bonus', 'parent', '{"minutes":1}');
insert into public.quest_log (child_id, subject, correct, total, seconds_awarded, passed, detail, created_at)
  values ('11111111-0000-0000-0000-000000000001', 'math', 5, 5, 0, true, public.t_detail(5, 5), now() - interval '130 days');
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select public.t_quest('math', 1);
reset role;
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and at < now() - interval '120 days'), 0, 'events older than 120 days are removed');
select is((select count(*)::int from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001' and created_at < now() - interval '120 days' and detail is not null), 0, 'detail older than 120 days is cleared');
select is((select count(*)::int from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001' and created_at < now() - interval '120 days'), 1, 'but the set itself stays for the totals');

-- ===========================================================================
-- 12. spend_time: play sessions
-- ===========================================================================
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
update public.children set balance_seconds = 3600, videos = '[{"id":"abcdefghijk","title":"Frogs"}]' where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is(public.spend_time(30, '00000000-0000-0000-0000-0000000000b1', 'video', 'abcdefghijk'), 3570, 'spending still works with a kind and ref');
reset role;
select is((select data from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play'),
          '{"type":"video","ref":"abcdefghijk","title":"Frogs","seconds":30}'::jsonb, 'a play event is created with the video title');
select is((select at from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play'), now() - interval '30 seconds', 'it starts 30 seconds before now');
select is((select actor from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play'), 'child', 'by the child');
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is(public.spend_time(30, '00000000-0000-0000-0000-0000000000b2', 'video', 'abcdefghijk'), 3540, 'a second batch of the same video');
reset role;
select is((select count(*)::int || ':' || max((data ->> 'seconds')::int) from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play'), '1:60', 'merges into the same session (gap under 120 s)');
update public.activity_events set ended_at = now() - interval '200 seconds' where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select public.spend_time(20, '00000000-0000-0000-0000-0000000000b3', 'video', 'abcdefghijk');
reset role;
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play'), 2, 'a gap over 120 seconds starts a new session');
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select public.spend_time(15, '00000000-0000-0000-0000-0000000000b4', 'game', 'pairs');
select is(public.spend_time(10, '00000000-0000-0000-0000-0000000000b5', 'video', 'zzzzzzzzzzz'), 3495, 'a video that is not in the list still spends time');
select public.spend_time(10, '00000000-0000-0000-0000-0000000000b6', 'video', 'pairs');
select public.spend_time(10, '00000000-0000-0000-0000-0000000000b7', 'game', 'abcdefghijk');
select public.spend_time(10, '00000000-0000-0000-0000-0000000000b8', null, 'abcdefghijk');
select public.spend_time(10, '00000000-0000-0000-0000-0000000000b9', 'movie', 'abcdefghijk');
select public.spend_time(0, '00000000-0000-0000-0000-0000000000ba', 'video', 'abcdefghijk');
select is(public.spend_time(30, '00000000-0000-0000-0000-0000000000b1', 'video', 'abcdefghijk'), (select balance_seconds from public.children), 'replaying a batch changes nothing');
reset role;
select is((select data from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play' and data ->> 'ref' = 'pairs'),
          '{"type":"game","ref":"pairs","title":"Pairs","seconds":15}'::jsonb, 'a game session is logged with its name');
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play'), 3,
          'unknown refs, mismatched kinds, null kinds and zero seconds create no events');
select is((select sum((data ->> 'seconds')::int)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play' and data ->> 'ref' = 'abcdefghijk'), 80, 'the video sessions add up (60 + 20)');
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is((select count(*)::int from public.activity_events), 0, 'a device cannot read the activity log');
reset role;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001'), 0, 'another parent cannot read this family''s activity');
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select ok((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001') >= 3, 'the owner can read it');
select throws_ok($$insert into public.activity_events (child_id, kind, actor) values ('11111111-0000-0000-0000-000000000001', 'bonus', 'parent')$$, '42501', null, 'a parent cannot write the activity log');
select set_config('t.b', public.add_bonus('11111111-0000-0000-0000-000000000001', 7)::text, true);
select is(current_setting('t.b')::int, (select balance_seconds from public.children where id = '11111111-0000-0000-0000-000000000001'), 'add_bonus returns the new jar');
reset role;
select is((select data || jsonb_build_object('actor', actor, 'by', actor_id = 'a0000000-0000-0000-0000-000000000001') from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'bonus'),
          '{"minutes":7,"actor":"parent","by":true}'::jsonb, 'add_bonus logs a bonus event');

-- ===========================================================================
-- 13. activity_feed (family-local days, scoping, enrichment)
-- ===========================================================================
delete from public.activity_events where child_id in ('11111111-0000-0000-0000-000000000004', '11111111-0000-0000-0000-000000000003');
insert into public.activity_events (child_id, at, kind, actor, data) values
  ('11111111-0000-0000-0000-000000000004', '2026-12-03 07:30:00+00', 'bonus', 'parent', '{"minutes":1}'),
  ('11111111-0000-0000-0000-000000000004', '2026-12-03 08:30:00+00', 'bonus', 'parent', '{"minutes":2}'),
  ('11111111-0000-0000-0000-000000000004', '2026-12-03 09:30:00+00', 'bonus', 'parent', '{"minutes":3}'),
  ('11111111-0000-0000-0000-000000000003', '2026-12-03 09:30:00+00', 'bonus', 'parent', '{"minutes":9}');
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is((select array_agg((e -> 'data' ->> 'minutes')::int) from jsonb_array_elements(public.activity_feed('11111111-0000-0000-0000-000000000004', '2026-12-02')::jsonb) e), array[1], 'LA 23:30 on Dec 2 belongs to Dec 2 (UTC would say Dec 3)');
select is((select array_agg((e -> 'data' ->> 'minutes')::int) from jsonb_array_elements(public.activity_feed('11111111-0000-0000-0000-000000000004', '2026-12-03')::jsonb) e), array[3, 2], 'Dec 3 has the next two, newest first');
select is((select count(*)::int from jsonb_array_elements(public.activity_feed(null, '2026-12-03')::jsonb) e where e ->> 'nickname' = 'Nia'), 2, 'the all-children feed includes nicknames');
select is((select count(*)::int from jsonb_array_elements(public.activity_feed(null, '2026-12-03')::jsonb) e where e ->> 'nickname' = 'Zed'), 0, 'and never another family''s children');
select throws_ok($$select public.activity_feed('11111111-0000-0000-0000-000000000003', '2026-12-03')$$, 'P0001', 'not_owner', 'asking for another family''s child is refused');
select is((select jsonb_typeof(public.activity_feed()::jsonb)), 'array', 'the default feed (today, everyone) is an array');
reset role;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is((select count(*)::int from jsonb_array_elements(public.activity_feed(null, '2026-12-03')::jsonb) e), 1, 'B''s feed uses B''s time zone and holds only B''s events');
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.activity_feed()$$, 'P0001', 'not_owner', 'a device cannot read the feed');
reset role;
-- request enrichment and practice detail in the feed
delete from public.time_requests;
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
update public.children set balance_seconds = 0 where id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.req', public.request_time(5, 'weekend')::text, true);
select public.t_quest('math', 4, public.t_detail(5, 4));
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select public.decide_request((current_setting('t.req')::jsonb ->> 'id')::uuid, true, 5);
select is((select e -> 'data' ->> 'status' from jsonb_array_elements(public.activity_feed('11111111-0000-0000-0000-000000000001')::jsonb) e where e ->> 'kind' = 'request'), 'approved', 'request events carry the current outcome');
select is((select jsonb_array_length(e -> 'data' -> 'detail') from jsonb_array_elements(public.activity_feed('11111111-0000-0000-0000-000000000001')::jsonb) e where e ->> 'kind' = 'practice'), 5, 'practice events carry the per-question detail');
select ok((select e ->> 'at' ~ '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$' from jsonb_array_elements(public.activity_feed('11111111-0000-0000-0000-000000000001')::jsonb) e limit 1), 'timestamps are ISO-8601 UTC with milliseconds');

-- ===========================================================================
-- 14. today_overview / child_today
-- ===========================================================================
reset role;
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000005';
update public.children set earned_date = (now() at time zone 'America/Los_Angeles')::date, earned_seconds = 600, balance_seconds = 900
  where id = '11111111-0000-0000-0000-000000000005';
insert into public.quest_log (child_id, subject, correct, total, seconds_awarded, passed) values
  ('11111111-0000-0000-0000-000000000005', 'math', 5, 5, 600, true),
  ('11111111-0000-0000-0000-000000000005', 'reading', 2, 5, 0, false);
insert into public.quest_log (child_id, subject, correct, total, seconds_awarded, passed, created_at) values
  ('11111111-0000-0000-0000-000000000005', 'math', 3, 5, 0, false, now() - interval '2 days');
insert into public.activity_events (child_id, at, kind, actor, data) values
  ('11111111-0000-0000-0000-000000000005', now(), 'bonus', 'parent', '{"minutes":5}'),
  ('11111111-0000-0000-0000-000000000005', now(), 'decision', 'parent', '{"approved":true,"minutes_granted":10,"minutes_requested":10}'),
  ('11111111-0000-0000-0000-000000000005', now() - interval '2 days', 'bonus', 'parent', '{"minutes":99}');
insert into public.activity_events (child_id, at, ended_at, kind, actor, data) values
  ('11111111-0000-0000-0000-000000000005', now(), now() - interval '5 minutes', 'play', 'child', '{"type":"video","ref":"abcdefghijk","title":"Frogs","seconds":300}');
select is(public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) ->> 'status', 'no_device', 'status: no device linked');
select is((public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) ->> 'sets_today')::int || ':' || (public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) ->> 'passed_today') || ':' ||
          (public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) ->> 'correct_today') || ':' || (public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) ->> 'total_today'), '2:1:7:10', 'today''s sets, passes and accuracy counts exclude other days');
select is((public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) ->> 'played_today_seconds')::int, 300, 'played time counts play sessions today');
select is((public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) ->> 'bonus_today_seconds')::int, 900, 'given time counts bonuses and approved requests today (5 + 10 minutes)');
select is((public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) ->> 'earned_today_seconds')::int, 600, 'earned_today comes from the family-local ledger');
select is((public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) ->> 'streak_days')::int, 1, 'a pass today is a one-day streak');
insert into public.devices (user_id, child_id, label, last_seen) values ('c7000000-0000-0000-0000-000000000007', '11111111-0000-0000-0000-000000000005', 'Pip pad', now() - interval '1 hour');
select is(public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) ->> 'status', 'offline', 'status: device last seen over 10 minutes ago');
update public.devices set last_seen = now() where user_id = 'c7000000-0000-0000-0000-000000000007';
select is(public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) ->> 'status', 'online', 'status: device seen recently');
insert into public.quest_tokens (child_id, subject, expected_total) values ('11111111-0000-0000-0000-000000000005', 'math', 5);
select is(public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) -> 'status_detail' ->> 'subject', 'math', 'status: practising, with the subject');
update public.activity_events set ended_at = now() where child_id = '11111111-0000-0000-0000-000000000005' and kind = 'play';
select is(public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) ->> 'status' || ':' || (public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) -> 'status_detail' ->> 'title'), 'playing:Frogs', 'status: playing, with the title');
insert into public.time_requests (child_id, minutes, reason) values ('11111111-0000-0000-0000-000000000005', 10, 'finish_video');
select is(public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) -> 'pending_request' ->> 'minutes', '10', 'the pending request rides along');
select is(jsonb_array_length(public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) -> 'recent'), 3, 'recent holds the last three events');
select is(public.child_today('11111111-0000-0000-0000-000000000005', (select c.owner_id from public.children c where c.id = '11111111-0000-0000-0000-000000000005')) -> 'recent' -> 0 ->> 'kind', 'play', 'newest first');
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is((select array_agg(e -> 'child' ->> 'nickname') from (select e from jsonb_array_elements(public.today_overview()::jsonb) e limit 3) s), array['Maya', 'Theo', 'Pip'], 'children come oldest first');
select is((select (e -> 'child' ->> 'balance_seconds')::int from jsonb_array_elements(public.today_overview()::jsonb) e where e -> 'child' ->> 'nickname' = 'Pip'), 900, 'the child block carries the jar');
select is((select e -> 'play_state' ->> 'block' from jsonb_array_elements(public.today_overview()::jsonb) e where e -> 'child' ->> 'nickname' = 'Pip'), 'ok', 'and the play state');
select is((select (e -> 'child' -> 'schedule' ->> 'v') from jsonb_array_elements(public.today_overview()::jsonb) e where e -> 'child' ->> 'nickname' = 'Pip'), '1', 'and the schedule');
reset role;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is((select array_agg(e -> 'child' ->> 'nickname') from jsonb_array_elements(public.today_overview()::jsonb) e), array['Zed'], 'another parent sees only their own children');
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.today_overview()$$, 'P0001', 'not_owner', 'a device cannot read the parent overview');

-- ===========================================================================
-- 15. weekly_summary fixture week (LA): Mon 2026-11-23 .. Sun 2026-11-29
-- ===========================================================================
reset role;
insert into public.quest_log (child_id, subject, correct, total, seconds_awarded, passed, detail, created_at) values
  ('11111111-0000-0000-0000-000000000002', 'math', 5, 5, 600, true, public.t_detail(3, 3, 'math.add10') || public.t_detail(2, 2, 'math.sub100r'), timestamp '2026-11-23 10:00' at time zone 'America/Los_Angeles'),
  ('11111111-0000-0000-0000-000000000002', 'spelling', 4, 5, 600, true, public.t_detail(5, 4, 'words.spell'), timestamp '2026-11-23 23:30' at time zone 'America/Los_Angeles'),
  ('11111111-0000-0000-0000-000000000002', 'math', 2, 5, 0, false, public.t_detail(3, 0, 'math.sub100r') || public.t_detail(2, 2, 'math.add10'), timestamp '2026-11-24 00:30' at time zone 'America/Los_Angeles'),
  ('11111111-0000-0000-0000-000000000002', 'reading', 5, 5, 600, true, public.t_detail(2, 2, 'read.detail') || public.t_detail(3, 3, 'read.infer'), timestamp '2026-11-29 22:00' at time zone 'America/Los_Angeles'),
  ('11111111-0000-0000-0000-000000000002', 'math', 5, 5, 600, true, public.t_detail(5, 5, 'math.add10'), timestamp '2026-11-30 09:00' at time zone 'America/Los_Angeles'),
  ('11111111-0000-0000-0000-000000000002', 'math', 3, 5, 0, false, null, timestamp '2026-11-17 12:00' at time zone 'America/Los_Angeles');
insert into public.activity_events (child_id, at, ended_at, kind, actor, data) values
  ('11111111-0000-0000-0000-000000000002', timestamp '2026-11-23 16:00' at time zone 'America/Los_Angeles', timestamp '2026-11-23 16:10' at time zone 'America/Los_Angeles', 'play', 'child', '{"type":"video","ref":"vid00000001","title":"Cells","seconds":500}'),
  ('11111111-0000-0000-0000-000000000002', timestamp '2026-11-26 16:00' at time zone 'America/Los_Angeles', timestamp '2026-11-26 16:07' at time zone 'America/Los_Angeles', 'play', 'child', '{"type":"video","ref":"vid00000001","title":"Cells","seconds":400}'),
  ('11111111-0000-0000-0000-000000000002', timestamp '2026-11-25 16:00' at time zone 'America/Los_Angeles', timestamp '2026-11-25 16:10' at time zone 'America/Los_Angeles', 'play', 'child', '{"type":"video","ref":"vid00000002","title":"Volcanoes","seconds":600}'),
  ('11111111-0000-0000-0000-000000000002', timestamp '2026-11-27 16:00' at time zone 'America/Los_Angeles', timestamp '2026-11-27 16:05' at time zone 'America/Los_Angeles', 'play', 'child', '{"type":"video","ref":"vid00000003","title":"Frogs","seconds":300}'),
  ('11111111-0000-0000-0000-000000000002', timestamp '2026-11-28 16:00' at time zone 'America/Los_Angeles', timestamp '2026-11-28 16:03' at time zone 'America/Los_Angeles', 'play', 'child', '{"type":"video","ref":"vid00000004","title":"Stars","seconds":200}'),
  ('11111111-0000-0000-0000-000000000002', timestamp '2026-11-24 16:00' at time zone 'America/Los_Angeles', timestamp '2026-11-24 16:07' at time zone 'America/Los_Angeles', 'play', 'child', '{"type":"game","ref":"pairs","title":"Pairs","seconds":400}'),
  ('11111111-0000-0000-0000-000000000002', timestamp '2026-11-30 16:00' at time zone 'America/Los_Angeles', timestamp '2026-11-30 16:17' at time zone 'America/Los_Angeles', 'play', 'child', '{"type":"video","ref":"vid00000001","title":"Cells","seconds":1000}'),
  ('11111111-0000-0000-0000-000000000002', timestamp '2026-11-25 12:00' at time zone 'America/Los_Angeles', null, 'bonus', 'parent', '{"minutes":10}'),
  ('11111111-0000-0000-0000-000000000002', timestamp '2026-11-26 12:00' at time zone 'America/Los_Angeles', null, 'decision', 'parent', '{"approved":true,"minutes_granted":5,"minutes_requested":10}'),
  ('11111111-0000-0000-0000-000000000002', timestamp '2026-11-27 12:00' at time zone 'America/Los_Angeles', null, 'decision', 'parent', '{"approved":false,"minutes_granted":0,"minutes_requested":5}');
insert into public.time_requests (child_id, minutes, reason, status, granted_minutes, created_at, expires_at) values
  ('11111111-0000-0000-0000-000000000002', 10, 'weekend', 'approved', 5, timestamp '2026-11-26 11:55' at time zone 'America/Los_Angeles', timestamp '2026-11-26 12:05' at time zone 'America/Los_Angeles'),
  ('11111111-0000-0000-0000-000000000002', 5, 'weekend', 'denied', null, timestamp '2026-11-27 11:55' at time zone 'America/Los_Angeles', timestamp '2026-11-27 12:05' at time zone 'America/Los_Angeles'),
  ('11111111-0000-0000-0000-000000000002', 5, 'weekend', 'expired', null, timestamp '2026-11-28 11:55' at time zone 'America/Los_Angeles', timestamp '2026-11-28 12:05' at time zone 'America/Los_Angeles'),
  ('11111111-0000-0000-0000-000000000002', 5, 'weekend', 'denied', null, timestamp '2026-11-30 11:55' at time zone 'America/Los_Angeles', timestamp '2026-11-30 12:05' at time zone 'America/Los_Angeles');
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select set_config('t.w', public.weekly_summary('11111111-0000-0000-0000-000000000002', '2026-11-23')::text, true);
select is(current_setting('t.w')::jsonb ->> 'week_start', '2026-11-23', 'weekly_summary echoes the week start');
select is(current_setting('t.w')::jsonb -> 'totals', '{"sets":4,"passed":3,"correct":16,"total":20,"earned_s":1800,"played_s":2400,"given_s":900}'::jsonb,
          'totals use the family-local week (Mon 23:30 PT and Sun 22:00 PT are in the week; next Monday is not)');
select is(current_setting('t.w')::jsonb -> 'prev_totals', '{"sets":1,"passed":0,"correct":3,"total":5,"earned_s":0,"played_s":0,"given_s":0}'::jsonb, 'the previous week is summarised the same way');
select is(current_setting('t.w')::jsonb ->> 'has_prev_data', 'true', 'has_prev_data is true when last week had a set');
select is(current_setting('t.w')::jsonb -> 'days',
  '[{"date":"2026-11-23","sets":2,"passed":2,"earned_s":1200,"played_s":500},
    {"date":"2026-11-24","sets":1,"passed":0,"earned_s":0,"played_s":400},
    {"date":"2026-11-25","sets":0,"passed":0,"earned_s":0,"played_s":600},
    {"date":"2026-11-26","sets":0,"passed":0,"earned_s":0,"played_s":400},
    {"date":"2026-11-27","sets":0,"passed":0,"earned_s":0,"played_s":300},
    {"date":"2026-11-28","sets":0,"passed":0,"earned_s":0,"played_s":200},
    {"date":"2026-11-29","sets":1,"passed":1,"earned_s":600,"played_s":0}]'::jsonb, 'seven days Monday to Sunday, bucketed by family-local day');
select is(current_setting('t.w')::jsonb -> 'subjects',
  '[{"subject":"math","sets":2,"correct":7,"total":10},{"subject":"reading","sets":1,"correct":5,"total":5},{"subject":"spelling","sets":1,"correct":4,"total":5}]'::jsonb, 'per-subject sets and accuracy');
select is(current_setting('t.w')::jsonb -> 'skills',
  '[{"skill":"math.sub100r","correct":2,"total":5},{"skill":"words.spell","correct":4,"total":5},{"skill":"math.add10","correct":5,"total":5}]'::jsonb,
  'skills with at least 4 answers, weakest first (read.* have fewer than 4 and are left out)');
select is(current_setting('t.w')::jsonb -> 'videos',
  '[{"id":"vid00000001","title":"Cells","seconds":900},{"id":"vid00000002","title":"Volcanoes","seconds":600},{"id":"vid00000003","title":"Frogs","seconds":300}]'::jsonb,
  'the top three videos by time, sessions of one video summed, games excluded');
select is(current_setting('t.w')::jsonb -> 'requests', '{"asked":3,"approved":1,"denied":1}'::jsonb, 'requests asked, approved and denied in the week');
select is((current_setting('t.w')::jsonb ->> 'streak_days')::int, 1, 'streak at the end of the week (Sunday pass; Friday was missed)');
select is(public.weekly_summary('11111111-0000-0000-0000-000000000002', '2026-11-09')::jsonb ->> 'has_prev_data', 'false', 'has_prev_data is false when last week was empty');
select is(public.weekly_summary('11111111-0000-0000-0000-000000000002', '2026-11-09')::jsonb -> 'totals' ->> 'sets', '0', 'an empty week is all zeros');
select is(jsonb_array_length(public.weekly_summary('11111111-0000-0000-0000-000000000002', '2026-11-09')::jsonb -> 'days'), 7, 'and still has seven day rows');
select throws_ok($$select public.weekly_summary('11111111-0000-0000-0000-000000000002', '2026-11-24')$$, 'P0001', 'invalid_input', 'the week must start on a Monday');
select throws_ok($$select public.weekly_summary('11111111-0000-0000-0000-000000000002', null)$$, 'P0001', 'invalid_input', 'the week start is required');
reset role;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select throws_ok($$select public.weekly_summary('11111111-0000-0000-0000-000000000002', '2026-11-23')$$, 'P0001', 'not_owner', 'another parent cannot read the summary');
select throws_ok($$select public.child_insights('11111111-0000-0000-0000-000000000002')$$, 'P0001', 'not_owner', 'nor the insights');
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.weekly_summary('11111111-0000-0000-0000-000000000001', '2026-11-23')$$, 'P0001', 'not_owner', 'a device cannot read the summary');

-- ===========================================================================
-- 16. child_insights (relative to today, LA week)
-- ===========================================================================
reset role;
select set_config('t.ws', (date_trunc('week', now() at time zone 'America/Los_Angeles'))::date::text, true);
insert into public.quest_log (child_id, subject, correct, total, seconds_awarded, passed, detail, created_at) values
  ('11111111-0000-0000-0000-000000000004', 'math', 5, 5, 600, true, public.t_detail(5, 5, 'math.add10'), now()),
  ('11111111-0000-0000-0000-000000000004', 'math', 3, 5, 0, false, public.t_detail(5, 3, 'math.sub100r'), ((current_setting('t.ws')::date - 7)::timestamp + interval '12 hours') at time zone 'America/Los_Angeles'),
  ('11111111-0000-0000-0000-000000000004', 'math', 4, 5, 600, true, public.t_detail(5, 4, 'math.sub100r'), ((current_setting('t.ws')::date - 21)::timestamp + interval '12 hours') at time zone 'America/Los_Angeles'),
  ('11111111-0000-0000-0000-000000000004', 'reading', 2, 5, 0, false, null, now()),
  ('11111111-0000-0000-0000-000000000004', 'math', 5, 5, 600, true, public.t_detail(5, 5, 'old.skill'), now() - interval '40 days');
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select set_config('t.i', public.child_insights('11111111-0000-0000-0000-000000000004')::text, true);
select is((select array_agg(s ->> 'subject') from jsonb_array_elements(current_setting('t.i')::jsonb -> 'subjects') s), array['math', 'spelling', 'reading', 'patterns'], 'insights always list the four subjects in a fixed order');
select is((select array_agg(jsonb_array_length(s -> 'weeks')) from jsonb_array_elements(current_setting('t.i')::jsonb -> 'subjects') s), array[4, 4, 4, 4], 'each with four weeks, oldest first');
select is(current_setting('t.i')::jsonb -> 'subjects' -> 0 -> 'weeks' -> 3, jsonb_build_object('week_start', current_setting('t.ws'), 'correct', 5, 'total', 5), 'the current week is last');
select is(current_setting('t.i')::jsonb -> 'subjects' -> 0 -> 'weeks' -> 2 ->> 'correct', '3', 'last week''s math');
select is(current_setting('t.i')::jsonb -> 'subjects' -> 0 -> 'weeks' -> 0 ->> 'correct', '4', 'math from three weeks ago');
select is(current_setting('t.i')::jsonb -> 'subjects' -> 0 -> 'weeks' -> 1 ->> 'total', '0', 'weeks without sets are zeros');
select is(current_setting('t.i')::jsonb -> 'subjects' -> 2 -> 'weeks' -> 3 ->> 'correct', '2', 'reading this week');
select is(current_setting('t.i')::jsonb -> 'skills', '[{"skill":"math.sub100r","correct":7,"total":10},{"skill":"math.add10","correct":5,"total":5}]'::jsonb, 'skills over the last 28 days, weakest first; older data is ignored');

-- ===========================================================================
-- 17. Streaks (school days Mon-Fri, family in LA)
-- ===========================================================================
reset role;
insert into public.quest_log (child_id, subject, correct, total, seconds_awarded, passed, created_at)
  select '11111111-0000-0000-0000-000000000006', 'math', 5, 5, 600, true, ((d::text || ' 12:00')::timestamp) at time zone 'America/Los_Angeles'
  from unnest(array['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07']::date[]) d;
select is(public.streak_days_at('11111111-0000-0000-0000-000000000006', '2026-12-02'), 3, 'three school days in a row');
select is(public.streak_days_at('11111111-0000-0000-0000-000000000006', '2026-12-03'), 4, 'Thursday''s pass makes four');
select is(public.streak_days_at('11111111-0000-0000-0000-000000000006', '2026-12-05'), 5, 'a Saturday without a pass never breaks the streak');
select is(public.streak_days_at('11111111-0000-0000-0000-000000000006', '2026-12-07'), 6, 'the weekend is skipped: Monday continues Friday''s streak');
select is(public.streak_days_at('11111111-0000-0000-0000-000000000006', '2026-12-08'), 6, 'today without a pass yet does not break it');
select is(public.streak_days_at('11111111-0000-0000-0000-000000000006', '2026-12-09'), 0, 'a missed school day (Tuesday) does');
insert into public.quest_log (child_id, subject, correct, total, seconds_awarded, passed, created_at)
  values ('11111111-0000-0000-0000-000000000006', 'math', 5, 5, 600, true, timestamp '2026-12-05 12:00' at time zone 'America/Los_Angeles');
select is(public.streak_days_at('11111111-0000-0000-0000-000000000006', '2026-12-07'), 7, 'a weekend pass adds one');
insert into public.quest_log (child_id, subject, correct, total, seconds_awarded, passed, created_at)
  values ('11111111-0000-0000-0000-000000000006', 'math', 1, 5, 0, false, timestamp '2026-12-08 12:00' at time zone 'America/Los_Angeles');
select is(public.streak_days_at('11111111-0000-0000-0000-000000000006', '2026-12-09'), 0, 'a failed set is not a pass');
insert into public.quest_log (child_id, subject, correct, total, seconds_awarded, passed, created_at)
  values ('11111111-0000-0000-0000-000000000007', 'math', 5, 5, 600, true, timestamp '2026-12-02 23:30' at time zone 'America/Los_Angeles');
select is(public.streak_days_at('11111111-0000-0000-0000-000000000007', '2026-12-02'), 1, 'a pass at 23:30 local counts for that local day (not the UTC day)');
update public.children set schedule = jsonb_set(public.t_base_sched(), '{schoolDays}', '[]') where id = '11111111-0000-0000-0000-000000000008';
insert into public.quest_log (child_id, subject, correct, total, seconds_awarded, passed, created_at)
  select '11111111-0000-0000-0000-000000000008', 'math', 5, 5, 600, true, ((d::text || ' 12:00')::timestamp) at time zone 'America/Los_Angeles'
  from unnest(array['2026-12-01', '2026-12-03']::date[]) d;
select is(public.streak_days_at('11111111-0000-0000-0000-000000000008', '2026-12-03'), 1, 'with no school days set, every day counts as a school day');

-- ===========================================================================
-- 18. kid_state shape
-- ===========================================================================
update public.profiles set display_name = 'Alex' where id = 'a0000000-0000-0000-0000-000000000001';
update public.children set locked = false, locked_until = null, balance_seconds = 100, schedule = public.t_base_sched() where id = '11111111-0000-0000-0000-000000000001';
delete from public.time_requests where child_id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is((public.kid_state() -> 'family')::jsonb, '{"timezone":"America/Los_Angeles","parent_name":"Alex"}'::jsonb, 'kid_state names the family time zone and the parent');
select is((public.kid_state() -> 'child' -> 'schedule' ->> 'wake'), '07:00', 'the child block carries the schedule');
select is((public.kid_state() -> 'child' -> 'word_list')::jsonb, '["cat","dog"]'::jsonb, 'and the word list');
select ok((public.kid_state() -> 'child') :: jsonb ? 'locked_until', 'and locked_until');
select is((public.kid_state() -> 'play_state' ->> 'block'), 'ok', 'kid_state embeds play_state');
select ok(public.kid_state() ->> 'server_now' ~ 'Z$', 'and the server time');
select is((public.kid_state() ->> 'pending_request'), null, 'no pending request when there is none');
select is((public.kid_state() ->> 'requests_today')::int, 0, 'and none counted today');
reset role;
update public.profiles set display_name = '' where id = 'a0000000-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is((public.kid_state() -> 'family' ->> 'parent_name'), 'your grown-up', 'the parent name falls back to "your grown-up"');

-- ===========================================================================
-- 19. Cross-role refusals
-- ===========================================================================
reset role;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select throws_ok($$select public.add_bonus('11111111-0000-0000-0000-000000000001', 5)$$, 'P0001', 'not_owner', 'another parent cannot add time to this child');
select throws_ok($$select public.set_pause('11111111-0000-0000-0000-000000000001', 'hour')$$, 'P0001', 'not_owner', 'another parent cannot pause this child');
select throws_ok($$select public.kid_state()$$, 'P0001', 'not_paired', 'a grown-up is not a kid device (kid_state)');
select throws_ok($$select public.start_quest('math')$$, 'P0001', 'not_paired', 'a grown-up cannot start a practice set');
select throws_ok($$select public.spend_time(5, gen_random_uuid())$$, 'P0001', 'not_paired', 'a grown-up cannot spend the jar');
reset role;
select set_config('request.jwt.claims', '{"sub":"c4000000-0000-0000-0000-000000000004","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.add_bonus('11111111-0000-0000-0000-000000000003', 5)$$, 'P0001', 'not_owner', 'a device cannot add time');
select throws_ok($$select public.award_quest(gen_random_uuid(), 1)$$, 'P0001', 'invalid_quest', 'a device cannot award itself with a made-up token');
reset role;

select * from finish();
rollback;
