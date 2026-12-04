begin;
create extension if not exists pgtap with schema extensions;
select plan(266);

-- Family layer 2: auto-answer, take-back, late play, words, request notes, second grown-up, device names,
-- practice duration, daily play cap, carry-over, holidays, export, feature list, privileges.
--
-- Cast: A owner of Maya, Theo, Nia, Pip, Sam, Late. B owner of Zed. M1 full member of A, M2 requests-only member of A.
-- X unrelated grown-up. D1 device of Maya, D2 device of Zed, D3 device of Sam. U unpaired anonymous user.
-- G1..G6 spare grown-ups for the caps. Logic tests run as the superuser with JWT claims set (the RPCs are SECURITY
-- DEFINER and read auth.uid() from the claims); permission and row-level-security tests switch to the real roles.
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-f2-a@example.test', false),
  ('b0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-f2-b@example.test', false),
  ('d1000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-f2-m1@example.test', false),
  ('d2000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-f2-m2@example.test', false),
  ('e1000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-f2-x@example.test', false),
  ('c0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c4000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c5000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c6000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true);
insert into auth.users (id, instance_id, aud, role, email, is_anonymous)
  select ('f' || g || '000000-0000-0000-0000-0000000000f' || g)::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
         'pgtap-f2-g' || g || '@example.test', false
  from generate_series(1, 6) g;
update public.profiles set display_name = 'Alex' where id = 'a0000000-0000-0000-0000-000000000001';
update public.profiles set display_name = 'Grandma' where id = 'd1000000-0000-0000-0000-0000000000d1';

insert into public.children (id, owner_id, nickname, created_at) values
  ('11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Maya', '2020-01-01'),
  ('11111111-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Theo', '2020-01-02'),
  ('11111111-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000002', 'Zed', '2020-01-01'),
  ('11111111-0000-0000-0000-000000000004', 'a0000000-0000-0000-0000-000000000001', 'Nia', '2020-01-04'),
  ('11111111-0000-0000-0000-000000000005', 'a0000000-0000-0000-0000-000000000001', 'Pip', '2020-01-03'),
  ('11111111-0000-0000-0000-000000000006', 'a0000000-0000-0000-0000-000000000001', 'Sam', '2020-01-05'),
  ('11111111-0000-0000-0000-000000000007', 'a0000000-0000-0000-0000-000000000001', 'Late', '2020-01-06');
insert into public.devices (user_id, child_id, label) values
  ('c0000000-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000001', 'Maya iPad'),
  ('c4000000-0000-0000-0000-000000000004', '11111111-0000-0000-0000-000000000003', 'Zed tablet'),
  ('c6000000-0000-0000-0000-000000000006', '11111111-0000-0000-0000-000000000006', 'Sam phone');
-- Whole-hour family time zone in which it is currently 12:xx, so "today" and "15 minutes ago" never straddle midnight.
create function public.t_tz_for_hour(p_hour int) returns text
language plpgsql stable
as $$
declare h int := ((p_hour - extract(hour from now() at time zone 'utc')::int + 36) % 24) - 12;
begin
  return case when h = 0 then 'UTC' when h > 0 then 'Etc/GMT-' || h else 'Etc/GMT+' || (-h) end;
end $$;
create function public.t_set_tz(p_hour int) returns void
language sql security definer set search_path = public
as $$ update public.profiles set timezone = public.t_tz_for_hour(p_hour) where id = 'a0000000-0000-0000-0000-000000000001' $$;
select public.t_set_tz(12);

-- Test helpers (rolled back with the transaction).
create function public.t_as(p_uid text, p_anon boolean default false) returns void
language sql
as $$ select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'is_anonymous', p_anon)::text, true) $$;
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
create function public.t_rows(p_sql text) returns int
language plpgsql
as $$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;
create function public.t_pending(p_child uuid, p_minutes int default 10, p_status text default 'pending', p_age interval default interval '20 minutes') returns uuid
language sql security definer set search_path = public
as $$
  insert into public.time_requests (child_id, minutes, reason, status, created_at, expires_at)
  values (p_child, p_minutes, 'finish_game', p_status, clock_timestamp() - p_age, clock_timestamp() - p_age + interval '10 minutes') returning id
$$;
create function public.t_auto(p_child uuid, p_mode text, p_up int, p_if boolean) returns void
language sql security definer set search_path = public
as $$
  update public.children set settings = settings || jsonb_build_object('autoAnswer',
    jsonb_build_object('mode', p_mode, 'upTo', p_up, 'ifPassedToday', p_if)) where id = p_child
$$;
create function public.t_auto_off(p_child uuid) returns void
language sql security definer set search_path = public
as $$ update public.children set settings = settings - 'autoAnswer' where id = p_child $$;
create function public.t_jar(p_child uuid, p_seconds int) returns void
language sql security definer set search_path = public
as $$ update public.children set balance_seconds = p_seconds where id = p_child $$;
create function public.t_pass(p_child uuid, p_ago interval) returns void
language sql security definer set search_path = public
as $$
  insert into public.quest_log (child_id, subject, correct, total, seconds_awarded, passed, created_at)
  values (p_child, 'math', 5, 5, 600, true, now() - p_ago)
$$;
create function public.t_status(p_id uuid) returns text
language sql security definer set search_path = public
as $$ select status from public.time_requests where id = p_id $$;
create function public.t_start(p_subject text, p_lesson uuid default null) returns uuid
language plpgsql security definer set search_path = public
as $$
declare q uuid;
begin
  q := (public.start_quest(p_subject, p_lesson) ->> 'quest_id')::uuid;
  update public.quest_tokens set started_at = now() - interval '5 minutes' where id = q;
  return q;
end $$;
create function public.t_base_sched() returns jsonb
language sql immutable
as $$ select '{"v":1,"enabled":false,"schoolDays":[1,2,3,4,5],"school":{"playFrom":"15:00","playUntil":"19:30","bedtime":"20:00"},"free":{"playFrom":"08:00","playUntil":"19:30","bedtime":"20:30"},"wake":"07:00"}'::jsonb $$;

-- ===========================================================================
-- 1. Feature list
-- ===========================================================================
select public.t_as('a0000000-0000-0000-0000-000000000001');
select ok(public.server_features()::jsonb -> 'features' @> '["auto_answer","jar_adjust","late_play","word_case","word_multiword","request_note","family_members","rename_device","practice_duration","play_cap","carry_over","holidays","export_family","setup_event"]'::jsonb,
          'server_features lists every capability of this server');
select is((public.today_overview()::jsonb -> 0 -> 'features'), public.feature_list(), 'every today_overview row carries the same features');
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select is((public.kid_state()::jsonb -> 'features'), public.feature_list(), 'kid_state carries the features too');
set local role authenticated;
select lives_ok($$select public.server_features()$$, 'a device may read the feature list');
set local role anon;
select throws_ok($$select public.server_features()$$, '42501', null, 'the signed-out role cannot read the feature list');
reset role;

-- ===========================================================================
-- 2. Validators
-- ===========================================================================
select ok(public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"autoAnswer":{"mode":"give","upTo":10,"ifPassedToday":true}}'), 'autoAnswer give is valid');
select ok(public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"autoAnswer":{"mode":"deny","upTo":5,"ifPassedToday":false}}'), 'autoAnswer deny is valid');
select ok(not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"autoAnswer":{"mode":"maybe","upTo":10,"ifPassedToday":true}}'), 'an unknown mode is rejected');
select ok(not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"autoAnswer":{"mode":"give","upTo":7,"ifPassedToday":true}}'), 'upTo must be 5, 10 or 15');
select ok(not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"autoAnswer":{"mode":"give","upTo":10.0,"ifPassedToday":true}}'), 'upTo 10.0 is rejected (strict numbers)');
select ok(not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"autoAnswer":{"mode":"give","upTo":10,"ifPassedToday":"yes"}}'), 'ifPassedToday must be a boolean');
select ok(not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"autoAnswer":{"mode":"give","upTo":10,"ifPassedToday":true,"x":1}}'), 'extra keys inside autoAnswer are rejected');
select ok(not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"autoAnswer":{"mode":"give","upTo":10}}'), 'a missing key inside autoAnswer is rejected');
select ok(not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"autoAnswer":null}') and not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"autoAnswer":"give"}'), 'autoAnswer must be an object');
select ok(public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"dailyPlayMaxMinutes":15,"carryOverMaxMinutes":0}')
      and public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"dailyPlayMaxMinutes":300,"carryOverMaxMinutes":120}'), 'play cap 15..300 and carry-over 0..120 are valid');
select ok(not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"dailyPlayMaxMinutes":14}')
      and not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"dailyPlayMaxMinutes":301}')
      and not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"carryOverMaxMinutes":121}')
      and not public.valid_settings('{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1,"carryOverMaxMinutes":-1}'), 'out-of-range play cap / carry-over are rejected');

select ok(public.valid_word_list('["Wednesday","ice cream","Don''t","well-known","o''clock"]'), 'capitals, two-word items, apostrophes and hyphens are valid');
select ok(not public.valid_word_list('["ice cream cone"]'), 'three words are rejected');
select ok(not public.valid_word_list('["ice  cream"]') and not public.valid_word_list('[" ice"]') and not public.valid_word_list('["ice "]') and not public.valid_word_list('["ice -cream"]'), 'stray spaces are rejected');
select ok(not public.valid_word_list('["a"]') and not public.valid_word_list('["-ab"]') and not public.valid_word_list('["ab-"]') and not public.valid_word_list('["ab1"]') and not public.valid_word_list('["café"]'), 'one letter, edge punctuation, digits and accents are rejected');
select ok(not public.valid_word_list('["Cat","cat"]') and not public.valid_word_list('["Ice cream","ice CREAM"]'), 'duplicates are detected ignoring case');
select ok(public.valid_word_list(jsonb_build_array(repeat('a', 30))) and not public.valid_word_list(jsonb_build_array(repeat('a', 31))) and public.valid_word_list('["ab"]'), 'words are 2..30 characters');
select ok(public.valid_word_list('["cat","dog","don''t","well-known"]'), 'every list the old rule accepted is still accepted');

select ok(public.valid_schedule(public.t_base_sched() || '{"overrides":[{"from":"2026-12-20","to":"2027-01-03","type":"free"}]}'), 'a holiday range is valid');
select ok(public.valid_schedule(public.t_base_sched() || '{"overrides":[]}'), 'an empty overrides list is valid');
select ok(public.valid_schedule(public.t_base_sched() || (select jsonb_build_object('overrides', jsonb_agg(jsonb_build_object('from', '2026-12-' || lpad(g::text, 2, '0'), 'to', '2026-12-' || lpad(g::text, 2, '0'), 'type', 'free'))) from generate_series(1, 10) g)), 'ten ranges fit the size cap');
select ok(not public.valid_schedule(public.t_base_sched() || (select jsonb_build_object('overrides', jsonb_agg(jsonb_build_object('from', '2026-12-' || lpad(g::text, 2, '0'), 'to', '2026-12-' || lpad(g::text, 2, '0'), 'type', 'free'))) from generate_series(1, 11) g)), 'eleven ranges are rejected');
select ok(not public.valid_schedule(public.t_base_sched() || '{"overrides":[{"from":"2027-01-03","to":"2026-12-20","type":"free"}]}'), 'from after to is rejected');
select ok(not public.valid_schedule(public.t_base_sched() || '{"overrides":[{"from":"2026-02-30","to":"2026-03-01","type":"free"}]}'), 'an impossible date is rejected');
select ok(not public.valid_schedule(public.t_base_sched() || '{"overrides":[{"from":"2026-12-20","to":"2026-12-21","type":"school"}]}'), 'only type free is allowed');
select ok(not public.valid_schedule(public.t_base_sched() || '{"overrides":[{"from":"2026-12-20","to":"2026-12-21","type":"free","x":1}]}'), 'extra keys in a range are rejected');
select ok(not public.valid_schedule(public.t_base_sched() || '{"overrides":[{"from":"2026-1-2","to":"2026-12-21","type":"free"}]}'), 'dates must be YYYY-MM-DD');
select ok(not public.valid_schedule(public.t_base_sched() || '{"overrides":[{"from":"2026-01-01","to":"2026-12-31","type":"free"}]}'), 'a range longer than 121 days is rejected');
select ok(not public.valid_schedule(public.t_base_sched() || '{"overrides":{"from":"2026-12-20"}}'), 'overrides must be an array');

-- ===========================================================================
-- 3. "If I don't answer": auto-answer on lazy expiry
-- ===========================================================================
-- Maya (kid_state as D1)
create temp table t_ids (k text primary key, v uuid);
grant all on t_ids to public;
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
insert into t_ids values ('a', public.t_pending('11111111-0000-0000-0000-000000000001'));
select public.kid_state();
select is(public.t_status((select v from t_ids where k = 'a')), 'expired', 'no rule: a lapsed request just expires');
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'decision'), 0, 'no rule: no decision event');

select public.t_auto('11111111-0000-0000-0000-000000000001', 'deny', 10, true);
insert into t_ids values ('b', public.t_pending('11111111-0000-0000-0000-000000000001'));
select is((public.kid_state()::jsonb -> 'last_request' ->> 'status'), 'denied', 'deny rule: kid_state shows the request as denied');
select is((select (status, granted_minutes, decided_by is null, decided_at = expires_at)::text from public.time_requests where id = (select v from t_ids where k = 'b')),
          '(denied,,t,t)', 'deny rule: denied, no grant, decided_by null, decided_at = expires_at');
select is((select (actor, actor_id is null, data - 'request_id') from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'decision' and data ->> 'request_id' = (select v::text from t_ids where k = 'b'))::text,
          '(system,t,"{""auto"": true, ""approved"": false, ""minutes_granted"": 0, ""minutes_requested"": 10}")', 'deny rule: a system decision event with auto = true');

select public.t_jar('11111111-0000-0000-0000-000000000001', 1000);
select public.t_auto('11111111-0000-0000-0000-000000000001', 'give', 5, false);
insert into t_ids values ('c', public.t_pending('11111111-0000-0000-0000-000000000001', 10));
select public.kid_state();
select is((select (status, granted_minutes, decided_by is null)::text from public.time_requests where id = (select v from t_ids where k = 'c')), '(approved,5,t)', 'give rule: granted least(asked, upTo)');
select is((select balance_seconds from public.children where id = '11111111-0000-0000-0000-000000000001'), 1300, 'give rule: the jar grew by the granted minutes');
select is((select (data - 'request_id')::text from public.activity_events where kind = 'decision' and data ->> 'request_id' = (select v::text from t_ids where k = 'c')),
          '{"auto": true, "approved": true, "minutes_granted": 5, "minutes_requested": 10}', 'give rule: decision event with auto = true and the real minutes');

select public.t_jar('11111111-0000-0000-0000-000000000001', 1000);
select public.t_auto('11111111-0000-0000-0000-000000000001', 'give', 10, true);
insert into t_ids values ('d', public.t_pending('11111111-0000-0000-0000-000000000001', 10));
select public.kid_state();
select is(public.t_status((select v from t_ids where k = 'd')), 'denied', 'give if passed today: no pass today means denied');
select is((select balance_seconds from public.children where id = '11111111-0000-0000-0000-000000000001'), 1000, 'give if passed today: the jar is untouched when denied');

select public.t_pass('11111111-0000-0000-0000-000000000001', interval '5 minutes');
insert into t_ids values ('e2', public.t_pending('11111111-0000-0000-0000-000000000001', 10));
select public.kid_state();
select is(public.t_status((select v from t_ids where k = 'e2')), 'denied', 'a set passed after the request expired does not count');
delete from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001';

select public.t_pass('11111111-0000-0000-0000-000000000001', interval '26 hours');
insert into t_ids values ('e3', public.t_pending('11111111-0000-0000-0000-000000000001', 10));
select public.kid_state();
select is(public.t_status((select v from t_ids where k = 'e3')), 'denied', 'a set passed yesterday does not count');
delete from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001';

select public.t_pass('11111111-0000-0000-0000-000000000001', interval '15 minutes');
insert into t_ids values ('e', public.t_pending('11111111-0000-0000-0000-000000000001', 10));
select public.kid_state();
select is((select (status, granted_minutes)::text from public.time_requests where id = (select v from t_ids where k = 'e')), '(approved,10)', 'give if passed today: a set passed before it expired unlocks the grant');
select is((select balance_seconds from public.children where id = '11111111-0000-0000-0000-000000000001'), 1600, 'give if passed today: the jar got the 10 minutes');

select public.t_jar('11111111-0000-0000-0000-000000000001', 86400 - 100);
select public.t_auto('11111111-0000-0000-0000-000000000001', 'give', 15, false);
insert into t_ids values ('f', public.t_pending('11111111-0000-0000-0000-000000000001', 15));
select public.kid_state();
select is((select balance_seconds from public.children where id = '11111111-0000-0000-0000-000000000001'), 86400, 'the 24 h cap holds for an auto grant');
select is((select (data ->> 'minutes_granted')::int from public.activity_events where data ->> 'request_id' = (select v::text from t_ids where k = 'f')), 2, 'the event records the minutes that really fit');

insert into t_ids values ('g', public.t_pending('11111111-0000-0000-0000-000000000001', 10, 'cancelled'));
select public.kid_state();
select is(public.t_status((select v from t_ids where k = 'g')), 'cancelled', 'a cancelled request is never auto-answered');
select is((select count(*)::int from public.activity_events where data ->> 'request_id' = (select v::text from t_ids where k = 'g')), 0, 'and no event is written for it');
insert into t_ids values ('h', public.t_pending('11111111-0000-0000-0000-000000000001', 10, 'pending', interval '1 minute'));
select public.kid_state();
select is(public.t_status((select v from t_ids where k = 'h')), 'pending', 'a request that has not expired yet stays pending');
update public.time_requests set status = 'cancelled' where id = (select v from t_ids where k = 'h');
select public.t_auto_off('11111111-0000-0000-0000-000000000001');

-- Other entry points: today_overview (Theo), list_requests (Nia), activity_feed (Pip), request_time (Sam), decide_request (Late)
select public.t_as('a0000000-0000-0000-0000-000000000001');
select public.t_auto('11111111-0000-0000-0000-000000000002', 'give', 10, false);
insert into t_ids values ('j', public.t_pending('11111111-0000-0000-0000-000000000002', 10));
select is((select r -> 'pending_request' from jsonb_array_elements(public.today_overview()::jsonb) r where r -> 'child' ->> 'nickname' = 'Theo'), 'null'::jsonb, 'today_overview resolves the request first (no pending left)');
select is(public.t_status((select v from t_ids where k = 'j')), 'approved', 'today_overview applied the give rule');
select public.t_auto('11111111-0000-0000-0000-000000000004', 'deny', 5, false);
insert into t_ids values ('k', public.t_pending('11111111-0000-0000-0000-000000000004', 10));
select is((select l.j ->> 'status' from public.list_requests(30) as l(j) where l.j ->> 'id' = (select v::text from t_ids where k = 'k')), 'denied', 'list_requests shows the auto-denied request as denied');
select public.t_auto('11111111-0000-0000-0000-000000000005', 'give', 5, false);
insert into t_ids values ('l', public.t_pending('11111111-0000-0000-0000-000000000005', 10));
select is((select count(*)::int from jsonb_array_elements(public.activity_feed('11111111-0000-0000-0000-000000000005')::jsonb) e where e ->> 'kind' = 'decision' and e -> 'data' ->> 'auto' = 'true'), 1, 'activity_feed lists the auto decision');
select public.t_as('c6000000-0000-0000-0000-000000000006', true);
select public.t_auto('11111111-0000-0000-0000-000000000006', 'deny', 10, false);
insert into t_ids values ('m', public.t_pending('11111111-0000-0000-0000-000000000006'));
select is((public.request_time(10, 'finish_game')::jsonb ->> 'status'), 'pending', 'request_time resolves the lapsed request, then creates the new one');
select is(public.t_status((select v from t_ids where k = 'm')), 'denied', 'the lapsed request was auto-denied');
select public.t_as('a0000000-0000-0000-0000-000000000001');
select public.t_auto('11111111-0000-0000-0000-000000000007', 'deny', 10, false);
insert into t_ids values ('n', public.t_pending('11111111-0000-0000-0000-000000000007'));
select is(public.t_err(format($$select public.decide_request(%L, true)$$, (select v from t_ids where k = 'n'))), 'not_pending|denied', 'answering a request that auto-answered reads not_pending with the result as detail');

-- ===========================================================================
-- 4. adjust_jar: take minutes back
-- ===========================================================================
select public.t_jar('11111111-0000-0000-0000-000000000001', 1800);
update public.children set earned_seconds = 700, earned_date = (now() at time zone public.t_tz_for_hour(12))::date where id = '11111111-0000-0000-0000-000000000001';
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
select public.t_as('a0000000-0000-0000-0000-000000000001');
select is(public.adjust_jar('11111111-0000-0000-0000-000000000001', -10, 'consequence'), 1200, 'adjust_jar returns the new balance in seconds');
select is((select (data)::text from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'adjust'), '{"reason": "consequence", "minutes": -10}', 'the adjust event records minutes (negative) and the reason');
select is((select (actor, actor_id)::text from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'adjust'), '(parent,a0000000-0000-0000-0000-000000000001)', 'the adjust event is the parent''s');
select is((select earned_seconds from public.children where id = '11111111-0000-0000-0000-000000000001'), 700, 'earned_seconds (the daily earning cap) is untouched');
select is(public.adjust_jar('11111111-0000-0000-0000-000000000001', -5), 900, 'the reason may be left out');
select is((select data::text from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'adjust' order by id desc limit 1), '{"minutes": -5}', 'a missing reason is not stored');
select is(public.adjust_jar('11111111-0000-0000-0000-000000000001', -3, 'undo'), 720, 'reason undo is accepted');
select is(public.adjust_jar('11111111-0000-0000-0000-000000000001', -120, 'mistake'), 0, 'the jar floors at 0');
select is((select (data ->> 'minutes')::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'adjust' order by id desc limit 1), -12, 'the event logs the minutes really taken');
select is(public.adjust_jar('11111111-0000-0000-0000-000000000001', -10), 0, 'taking from an empty jar returns 0');
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'adjust'), 4, 'and logs nothing');
select is(public.t_err($$select public.adjust_jar('11111111-0000-0000-0000-000000000001', 0)$$), 'invalid_input|', '0 minutes is invalid');
select is(public.t_err($$select public.adjust_jar('11111111-0000-0000-0000-000000000001', 5)$$), 'invalid_input|', 'adding minutes is not what adjust_jar is for');
select is(public.t_err($$select public.adjust_jar('11111111-0000-0000-0000-000000000001', -121)$$), 'invalid_input|', 'more than 120 minutes is invalid');
select is(public.t_err($$select public.adjust_jar('11111111-0000-0000-0000-000000000001', null)$$), 'invalid_input|', 'null minutes is invalid');
select is(public.t_err($$select public.adjust_jar('11111111-0000-0000-0000-000000000001', -5, 'because')$$), 'invalid_input|', 'an unknown reason is invalid');
select public.t_as('b0000000-0000-0000-0000-000000000002');
select is(public.t_err($$select public.adjust_jar('11111111-0000-0000-0000-000000000001', -5)$$), 'not_owner|', 'another family cannot adjust the jar');
select public.t_as('e1000000-0000-0000-0000-0000000000e1');
select is(public.t_err($$select public.adjust_jar('11111111-0000-0000-0000-000000000001', -5)$$), 'not_owner|', 'an unrelated grown-up cannot adjust the jar');
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select is(public.t_err($$select public.adjust_jar('11111111-0000-0000-0000-000000000001', -5)$$), 'not_owner|', 'the child''s own device cannot take minutes back');
select public.t_as('c5000000-0000-0000-0000-000000000005', true);
select is(public.t_err($$select public.adjust_jar('11111111-0000-0000-0000-000000000001', -5)$$), 'not_owner|', 'an unpaired anonymous user cannot either');
select public.t_as('a0000000-0000-0000-0000-000000000001');
reset role;
set local role anon;
select throws_ok($$select public.adjust_jar('11111111-0000-0000-0000-000000000001', -5)$$, '42501', null, 'the signed-out role cannot call adjust_jar');
reset role;

-- ===========================================================================
-- 5. Late play and "playing" status
-- ===========================================================================
update public.children set schedule = public.t_base_sched() || '{"enabled":true,"free":{"playFrom":"15:00","playUntil":"19:30","bedtime":"20:00"}}'::jsonb,
  balance_seconds = 3000, played_date = null, played_seconds = 0 where id = '11111111-0000-0000-0000-000000000001';
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001';
select public.t_set_tz(17);
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select is(public.spend_time(30, '9a000000-0000-4000-8000-000000000001', 'game', 'pairs'), 2970, 'an on-time batch is charged');
select is((select data::text from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play'), '{"ref": "pairs", "type": "game", "title": "Pairs", "seconds": 30}', 'an on-time batch creates an ordinary play event');
select public.t_as('a0000000-0000-0000-0000-000000000001');
select is((select r ->> 'status' from jsonb_array_elements(public.today_overview()::jsonb) r where r -> 'child' ->> 'nickname' = 'Maya'), 'playing', 'status is "playing" while the play window is open');
select public.t_set_tz(21);
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select is(public.spend_time(30, '9a000000-0000-4000-8000-000000000002', 'game', 'pairs'), 2940, 'a batch after the block is still charged');
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play'), 2, 'but it makes its own play event');
select is((select data::text from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play' and data ? 'late'), '{"ref": "pairs", "late": true, "type": "game", "title": "Pairs", "seconds": 30}', 'the late event is flagged data.late = true');
select is((select (data ->> 'seconds')::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play' and not (data ? 'late')), 30, 'the on-time event was not extended');
select is(public.spend_time(20, '9a000000-0000-4000-8000-000000000003', 'game', 'pairs'), 2920, 'a second late batch is charged');
select is((select (data ->> 'seconds')::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play' and data ? 'late'), 50, 'late batches merge with each other');
select public.t_as('a0000000-0000-0000-0000-000000000001');
select isnt((select r ->> 'status' from jsonb_array_elements(public.today_overview()::jsonb) r where r -> 'child' ->> 'nickname' = 'Maya'), 'playing', 'status is never "playing" while the play state is blocked');
select is((select (r ->> 'played_today_seconds')::int from jsonb_array_elements(public.today_overview()::jsonb) r where r -> 'child' ->> 'nickname' = 'Maya'), 80, 'the time still counts as played today');
select public.t_set_tz(17);
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
update public.devices set paired_at = now() - interval '30 days', last_spend_at = null where user_id = 'c0000000-0000-0000-0000-000000000003';
select public.spend_time(10, '9a000000-0000-4000-8000-000000000004', 'game', 'toggle', now() - interval '5 minutes');
select ok((select abs(extract(epoch from (ended_at - (now() - interval '5 minutes')))) < 2 from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and data ->> 'ref' = 'toggle'), 'p_at sets the real end of the batch');
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play';
update public.devices set last_spend_at = null where user_id = 'c0000000-0000-0000-0000-000000000003';
select public.spend_time(10, '9a000000-0000-4000-8000-000000000005', 'game', 'pairs', now() - interval '100 hours');
select ok((select abs(extract(epoch from (ended_at - (now() - interval '72 hours')))) < 2 from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and data ->> 'ref' = 'pairs' and not (data ? 'late') order by id desc limit 1), 'p_at is clamped to 72 hours back (round 2)');
select public.spend_time(10, '9a000000-0000-4000-8000-000000000006', 'video', 'dQw4w9WgXcQ', now() + interval '1 hour');
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and data ->> 'ref' = 'dQw4w9WgXcQ'), 0, 'a ref that is not one of the child''s videos is charged but not logged');
select is(public.spend_time(10, '9a000000-0000-4000-8000-000000000006', 'game', 'pairs'), (select balance_seconds from public.children where id = '11111111-0000-0000-0000-000000000001'), 'a repeated batch id is idempotent with p_at too');
select public.t_set_tz(12);

-- ===========================================================================
-- 6. Word lists through the table (RLS) and the check constraint
-- ===========================================================================
select public.t_as('a0000000-0000-0000-0000-000000000001');
set local role authenticated;
select lives_ok($$update public.children set word_list = '["Wednesday","ice cream"]' where id = '11111111-0000-0000-0000-000000000001'$$, 'the owner saves a capitalised and a two-word item');
select is((select word_list::text from public.children where id = '11111111-0000-0000-0000-000000000001'), '["Wednesday", "ice cream"]', 'and they come back exactly as typed');
select throws_ok($$update public.children set word_list = '["Wednesday","wednesday"]' where id = '11111111-0000-0000-0000-000000000001'$$, '23514', null, 'a case-insensitive duplicate is refused');
select throws_ok($$update public.children set word_list = '["one two three"]' where id = '11111111-0000-0000-0000-000000000001'$$, '23514', null, 'three words are refused');
reset role;

-- ===========================================================================
-- 7. Answering with a note
-- ===========================================================================
delete from public.time_requests where child_id = '11111111-0000-0000-0000-000000000001';
select public.t_auto_off('11111111-0000-0000-0000-000000000001');
select public.t_jar('11111111-0000-0000-0000-000000000001', 0);
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
update public.children set schedule = public.t_base_sched() where id = '11111111-0000-0000-0000-000000000001';
select is((public.request_time(10, 'finish_video')::jsonb ->> 'note'), null, 'a new request has no note');
select set_config('t.req', (public.request_time(10, 'finish_video')::jsonb ->> 'id'), true);
select public.t_as('a0000000-0000-0000-0000-000000000001');
select is(public.t_err(format($$select public.decide_request(%L, false, null, 'because')$$, current_setting('t.req'))), 'invalid_input|', 'an unknown note is invalid');
select is(public.t_err(format($$select public.decide_request(%L, false, null, 'do_a_set')$$, 'ffffffff-ffff-4fff-8fff-ffffffffffff')), 'not_found|', 'an unknown request is not_found');
select public.t_as('e1000000-0000-0000-0000-0000000000e1');
select is(public.t_err(format($$select public.decide_request(%L, false, null, 'do_a_set')$$, current_setting('t.req'))), 'not_found|', 'an unrelated grown-up cannot answer (not_found, nothing leaks)');
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select is(public.t_err(format($$select public.decide_request(%L, false, null, 'do_a_set')$$, current_setting('t.req'))), 'not_owner|', 'the device cannot answer its own request');
select public.t_as('a0000000-0000-0000-0000-000000000001');
select is((public.decide_request(current_setting('t.req')::uuid, false, null, 'do_a_set')::jsonb ->> 'status'), 'denied', 'a note goes with a denial');
select is((select note from public.time_requests where id = current_setting('t.req')::uuid), 'do_a_set', 'the note is stored on the request');
select is((select data ->> 'note' from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'decision' and data ->> 'request_id' = current_setting('t.req')), 'do_a_set', 'and in the decision event');
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select is((public.kid_state()::jsonb -> 'last_request' ->> 'note'), 'do_a_set', 'kid_state.last_request carries the note');
select public.t_as('a0000000-0000-0000-0000-000000000001');
select is((select l.j ->> 'note' from public.list_requests(30) as l(j) where l.j ->> 'id' = current_setting('t.req')), 'do_a_set', 'list_requests carries the note');
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select set_config('t.req2', (public.request_time(5, 'weekend')::jsonb ->> 'id'), true);
select public.t_as('a0000000-0000-0000-0000-000000000001');
select is((public.decide_request(current_setting('t.req2')::uuid, true, 10, 'homework')::jsonb ->> 'granted_minutes'), '10', 'a note may go with an approval too');
select is((select note from public.time_requests where id = current_setting('t.req2')::uuid), 'homework', 'and is stored');


-- ===========================================================================
-- 8. Practice duration
-- ===========================================================================
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
update public.children set schedule = public.t_base_sched(), balance_seconds = 0, earned_seconds = 0, earned_date = null where id = '11111111-0000-0000-0000-000000000001';
delete from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001';
select public.award_quest(public.t_start('math'), 5);
select ok((select duration_s between 299 and 305 from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001'), 'award_quest stores how long the set took');
select is((select (data ->> 'duration_s')::int = duration_s from public.activity_events e join public.quest_log q on q.id = (e.data ->> 'quest_log_id')::bigint where e.child_id = '11111111-0000-0000-0000-000000000001' and e.kind = 'practice'), true, 'and the practice event carries the same duration');
select public.t_as('a0000000-0000-0000-0000-000000000001');
select ok((select (e -> 'data' ->> 'duration_s')::int between 299 and 305 from jsonb_array_elements(public.activity_feed('11111111-0000-0000-0000-000000000001')::jsonb) e where e ->> 'kind' = 'practice'), 'activity_feed shows duration_s on the practice event');

-- ===========================================================================
-- 9. Daily play cap
-- ===========================================================================
update public.children set settings = settings || '{"dailyPlayMaxMinutes":15}'::jsonb, played_date = (now() at time zone public.t_tz_for_hour(12))::date,
  played_seconds = 890, balance_seconds = 3000 where id = '11111111-0000-0000-0000-000000000001';
insert into public.play_days (child_id, day, seconds) values ('11111111-0000-0000-0000-000000000001', (now() at time zone public.t_tz_for_hour(12))::date, 890)
  on conflict (child_id, day) do update set seconds = excluded.seconds;
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select is((public.kid_state()::jsonb -> 'play_state' ->> 'block'), 'ok', 'under the cap the child can play');
select public.spend_time(30, '9b000000-0000-4000-8000-000000000001');
select is((public.kid_state()::jsonb -> 'play_state' ->> 'block'), 'play_cap', 'at the cap the play state is play_cap');
select is((public.kid_state()::jsonb -> 'play_state' ->> 'can_play'), 'false', 'play_cap cannot play');
select is((public.kid_state()::jsonb -> 'play_state' ->> 'can_practice'), 'true', 'but can practise');
select ok((public.kid_state()::jsonb -> 'play_state' ->> 'until')::timestamptz > now() and (public.kid_state()::jsonb -> 'play_state' ->> 'until')::timestamptz <= now() + interval '24 hours', 'play_cap lasts until the next family-local midnight');
select is(public.t_err($$select public.request_time(5, 'weekend')$$), 'not_now|', 'at the play cap the child cannot ask for more');
select public.t_jar('11111111-0000-0000-0000-000000000001', 0);
select is((public.kid_state()::jsonb -> 'play_state' ->> 'block'), 'play_cap', 'play_cap wins over an empty jar');
select public.t_as('a0000000-0000-0000-0000-000000000001');
select is((select r -> 'play_state' ->> 'block' from jsonb_array_elements(public.today_overview()::jsonb) r where r -> 'child' ->> 'nickname' = 'Maya'), 'play_cap', 'the grown-up''s Today shows play_cap');
update public.children set played_date = (now() at time zone public.t_tz_for_hour(12))::date - 1, balance_seconds = 3000 where id = '11111111-0000-0000-0000-000000000001';
delete from public.play_days where child_id = '11111111-0000-0000-0000-000000000001';
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select is((public.kid_state()::jsonb -> 'play_state' ->> 'block'), 'ok', 'a new day starts the counter again');
select public.spend_time(40, '9b000000-0000-4000-8000-000000000002');
select is((select (played_seconds, played_date = (now() at time zone public.t_tz_for_hour(12))::date)::text from public.children where id = '11111111-0000-0000-0000-000000000001'), '(40,t)', 'the first spend of a day restarts played_seconds');
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play';
update public.children set played_seconds = 890, played_date = (now() at time zone public.t_tz_for_hour(12))::date where id = '11111111-0000-0000-0000-000000000001';
update public.play_days set seconds = 890 where child_id = '11111111-0000-0000-0000-000000000001' and day = (now() at time zone public.t_tz_for_hour(12))::date;
select public.spend_time(30, '9b000000-0000-4000-8000-000000000003', 'game', 'pairs');
select is((select data::text from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'play'), '{"ref": "pairs", "type": "game", "title": "Pairs", "seconds": 30}', 'the batch that reaches the play cap is not itself late');
update public.children set settings = settings - 'dailyPlayMaxMinutes' where id = '11111111-0000-0000-0000-000000000001';

-- ===========================================================================
-- 10. Carry-over at the day change
-- ===========================================================================
update public.children set settings = settings || '{"carryOverMaxMinutes":20}'::jsonb, balance_seconds = 3600,
  rolled_date = (now() at time zone public.t_tz_for_hour(12))::date - 1 where id = '11111111-0000-0000-0000-000000000001';
delete from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'adjust';
select is((public.kid_state()::jsonb -> 'child' ->> 'balance_seconds')::int, 1200, 'the jar is trimmed to the carry-over on the first call of a new day');
select is((select (actor, actor_id is null, data::text) from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'adjust')::text,
          '(system,t,"{""reason"": ""carry_over"", ""minutes"": -40}")', 'and the minutes that fell away are logged');
select is((public.kid_state()::jsonb -> 'child' ->> 'balance_seconds')::int, 1200, 'a second call the same day changes nothing');
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'adjust'), 1, 'and logs nothing more');
update public.children set balance_seconds = 3600, rolled_date = (now() at time zone public.t_tz_for_hour(12))::date - 1 where id = '11111111-0000-0000-0000-000000000001';
select public.t_as('a0000000-0000-0000-0000-000000000001');
select is(public.add_bonus('11111111-0000-0000-0000-000000000001', 5), 1500, 'a bonus on a new day is added after the trim, not trimmed itself');
update public.children set settings = settings - 'carryOverMaxMinutes', balance_seconds = 3600, rolled_date = (now() at time zone public.t_tz_for_hour(12))::date - 1 where id = '11111111-0000-0000-0000-000000000001';
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select is((public.kid_state()::jsonb -> 'child' ->> 'balance_seconds')::int, 3600, 'without a carry-over rule nothing is trimmed');
select is((select rolled_date = (now() at time zone public.t_tz_for_hour(12))::date from public.children where id = '11111111-0000-0000-0000-000000000001'), true, 'the day is still marked as rolled');

-- ===========================================================================
-- 11. Holidays
-- ===========================================================================
select public.t_set_tz(10);
delete from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001';
update public.children set balance_seconds = 3600, schedule = public.t_base_sched() || '{"enabled":true,"schoolDays":[1,2,3,4,5,6,7]}'::jsonb
  where id = '11111111-0000-0000-0000-000000000001';
select is((public.kid_state()::jsonb -> 'play_state' ->> 'block'), 'before_window', 'a school day at 10:00 is before the 15:00 window');
update public.children set schedule = schedule || jsonb_build_object('overrides', jsonb_build_array(jsonb_build_object(
  'from', to_char((now() at time zone public.t_tz_for_hour(10))::date, 'YYYY-MM-DD'),
  'to', to_char((now() at time zone public.t_tz_for_hour(10))::date, 'YYYY-MM-DD'), 'type', 'free'))) where id = '11111111-0000-0000-0000-000000000001';
select is((public.kid_state()::jsonb -> 'play_state' ->> 'block'), 'ok', 'a holiday uses the free window (08:00), so 10:00 can play');
update public.children set schedule = schedule || jsonb_build_object('overrides', jsonb_build_array(jsonb_build_object(
  'from', to_char((now() at time zone public.t_tz_for_hour(10))::date + 1, 'YYYY-MM-DD'),
  'to', to_char((now() at time zone public.t_tz_for_hour(10))::date + 1, 'YYYY-MM-DD'), 'type', 'free'))) where id = '11111111-0000-0000-0000-000000000001';
select is((public.kid_state()::jsonb -> 'play_state' ->> 'block'), 'before_window', 'a holiday tomorrow does not open today');
select public.t_set_tz(18);
update public.children set schedule = jsonb_set(schedule, '{school,playUntil}', '"17:00"') || jsonb_build_object('overrides', jsonb_build_array(jsonb_build_object(
  'from', to_char((now() at time zone public.t_tz_for_hour(18))::date + 1, 'YYYY-MM-DD'),
  'to', to_char((now() at time zone public.t_tz_for_hour(18))::date + 1, 'YYYY-MM-DD'), 'type', 'free'))) where id = '11111111-0000-0000-0000-000000000001';
select is((public.kid_state()::jsonb -> 'play_state' ->> 'block'), 'after_window', 'after the school-day window (17:00) play is closed');
select is((public.kid_state()::jsonb -> 'play_state' ->> 'until')::timestamptz, (((now() at time zone public.t_tz_for_hour(18))::date + 1) + time '08:00') at time zone public.t_tz_for_hour(18), 'and reopens at tomorrow''s holiday (free) window, 08:00');
select public.t_set_tz(10);
-- streak: a holiday is a non-school day, so it does not break the streak
update public.children set schedule = public.t_base_sched() || '{"enabled":false,"schoolDays":[1,2,3,4,5,6,7]}'::jsonb where id = '11111111-0000-0000-0000-000000000001';
select public.t_pass('11111111-0000-0000-0000-000000000001', interval '1 minute');
select public.t_pass('11111111-0000-0000-0000-000000000001', interval '49 hours');
select is((public.kid_state()::jsonb ->> 'streak_days')::int, 1, 'a missed school day breaks the streak');
update public.children set schedule = schedule || jsonb_build_object('overrides', jsonb_build_array(jsonb_build_object(
  'from', to_char((now() at time zone public.t_tz_for_hour(10))::date - 1, 'YYYY-MM-DD'),
  'to', to_char((now() at time zone public.t_tz_for_hour(10))::date - 1, 'YYYY-MM-DD'), 'type', 'free'))) where id = '11111111-0000-0000-0000-000000000001';
select is((public.kid_state()::jsonb ->> 'streak_days')::int, 2, 'the same day as a holiday does not');
select public.t_set_tz(12);

-- ===========================================================================
-- 12. Setup is not a change
-- ===========================================================================
insert into public.children (id, owner_id, nickname) values ('11111111-0000-0000-0000-0000000000f1', 'a0000000-0000-0000-0000-000000000001', 'Fresh');
update public.children set settings = settings || '{"difficulty":2}'::jsonb where id = '11111111-0000-0000-0000-0000000000f1';
update public.children set settings = settings || '{"difficulty":3}'::jsonb where id = '11111111-0000-0000-0000-0000000000f1';
select is((select array_agg(coalesce(data ->> 'setup', 'no') order by id) from public.activity_events where child_id = '11111111-0000-0000-0000-0000000000f1' and kind = 'rules'), array['true', 'no'], 'the first rules save of a new child is "setup", the next is a change');
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000002' and kind = 'rules' and data ? 'setup'), 0, 'an older child''s rules changes are never "setup"');

-- ===========================================================================
-- 13. A second grown-up
-- ===========================================================================
select public.t_as('a0000000-0000-0000-0000-000000000001');
select set_config('t.inv1', (public.create_invite('full')::jsonb ->> 'code'), true);
select ok(current_setting('t.inv1') ~ '^[A-HJ-NP-Z2-9]{8}$', 'create_invite returns an 8-character code');
select is((select (role, expires_at > now() + interval '23 hours' and expires_at < now() + interval '25 hours')::text from public.invite_codes where code = current_setting('t.inv1')), '(full,t)', 'the default role is full and the code lasts 24 hours');
select set_config('t.inv2', (public.create_invite('requests')::jsonb ->> 'code'), true);
select is(public.t_err($$select public.create_invite('admin')$$), 'invalid_input|', 'an unknown role is invalid');
select is(public.t_err($$select public.create_invite(null)$$), 'invalid_input|', 'a null role is invalid');
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select is(public.t_err($$select public.create_invite('full')$$), 'not_owner|', 'a device cannot create an invite');
select public.t_as('c5000000-0000-0000-0000-000000000005', true);
select is(public.t_err($$select public.create_invite('full')$$), 'not_owner|', 'an unpaired anonymous user cannot create an invite');
select public.t_as('a0000000-0000-0000-0000-000000000001');
select set_config('t.inv3', (public.create_invite('full')::jsonb ->> 'code'), true);
select set_config('t.inv4', (public.create_invite('full')::jsonb ->> 'code'), true);
select set_config('t.inv5', (public.create_invite('full')::jsonb ->> 'code'), true);
select is(public.t_err($$select public.create_invite('full')$$), 'too_many_invites|', 'at most 5 live invites per owner');
select lives_ok(format($$select public.revoke_invite(%L)$$, current_setting('t.inv5')), 'the owner can revoke an invite');
select is(public.t_err(format($$select public.revoke_invite(%L)$$, current_setting('t.inv5'))), 'not_found|', 'a revoked code is gone');
select public.t_as('b0000000-0000-0000-0000-000000000002');
select is(public.t_err(format($$select public.revoke_invite(%L)$$, current_setting('t.inv4'))), 'not_found|', 'another owner cannot revoke it');
select is(public.accept_invite(current_setting('t.inv5'))::jsonb, null, 'accept_invite returns null for a revoked code');
select public.t_as('a0000000-0000-0000-0000-000000000001');
select is(public.t_err(format($$select public.accept_invite(%L)$$, current_setting('t.inv4'))), 'invalid_input|', 'an owner cannot accept their own invite');
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select is(public.t_err(format($$select public.accept_invite(%L)$$, current_setting('t.inv4'))), 'not_owner|', 'a device cannot accept an invite');
select public.t_as('c5000000-0000-0000-0000-000000000005', true);
select is(public.t_err(format($$select public.accept_invite(%L)$$, current_setting('t.inv4'))), 'not_owner|', 'an anonymous user cannot accept an invite');
select is((select count(*)::int from public.invite_codes where code = current_setting('t.inv4')), 1, 'those attempts did not consume it');

select public.t_as('d1000000-0000-0000-0000-0000000000d1');
select is((public.accept_invite(lower(' ' || current_setting('t.inv1') || ' '))::jsonb), '{"role": "full", "owner_id": "a0000000-0000-0000-0000-000000000001", "owner_name": "Alex"}'::jsonb, 'accept_invite takes the code in any case with spaces and names the family');
select public.t_as('d2000000-0000-0000-0000-0000000000d2');
select is(public.accept_invite(current_setting('t.inv1'))::jsonb, null, 'a code is single use');
select is((public.accept_invite(current_setting('t.inv2'))::jsonb ->> 'role'), 'requests', 'a requests-only invite makes a requests-only member');
insert into public.invite_codes (code, owner_id, role, created_at, expires_at) values ('LAPSED22', 'a0000000-0000-0000-0000-000000000001', 'full', now() - interval '2 days', now() - interval '1 day');
select public.t_as('f1000000-0000-0000-0000-0000000000f1');
select is(public.accept_invite('LAPSED22')::jsonb, null, 'an expired code does not work');
select is(public.accept_invite('NOSUCHCD')::jsonb, null, 'an unknown code returns null');

-- who sees what
select public.t_as('a0000000-0000-0000-0000-000000000001');
select is((select array_agg(distinct r ->> 'role') from jsonb_array_elements(public.today_overview()::jsonb) r), array['owner'], 'the owner''s rows say role owner');
select public.t_as('d1000000-0000-0000-0000-0000000000d1');
select is((select count(*)::int from jsonb_array_elements(public.today_overview()::jsonb) r), 7, 'a member''s Today lists the whole family (seven children)');
select is((select array_agg(distinct r ->> 'role') from jsonb_array_elements(public.today_overview()::jsonb) r), array['full'], 'with role full');
select is((select count(*)::int from jsonb_array_elements(public.today_overview()::jsonb) r where r -> 'child' ->> 'nickname' = 'Zed'), 0, 'but not another family''s child');
select public.t_as('d2000000-0000-0000-0000-0000000000d2');
select is((select array_agg(distinct r ->> 'role') from jsonb_array_elements(public.today_overview()::jsonb) r), array['requests'], 'a requests-only member''s rows say requests');
select public.t_as('e1000000-0000-0000-0000-0000000000e1');
select is(public.today_overview()::jsonb, '[]'::jsonb, 'an unrelated grown-up sees nothing');
select is(public.activity_feed()::jsonb, '[]'::jsonb, 'and has an empty activity feed');
select is((select count(*)::int from public.list_requests(30)), 0, 'and no requests');
select is(public.t_err($$select public.activity_feed('11111111-0000-0000-0000-000000000001')$$), 'not_owner|', 'nor can they ask for a child''s feed');

-- the role matrix
select public.t_as('d2000000-0000-0000-0000-0000000000d2');
select is((select count(*)::int from public.list_requests(30)) > 0, true, 'a requests member reads the requests');
select ok(jsonb_array_length(public.activity_feed('11111111-0000-0000-0000-000000000001')::jsonb) > 0, 'and the activity feed');
select is(public.t_err($$select public.weekly_summary('11111111-0000-0000-0000-000000000001', '2026-11-30')$$), 'not_owner|', 'but not the weekly summary');
select is(public.t_err($$select public.child_insights('11111111-0000-0000-0000-000000000001')$$), 'not_owner|', 'nor the insights');
select is(public.t_err($$select public.adjust_jar('11111111-0000-0000-0000-000000000001', -5)$$), 'not_owner|', 'nor take minutes back');
select is(public.t_err($$select public.create_pairing_code('11111111-0000-0000-0000-000000000001')$$), 'not_owner|', 'nor make a pairing code');
select is(public.t_err($$select public.rename_device('c0000000-0000-0000-0000-000000000003', 'X')$$), 'not_owner|', 'nor rename a device');
select is(public.t_err($$select public.create_invite('full')$$), 'no error', 'a member may invite into their own (empty) family only');
select is((select count(*)::int from public.invite_codes where owner_id = 'd2000000-0000-0000-0000-0000000000d2'), 1, 'the invite belongs to the caller, not to the family they joined');
select lives_ok($$select public.add_bonus('11111111-0000-0000-0000-000000000005', 5)$$, 'a requests member can give a bonus');
select lives_ok($$select public.set_pause('11111111-0000-0000-0000-000000000005', 'hour')$$, 'pause');
select lives_ok($$select public.set_pause('11111111-0000-0000-0000-000000000005', 'off')$$, 'and resume');
select set_config('t.req3', public.t_pending('11111111-0000-0000-0000-000000000005', 10, 'pending', interval '1 minute')::text, true);
select is((public.decide_request(current_setting('t.req3')::uuid, true, 5)::jsonb ->> 'status'), 'approved', 'and answer a request');
select is((select (actor, actor_id)::text from public.activity_events where data ->> 'request_id' = current_setting('t.req3')), '(parent,d2000000-0000-0000-0000-0000000000d2)', 'the decision is recorded as the member''s');
select public.t_as('d1000000-0000-0000-0000-0000000000d1');
select set_config('t.pipbal', public.adjust_jar('11111111-0000-0000-0000-000000000005', -1)::text, true);
select is(current_setting('t.pipbal')::int, (select balance_seconds from public.children where id = '11111111-0000-0000-0000-000000000005'), 'a full member can take minutes back (and gets the new balance)');
select ok(public.create_pairing_code('11111111-0000-0000-0000-000000000005')::jsonb ->> 'code' ~ '^[A-HJ-NP-Z2-9]{8}$', 'make a pairing code');
select lives_ok($$select public.weekly_summary('11111111-0000-0000-0000-000000000001', '2026-11-30')$$, 'read the weekly summary');
select lives_ok($$select public.child_insights('11111111-0000-0000-0000-000000000001')$$, 'and the insights');
select lives_ok($$select public.rename_device('c6000000-0000-0000-0000-000000000006', 'Sam''s phone')$$, 'and rename a device');
select is((select label from public.devices where user_id = 'c6000000-0000-0000-0000-000000000006'), 'Sam''s phone', 'the label changed');
select is(public.t_err($$select public.rename_device('c4000000-0000-0000-0000-000000000004', 'Mine now')$$), 'not_owner|', 'not another family''s device');
select is(public.t_err($$select public.rename_device('c6000000-0000-0000-0000-000000000006', '   ')$$), 'invalid_input|', 'an empty label is invalid');
select is(public.t_err($$select public.rename_device('99999999-9999-4999-8999-999999999999', 'x')$$), 'not_owner|', 'an unknown device is not_owner');
select is(public.t_err($$select public.set_pause('11111111-0000-0000-0000-000000000003', 'hour')$$), 'not_owner|', 'a member has no power over another family');
select public.t_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$select public.rename_device('c0000000-0000-0000-0000-000000000003', 'Kitchen iPad')$$, 'the owner renames a device');
select is((select label from public.devices where user_id = 'c0000000-0000-0000-0000-000000000003'), 'Kitchen iPad', 'the owner''s rename sticks');
select public.t_as('b0000000-0000-0000-0000-000000000002');
select is(public.t_err($$select public.rename_device('c0000000-0000-0000-0000-000000000003', 'Hacked')$$), 'not_owner|', 'another owner cannot rename it');
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select is(public.t_err($$select public.rename_device('c0000000-0000-0000-0000-000000000003', 'Mine')$$), 'not_owner|', 'a device cannot rename itself');

-- the name behind an action
select public.t_as('d1000000-0000-0000-0000-0000000000d1');
select public.add_bonus('11111111-0000-0000-0000-000000000004', 7);
select public.t_as('a0000000-0000-0000-0000-000000000001');
select is((select e ->> 'actor_name' from jsonb_array_elements(public.activity_feed('11111111-0000-0000-0000-000000000004')::jsonb) e where e ->> 'kind' = 'bonus'), 'Grandma', 'the activity feed names the grown-up who gave the bonus');
select is((select count(*)::int from jsonb_array_elements(public.activity_feed('11111111-0000-0000-0000-000000000001')::jsonb) e where e ->> 'actor' <> 'parent' and e ->> 'actor_name' is not null), 0, 'only parent events carry a name');

-- list_family
select is(jsonb_array_length((public.list_family()::jsonb) -> 'members'), 2, 'list_family shows both members');
select is((public.list_family()::jsonb) -> 'members' -> 0 ->> 'display_name', 'Grandma', 'with their names');
select ok(jsonb_array_length((public.list_family()::jsonb) -> 'invites') >= 2, 'and the live invites (codes the owner can still hand out)');
select public.t_as('d1000000-0000-0000-0000-0000000000d1');
select is((public.list_family()::jsonb -> 'member_of' -> 0 ->> 'owner_name'), 'Alex', 'a member sees the family they belong to');
select is(jsonb_array_length(public.list_family()::jsonb -> 'members'), 0, 'but not another member list as their own');
select is((public.list_family()::jsonb -> 'invites'), '[]'::jsonb, 'and none of the owner''s invite codes');

-- row-level security, as the real roles
select public.t_as('d2000000-0000-0000-0000-0000000000d2');
set local role authenticated;
select is((select count(*)::int from public.children), 7, 'a requests member reads the family''s children rows (and no others)');
select ok((select count(*) from public.time_requests) > 0 and (select count(*) from public.activity_events) > 0, 'and its requests and activity');
select is((select count(*)::int from public.quest_log), 0, 'but not the raw per-question answers (full access only)');
select is((select count(*)::int from public.devices), 2, 'and its devices');
select is(public.t_rows($q$update public.children set nickname = 'Hacked' where id = '11111111-0000-0000-0000-000000000001'$q$), 0, 'but cannot edit the rules');
select is(public.t_rows($q$delete from public.devices where user_id = 'c6000000-0000-0000-0000-000000000006'$q$), 0, 'or unlink a device');
select throws_ok($$select * from public.family_members$$, '42501', null, 'family_members is not readable by clients');
select throws_ok($$select * from public.invite_codes$$, '42501', null, 'neither is invite_codes');
select public.t_as('d1000000-0000-0000-0000-0000000000d1');
select ok((select count(*) from public.quest_log) > 0, 'a full member reads the sets');
select is(public.t_rows($q$update public.children set word_list = '["Monday"]' where id = '11111111-0000-0000-0000-000000000001'$q$), 1, 'a full member edits the word list');
select is(public.t_rows($q$update public.children set nickname = 'Hijack' where id = '11111111-0000-0000-0000-000000000003'$q$), 0, 'but not another family''s child');
select throws_ok($$insert into public.children (owner_id, nickname) values ('a0000000-0000-0000-0000-000000000001', 'Sneaky')$$, '42501', null, 'a member cannot add a child to the owner''s family');
select is(public.t_rows($q$delete from public.children where id = '11111111-0000-0000-0000-000000000007'$q$), 0, 'a member cannot delete a child');
select throws_ok($$update public.children set owner_id = 'd1000000-0000-0000-0000-0000000000d1' where id = '11111111-0000-0000-0000-000000000007'$$, '42501', null, 'owner_id cannot be changed (column privilege)');
reset role;
select is((select actor_id::text from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'words' order by id desc limit 1), 'd1000000-0000-0000-0000-0000000000d1', 'the member''s word-list edit is audited under their id');
select public.t_as('e1000000-0000-0000-0000-0000000000e1');
set local role authenticated;
select is((select count(*)::int from public.children) + (select count(*)::int from public.time_requests) + (select count(*)::int from public.activity_events) + (select count(*)::int from public.quest_log) + (select count(*)::int from public.devices), 0, 'an unrelated grown-up reads none of it');
select is(public.t_rows($q$update public.children set nickname = 'Hacked' where id = '11111111-0000-0000-0000-000000000001'$q$), 0, 'and edits none of it');
reset role;
set local role anon;
select throws_ok($$select * from public.family_members$$, '42501', null, 'the signed-out role cannot read family_members');
select throws_ok($$select public.list_family()$$, '42501', null, 'or call list_family');
reset role;

-- removing and leaving
select public.t_as('b0000000-0000-0000-0000-000000000002');
select is(public.t_err($$select public.remove_member('d1000000-0000-0000-0000-0000000000d1')$$), 'not_found|', 'another owner cannot remove my member');
select public.t_as('a0000000-0000-0000-0000-000000000001');
select lives_ok($$select public.remove_member('d1000000-0000-0000-0000-0000000000d1')$$, 'the owner removes a member');
select is(public.t_err($$select public.remove_member('d1000000-0000-0000-0000-0000000000d1')$$), 'not_found|', 'twice is not_found');
select public.t_as('d1000000-0000-0000-0000-0000000000d1');
select is(public.today_overview()::jsonb, '[]'::jsonb, 'a removed member sees nothing');
select is(public.t_err($$select public.add_bonus('11111111-0000-0000-0000-000000000005', 5)$$), 'not_owner|', 'and can do nothing');
set local role authenticated;
select is((select count(*)::int from public.children), 0, 'including reading rows');
reset role;
select public.t_as('d2000000-0000-0000-0000-0000000000d2');
select lives_ok($$select public.leave_family('a0000000-0000-0000-0000-000000000001')$$, 'a member can leave');
select is(public.t_err($$select public.leave_family('a0000000-0000-0000-0000-000000000001')$$), 'not_found|', 'twice is not_found');
select is(public.today_overview()::jsonb, '[]'::jsonb, 'after leaving there is nothing to see');

-- caps: 5 members per family, 3 families per grown-up
select public.t_as('a0000000-0000-0000-0000-000000000001');
delete from public.invite_codes where owner_id = 'a0000000-0000-0000-0000-000000000001';
select set_config('t.c' || g, public.create_invite('full')::jsonb ->> 'code', true) from generate_series(1, 5) g;
select public.t_as('f1000000-0000-0000-0000-0000000000f1');
select is((public.accept_invite(current_setting('t.c1'))::jsonb ->> 'role'), 'full', 'G1 joins');
select public.t_as('f2000000-0000-0000-0000-0000000000f2');
select is((public.accept_invite(current_setting('t.c2'))::jsonb ->> 'role'), 'full', 'G2 joins');
select public.t_as('f3000000-0000-0000-0000-0000000000f3');
select is((public.accept_invite(current_setting('t.c3'))::jsonb ->> 'role'), 'full', 'G3 joins');
select public.t_as('f4000000-0000-0000-0000-0000000000f4');
select is((public.accept_invite(current_setting('t.c4'))::jsonb ->> 'role'), 'full', 'G4 joins');
select public.t_as('f5000000-0000-0000-0000-0000000000f5');
select is((public.accept_invite(current_setting('t.c5'))::jsonb ->> 'role'), 'full', 'G5 joins (five members)');
select public.t_as('a0000000-0000-0000-0000-000000000001');
select set_config('t.c6', public.create_invite('full')::jsonb ->> 'code', true);
select public.t_as('f6000000-0000-0000-0000-0000000000f6');
select is(public.t_err(format($$select public.accept_invite(%L)$$, current_setting('t.c6'))), 'too_many_members|', 'a sixth member is refused');
select is((select count(*)::int from public.invite_codes where code = current_setting('t.c6')), 1, 'and the code is not used up');
select public.t_as('b0000000-0000-0000-0000-000000000002');
select set_config('t.b1', public.create_invite('full')::jsonb ->> 'code', true);
select public.t_as('e1000000-0000-0000-0000-0000000000e1');
select set_config('t.x1', public.create_invite('full')::jsonb ->> 'code', true);
select public.t_as('f6000000-0000-0000-0000-0000000000f6');
select set_config('t.g1', public.create_invite('full')::jsonb ->> 'code', true);
select public.t_as('f1000000-0000-0000-0000-0000000000f1');
select is((public.accept_invite(current_setting('t.b1'))::jsonb ->> 'role'), 'full', 'G1 joins a second family');
select is((public.accept_invite(current_setting('t.x1'))::jsonb ->> 'role'), 'full', 'and a third');
select is(public.t_err(format($$select public.accept_invite(%L)$$, current_setting('t.g1'))), 'too_many_families|', 'a fourth family is refused');
select is((select count(*)::int from jsonb_array_elements(public.today_overview()::jsonb)), 7 + 1, 'G1 sees A''s seven children (incl. Fresh) and B''s one');
-- brute force: ten wrong codes in an hour, then rate_limited
select public.t_as('f6000000-0000-0000-0000-0000000000f6');
select public.accept_invite('WRONG' || g::text || 'XY') from generate_series(100, 109) g;
select is(public.t_err($$select public.accept_invite('WRONG999')$$), 'rate_limited|', 'ten wrong codes in an hour lock accept_invite out');

-- ===========================================================================
-- 14. Export
-- ===========================================================================
select public.t_as('a0000000-0000-0000-0000-000000000001');
select is((public.export_family()::jsonb ->> 'format'), 'minute-jar-export', 'export_family names its format');
select is(jsonb_array_length(public.export_family()::jsonb -> 'children'), 7, 'it holds all of the owner''s children (seven, with Fresh)');
select is((select count(*)::int from jsonb_array_elements(public.export_family()::jsonb -> 'children') c where c ->> 'nickname' = 'Zed'), 0, 'and no one else''s');
select is(public.t_err($$select public.export_family()$$), 'rate_limited|', 'a fourth export within a minute is refused');
select public.t_as('b0000000-0000-0000-0000-000000000002');
select is(jsonb_array_length(public.export_family()::jsonb -> 'children'), 1, 'another owner exports only their own');
select public.t_as('f2000000-0000-0000-0000-0000000000f2');
select is(public.export_family()::jsonb -> 'children', '[]'::jsonb, 'a member exports nothing of the family they only belong to');
select public.t_as('c0000000-0000-0000-0000-000000000003', true);
select is(public.t_err($$select public.export_family()$$), 'not_owner|', 'a device cannot export');
set local role anon;
select throws_ok($$select public.export_family()$$, '42501', null, 'nor the signed-out role');
reset role;

-- ===========================================================================
-- 15. Device sessions without a user
-- ===========================================================================
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select is(public.t_err($$select public.kid_state()$$), 'auth|', 'a request with no user is `auth`, not `not_paired`');
select is(public.t_err($$select public.spend_time(5, gen_random_uuid())$$), 'auth|', 'also for spend_time');
select is(public.t_err($$select public.start_quest('math')$$), 'auth|', 'start_quest');
select is(public.t_err($$select public.request_time(5, 'weekend')$$), 'auth|', 'request_time');
select public.t_as('c5000000-0000-0000-0000-000000000005', true);
select is(public.t_err($$select public.kid_state()$$), 'not_paired|', 'a signed-in user with no device is still not_paired');

-- ===========================================================================
-- 16. Privileges
-- ===========================================================================
select ok((select bool_and(not has_function_privilege('anon', f, 'execute')) from unnest(array[
  'public.server_features()', 'public.spend_time(int, uuid, text, text, timestamptz)', 'public.decide_request(uuid, boolean, int, text)',
  'public.adjust_jar(uuid, int, text)', 'public.rename_device(uuid, text)', 'public.create_invite(text)', 'public.accept_invite(text)',
  'public.list_family()', 'public.remove_member(uuid)', 'public.leave_family(uuid)', 'public.revoke_invite(text)', 'public.export_family()',
  'public.can_see_child(uuid)', 'public.can_manage_child(uuid, text)', 'public.roll_day(uuid)', 'public.resolve_expired_requests(uuid)',
  'public.child_role(uuid, uuid)', 'public.child_access_ok(uuid, uuid, text)', 'public.assert_child_access(uuid, uuid, text)',
  'public.visible_child_ids(uuid)', 'public.spend_time_core(int, uuid, text, text, timestamptz)', 'public.feature_list()',
  'public.valid_auto_answer(jsonb)', 'public.valid_overrides(jsonb)', 'public.schedule_overridden(jsonb, date)', 'public.device_child(boolean)'
]) f), 'the signed-out role can execute none of the new functions');
select ok((select bool_and(not has_function_privilege('authenticated', f, 'execute')) from unnest(array[
  'public.roll_day(uuid)', 'public.resolve_expired_requests(uuid)', 'public.child_role(uuid, uuid)', 'public.child_access_ok(uuid, uuid, text)',
  'public.assert_child_access(uuid, uuid, text)', 'public.visible_child_ids(uuid)', 'public.spend_time_core(int, uuid, text, text, timestamptz)',
  'public.device_child(boolean)', 'public.expire_requests(uuid)', 'public.expire_my_requests(uuid)'
]) f), 'the internal helpers are not callable by signed-in clients');
select ok((select bool_and(has_function_privilege('authenticated', f, 'execute')) from unnest(array[
  'public.server_features()', 'public.spend_time(int, uuid, text, text, timestamptz)', 'public.decide_request(uuid, boolean, int, text)',
  'public.adjust_jar(uuid, int, text)', 'public.rename_device(uuid, text)', 'public.create_invite(text)', 'public.accept_invite(text)',
  'public.list_family()', 'public.remove_member(uuid)', 'public.leave_family(uuid)', 'public.revoke_invite(text)', 'public.export_family()'
]) f), 'the client RPCs are callable by signed-in users');
select ok(not exists (select 1 from information_schema.role_table_grants where table_schema = 'public' and table_name in ('family_members', 'invite_codes') and grantee in ('anon', 'authenticated')),
          'the two new tables have no client privileges');
select ok((select bool_and(c.relrowsecurity) from pg_class c where c.oid in ('public.family_members'::regclass, 'public.invite_codes'::regclass)), 'row-level security is on for both');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prosecdef and (p.proconfig is null or not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'))), 0,
          'every security definer function pins its search_path');

select finish();
rollback;
