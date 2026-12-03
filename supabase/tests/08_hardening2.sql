begin;
create extension if not exists pgtap with schema extensions;
select plan(67);

-- Cast: A, B grown-ups. D = kid device paired to A's child Milo. U = unpaired anonymous user.
-- E = a grown-up used for the cap tests. G1..G7 = anonymous users for the per-child device cap.
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-h2-a@example.test', false),
  ('b0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-h2-b@example.test', false),
  ('c0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c5000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('e0000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-h2-e@example.test', false);
insert into auth.users (id, instance_id, aud, role, email, is_anonymous)
  select ('f' || g || '000000-0000-0000-0000-000000000000')::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true
  from generate_series(1, 7) g;
insert into public.children (id, owner_id, nickname) values
  ('11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Milo'),
  ('11111111-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'Zed'),
  ('11111111-0000-0000-0000-0000000000c1', 'a0000000-0000-0000-0000-000000000001', 'Cap');
insert into public.devices (user_id, child_id) values
  ('c0000000-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000001');

-- ---------------------------------------------------------------------------
-- 1. Date bounds: the '-infinity' DoS repro now answers within a 500 ms statement budget
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
set local statement_timeout = '500ms';
select throws_ok($$select public.weekly_summary('11111111-0000-0000-0000-000000000001', '-infinity')$$, 'P0001', 'invalid_input', 'weekly_summary(-infinity) is rejected fast');
select throws_ok($$select public.weekly_summary('11111111-0000-0000-0000-000000000001', 'infinity')$$, 'P0001', 'invalid_input', 'weekly_summary(infinity) is rejected');
select throws_ok($$select public.weekly_summary('11111111-0000-0000-0000-000000000001', '0001-01-01')$$, 'P0001', 'invalid_input', 'weekly_summary(year 1) is rejected');
select throws_ok($$select public.weekly_summary('11111111-0000-0000-0000-000000000001', '9999-12-27')$$, 'P0001', 'invalid_input', 'weekly_summary(year 9999) is rejected');
select throws_ok($$select public.weekly_summary('11111111-0000-0000-0000-000000000001', null)$$, 'P0001', 'invalid_input', 'weekly_summary(null) is rejected');
select throws_ok($$select public.weekly_summary('11111111-0000-0000-0000-000000000001', '2026-12-01')$$, 'P0001', 'invalid_input', 'weekly_summary still wants a Monday');
select is(public.weekly_summary('11111111-0000-0000-0000-000000000001', '2026-11-30')::jsonb ->> 'week_start', '2026-11-30', 'a normal week still works');
select is(public.activity_feed('11111111-0000-0000-0000-000000000001', '-infinity')::text, '[]', 'activity_feed(-infinity) is an empty feed, fast');
select is(public.activity_feed('11111111-0000-0000-0000-000000000001', 'infinity')::text, '[]', 'activity_feed(infinity) is an empty feed');
select is(public.activity_feed(null, '0001-01-01')::text, '[]', 'activity_feed(year 1, all children) is an empty feed');
select is(public.activity_feed('11111111-0000-0000-0000-000000000001', '9999-12-31')::text, '[]', 'activity_feed(year 9999) is an empty feed');
select lives_ok($$select public.activity_feed('11111111-0000-0000-0000-000000000001', '2026-12-01')$$, 'a normal day still works');
select lives_ok($$select public.child_insights('11111111-0000-0000-0000-000000000001')$$, 'child_insights is a fixed 28-day window');
reset statement_timeout;
reset role;
select is(public.streak_days_at('11111111-0000-0000-0000-000000000001', '-infinity'), 0, 'streak_days_at(-infinity) = 0 (no endless loop)');
select is(public.streak_days_at('11111111-0000-0000-0000-000000000001', 'infinity'), 0, 'streak_days_at(infinity) = 0');
select is(public.streak_days_at('11111111-0000-0000-0000-000000000001', null), 0, 'streak_days_at(null) = 0');
select is(public.streak_days_at('11111111-0000-0000-0000-000000000001', '0001-01-01'), 0, 'streak_days_at(year 1) = 0');

-- ---------------------------------------------------------------------------
-- 2. Caps
-- ---------------------------------------------------------------------------
insert into public.children (owner_id, nickname)
  select 'e0000000-0000-0000-0000-00000000000e', 'k' || g from generate_series(1, 12) g;
select throws_ok($$insert into public.children (owner_id, nickname) values ('e0000000-0000-0000-0000-00000000000e', 'one too many')$$,
                 'P0001', 'too_many_children', 'the 13th child of one owner is refused');
select lives_ok($$insert into public.children (owner_id, nickname) values ('b0000000-0000-0000-0000-000000000002', 'Other family')$$,
                'other owners are unaffected by the cap');
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-0000-0000-00000000000e","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select throws_ok($$insert into public.children (owner_id, nickname) values ('e0000000-0000-0000-0000-00000000000e', 'via the api')$$,
                 'P0001', 'too_many_children', 'the cap holds for a client insert too');
reset role;

insert into public.classes (teacher_id, name)
  select 'e0000000-0000-0000-0000-00000000000e', 'class ' || g from generate_series(1, 20) g;
select throws_ok($$insert into public.classes (teacher_id, name) values ('e0000000-0000-0000-0000-00000000000e', 'one too many')$$,
                 'P0001', 'too_many_classes', 'the 21st class of one teacher is refused');

insert into public.devices (user_id, child_id)
  select ('f' || g || '000000-0000-0000-0000-000000000000')::uuid, '11111111-0000-0000-0000-0000000000c1' from generate_series(1, 6) g;
select throws_ok($$insert into public.devices (user_id, child_id) values ('f7000000-0000-0000-0000-000000000000', '11111111-0000-0000-0000-0000000000c1')$$,
                 'P0001', 'too_many_devices', 'the 7th device of one child is refused');
select throws_ok($$update public.devices set child_id = '11111111-0000-0000-0000-0000000000c1' where user_id = 'c0000000-0000-0000-0000-000000000003'$$,
                 'P0001', 'too_many_devices', 'moving a device onto a full child is refused too');
select lives_ok($$update public.devices set label = 'renamed' where user_id = 'f1000000-0000-0000-0000-000000000000'$$,
                'an existing device on a full child can still be edited');
-- pair_device for the 7th device refuses and keeps the code
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select set_config('t.capcode', (public.create_pairing_code('11111111-0000-0000-0000-0000000000c1')::jsonb ->> 'code'), true);
select set_config('request.jwt.claims', '{"sub":"f7000000-0000-0000-0000-000000000000","role":"authenticated","is_anonymous":true}', true);
select throws_ok($$select public.pair_device(current_setting('t.capcode'), 'seventh')$$, 'P0001', 'too_many_devices', 'pair_device refuses a 7th device');
reset role;
select is((select count(*)::int from public.pairing_codes where code = current_setting('t.capcode')), 1, 'and the code was not consumed');

-- consume_rate: only known buckets
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select throws_ok($$select public.consume_rate('made-up-bucket', 5, interval '1 hour')$$, 'P0001', 'invalid_input', 'consume_rate refuses an unknown bucket');
select lives_ok($$select public.consume_rate('search-materials', 5, interval '1 hour')$$, 'consume_rate accepts a known bucket');
select lives_ok($$select public.consume_rate('delete-account', 3, interval '1 hour')$$, 'delete-account bucket stays allowed');
reset role;
select is((select count(*)::int from public.rate_events where bucket = 'made-up-bucket'), 0, 'no row was written for the unknown bucket');

-- ---------------------------------------------------------------------------
-- 3. Per-device rate limit on kid_state and spend_time
-- ---------------------------------------------------------------------------
delete from public.device_rate;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select lives_ok($$select public.kid_state() from generate_series(1, 120)$$, '120 kid_state calls in a window are fine');
select throws_ok($$select public.kid_state()$$, 'P0001', 'rate_limited', 'the 121st kid_state call in the window is rate limited');
select lives_ok($$select public.spend_time(1, gen_random_uuid()) from generate_series(1, 120)$$, '120 spend_time calls in a window are fine');
select throws_ok($$select public.spend_time(1, gen_random_uuid())$$, 'P0001', 'rate_limited', 'the 121st spend_time call is rate limited');
reset role;
select is((select n from public.device_rate where bucket = 'kid_state'), 120, 'the counter sits at the limit (the refused call was rolled back)');
update public.device_rate set window_start = now() - interval '2 minutes';
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select lives_ok($$select public.kid_state()$$, 'a new window starts after the old one ends');
select lives_ok($$select public.spend_time(1, gen_random_uuid())$$, 'spend_time works again in the new window');
reset role;
select is((select n from public.device_rate where bucket = 'kid_state'), 1, 'and the counter restarted at 1');
-- an unpaired caller is told not_paired and leaves no counter row
select set_config('request.jwt.claims', '{"sub":"c5000000-0000-0000-0000-000000000005","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.kid_state()$$, 'P0001', 'not_paired', 'an unpaired caller still gets not_paired');
select throws_ok($$select public.spend_time(1, gen_random_uuid())$$, 'P0001', 'not_paired', 'and not_paired from spend_time');
select throws_ok($$select * from public.device_rate$$, '42501', null, 'device_rate is closed to clients');
reset role;
select is((select count(*)::int from public.device_rate where user_id = 'c5000000-0000-0000-0000-000000000005'), 0, 'no counter row for an unpaired caller');

-- ---------------------------------------------------------------------------
-- 4. Ledger accuracy at the 24 h clamp
-- ---------------------------------------------------------------------------
update public.children set balance_seconds = 86340 where id = '11111111-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is(public.add_bonus('11111111-0000-0000-0000-000000000001', 5), 86400, 'add_bonus clamps the jar at 24 h');
reset role;
select is((select (data ->> 'minutes')::int from public.activity_events
           where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'bonus' order by id desc limit 1), 1,
          'the bonus event logs the 1 minute that really fitted, not the 5 asked');
update public.children set balance_seconds = 100 where id = '11111111-0000-0000-0000-000000000001';
insert into public.time_requests (id, child_id, minutes, reason) values
  ('77777777-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 10, 'weekend');
update public.children set balance_seconds = 86100 where id = '11111111-0000-0000-0000-000000000001';
set local role authenticated;
select is((public.decide_request('77777777-0000-0000-0000-000000000001', true, 10)::jsonb ->> 'balance_seconds')::int, 86400, 'approve clamps the jar');
reset role;
select is((select (data ->> 'minutes_granted')::int from public.activity_events
           where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'decision' order by id desc limit 1), 5,
          'the decision event logs the 5 minutes that really fitted');
select is((select granted_minutes from public.time_requests where id = '77777777-0000-0000-0000-000000000001'), 10,
          'the request row still records the 10 minutes the grown-up approved');

-- ---------------------------------------------------------------------------
-- 5. Time zones
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select throws_ok($$update public.profiles set timezone = 'posix/America/New_York' where id = 'a0000000-0000-0000-0000-000000000001'$$, 'P0001', 'invalid_timezone', 'posix/ zones are refused');
select throws_ok($$update public.profiles set timezone = 'right/UTC' where id = 'a0000000-0000-0000-0000-000000000001'$$, 'P0001', 'invalid_timezone', 'right/ zones are refused');
select throws_ok($$update public.profiles set timezone = 'Factory' where id = 'a0000000-0000-0000-0000-000000000001'$$, 'P0001', 'invalid_timezone', 'Factory is refused');
select lives_ok($$update public.profiles set timezone = 'Europe/Paris' where id = 'a0000000-0000-0000-0000-000000000001'$$, 'a normal IANA zone is fine');
reset role;

-- ---------------------------------------------------------------------------
-- 6. Re-pairing leaves a trail for the family the device left
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select set_config('t.zcode', (public.create_pairing_code('11111111-0000-0000-0000-000000000002')::jsonb ->> 'code'), true);
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
select is(public.pair_device(current_setting('t.zcode'), 'moved'), '11111111-0000-0000-0000-000000000002'::uuid, 'the device moves to the other family');
reset role;
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and kind = 'device_unlinked'), 1,
          'the old family got a device_unlinked event');
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000002' and kind = 'device_linked'), 1,
          'the new family got a device_linked event');
select is((select child_id from public.devices where user_id = 'c0000000-0000-0000-0000-000000000003'), '11111111-0000-0000-0000-000000000002'::uuid,
          'and the device row points at the new child');
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select set_config('t.zcode2', (public.create_pairing_code('11111111-0000-0000-0000-000000000002')::jsonb ->> 'code'), true);
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
select is(public.pair_device(current_setting('t.zcode2'), 'renamed'), '11111111-0000-0000-0000-000000000002'::uuid, 're-pairing to the same family works');
reset role;
select is((select count(*)::int from public.activity_events where child_id = '11111111-0000-0000-0000-000000000002' and kind = 'device_unlinked'), 0,
          'and is not logged as an unlink');

-- ---------------------------------------------------------------------------
-- 7. Indexes, privileges, purge
-- ---------------------------------------------------------------------------
select is((select count(*)::int from pg_indexes where schemaname = 'public' and indexname = any (array[
  'quest_tokens_expires_idx', 'quest_tokens_lesson_idx', 'pair_attempts_at_idx', 'rate_events_at_idx', 'pairing_codes_expires_idx',
  'spend_batches_child_idx', 'quest_log_lesson_idx', 'quest_log_passed_idx', 'time_requests_decided_by_idx',
  'pairing_codes_created_by_idx', 'class_members_added_by_idx', 'assignments_assigned_by_idx',
  'activity_events_at_brin', 'quest_log_created_brin'])), 14, 'the cleanup and foreign-key indexes exist');
select is((select count(*)::int
           from pg_constraint c
           where c.contype = 'f' and c.connamespace = 'public'::regnamespace
             and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])), 0,
          'every foreign key in public has a covering index');
select ok(not has_function_privilege('authenticated', 'public.device_hit(text, int, interval)', 'execute')
      and not has_function_privilege('authenticated', 'public.kid_state_core()', 'execute')
      and not has_function_privilege('authenticated', 'public.spend_time_core(int, uuid, text, text, timestamptz)', 'execute')
      and not has_function_privilege('authenticated', 'public.purge_expired()', 'execute')
      and not has_function_privilege('authenticated', 'public.enforce_children_cap()', 'execute'), 'new internals are not callable by clients');
select ok(has_function_privilege('authenticated', 'public.kid_state()', 'execute')
      and has_function_privilege('authenticated', 'public.spend_time(int, uuid, text, text, timestamptz)', 'execute')
      and not has_function_privilege('anon', 'public.kid_state()', 'execute')
      and not has_function_privilege('anon', 'public.spend_time(int, uuid, text, text, timestamptz)', 'execute'), 'kid_state / spend_time keep their grants');

insert into public.pair_attempts (user_id, at) values ('c5000000-0000-0000-0000-000000000005', now() - interval '3 days');
insert into public.rate_events (user_id, bucket, at) values ('a0000000-0000-0000-0000-000000000001', 'search-materials', now() - interval '3 days');
insert into public.quest_tokens (child_id, subject, expected_total, expires_at)
  values ('11111111-0000-0000-0000-000000000001', 'math', 5, now() - interval '3 days');
insert into public.activity_events (child_id, at, kind, actor, data)
  values ('11111111-0000-0000-0000-000000000001', now() - interval '200 days', 'bonus', 'parent', '{"minutes":1}');
select lives_ok($$select public.purge_expired()$$, 'purge_expired runs');
select is((select count(*)::int from public.pair_attempts where at < now() - interval '1 day'), 0, 'old pair attempts are purged');
select is((select count(*)::int from public.rate_events where at < now() - interval '1 day'), 0, 'old rate events are purged');
select is((select count(*)::int from public.quest_tokens where expires_at < now() - interval '1 day'), 0, 'expired quest tokens are purged');
select is((select count(*)::int from public.activity_events where at < now() - interval '120 days'), 0, 'events past retention are purged');
select ok((select count(*) from public.activity_events where child_id = '11111111-0000-0000-0000-000000000001' and at > now() - interval '1 day') > 0,
          'recent events are untouched');

select * from finish();
rollback;
