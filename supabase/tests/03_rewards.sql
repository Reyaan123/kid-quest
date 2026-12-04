begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

-- A: parent, K: paired kid device (default settings: 10 min/quest, 5 questions, 60 min/day, pass mark 4),
-- K2: a device paired to A's second child.
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-rw-a@example.test', false),
  ('b0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-rw-b@example.test', false),
  ('c0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c4000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true);
insert into public.children (id, owner_id, nickname) values
  ('11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Milo'),
  ('11111111-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Nia');
insert into public.devices (user_id, child_id, label) values
  ('c0000000-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000001', 'Tablet'),
  ('c4000000-0000-0000-0000-000000000004', '11111111-0000-0000-0000-000000000002', 'Tablet');

-- Lessons: L1 published+assigned (8 questions), L2 published+assigned (2 questions),
-- L3 published but unassigned, L4 draft+assigned.
insert into public.lessons (id, author_id, title, text, questions, status)
select l.id, 'a0000000-0000-0000-0000-000000000001', l.title, 'text',
       (select jsonb_agg(jsonb_build_object('prompt', 'Q' || g, 'choices', jsonb_build_array('a', 'b'), 'answer', 'a'))
          from generate_series(1, l.n) g), l.status
from (values
  ('33333333-0000-0000-0000-000000000001'::uuid, 'Big', 8, 'published'),
  ('33333333-0000-0000-0000-000000000002'::uuid, 'Small', 2, 'published'),
  ('33333333-0000-0000-0000-000000000003'::uuid, 'Unassigned', 5, 'published'),
  ('33333333-0000-0000-0000-000000000004'::uuid, 'Draft', 5, 'draft')) as l(id, title, n, status);
insert into public.assignments (lesson_id, child_id, assigned_by) values
  ('33333333-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001'),
  ('33333333-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001'),
  ('33333333-0000-0000-0000-000000000004', '11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001');

-- Test helpers (rolled back with the transaction). They call the real RPCs as the current JWT user.
create function public.t_start(p_subject text, p_lesson uuid default null) returns uuid
language plpgsql security definer set search_path = public
as $$
declare q uuid;
begin
  q := (public.start_quest(p_subject, p_lesson) ->> 'quest_id')::uuid;
  update public.quest_tokens set started_at = now() - interval '5 minutes' where id = q;
  return q;
end $$;
create function public.t_quest(p_subject text, p_correct int, p_lesson uuid default null) returns json
language sql security definer set search_path = public
as $$ select public.award_quest(public.t_start(p_subject, p_lesson), p_correct) $$;

select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;

-- start_quest
select is((public.start_quest('math') ->> 'total')::int, 5, 'start_quest uses questionsPerQuest as the total');
select isnt((public.start_quest('math') ->> 'quest_id')::uuid, null::uuid, 'start_quest returns a quest id');
select throws_ok($$select public.start_quest('bogus')$$, 'P0001', 'invalid_input', 'unknown subject is rejected');
select throws_ok($$select public.start_quest('lesson')$$, 'P0001', 'invalid_input', 'lesson quest needs a lesson id');
select throws_ok($$select public.start_quest('lesson', '33333333-0000-0000-0000-000000000003')$$, 'P0001', 'not_assigned', 'unassigned lesson is rejected');
select throws_ok($$select public.start_quest('lesson', '33333333-0000-0000-0000-000000000004')$$, 'P0001', 'not_assigned', 'draft lesson is rejected');
select is((public.start_quest('lesson', '33333333-0000-0000-0000-000000000001') ->> 'total')::int, 5, 'lesson total is capped at questionsPerQuest');
select is((public.start_quest('lesson', '33333333-0000-0000-0000-000000000002') ->> 'total')::int, 2, 'lesson total is capped by the number of questions');

-- award_quest math (tokens are backdated by the helper so they are not "too fast")
select set_config('t.r', public.t_quest('math', 5)::text, true);
select is(current_setting('t.r')::jsonb - 'streak_days' - 'earned_today_seconds',
          '{"passed":true,"stars":3,"seconds_awarded":600,"capped":false,"balance_seconds":600}'::jsonb,
          '5/5 passes: 3 stars, 10 minutes');
select set_config('t.r', public.t_quest('math', 4)::text, true);
select is(current_setting('t.r')::jsonb - 'streak_days' - 'earned_today_seconds',
          '{"passed":true,"stars":2,"seconds_awarded":600,"capped":false,"balance_seconds":1200}'::jsonb,
          '4/5 passes (pass mark 4): 2 stars');
select set_config('t.r', public.t_quest('math', 3)::text, true);
select is(current_setting('t.r')::jsonb - 'streak_days' - 'earned_today_seconds',
          '{"passed":false,"stars":1,"seconds_awarded":0,"capped":false,"balance_seconds":1200}'::jsonb,
          '3/5 fails: 1 star, no time');
select set_config('t.r', public.t_quest('math', 2)::text, true);
select is(current_setting('t.r')::jsonb - 'streak_days' - 'earned_today_seconds',
          '{"passed":false,"stars":0,"seconds_awarded":0,"capped":false,"balance_seconds":1200}'::jsonb,
          '2/5 fails: 0 stars');

-- Pass mark is capped by the quest's question count (3 questions, pass mark 4)
reset role;
update public.children set settings = settings || '{"questionsPerQuest":3}' where id = '11111111-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.r', public.t_quest('reading', 3)::text, true);
select is(current_setting('t.r')::jsonb - 'streak_days' - 'earned_today_seconds',
          '{"passed":true,"stars":3,"seconds_awarded":600,"capped":false,"balance_seconds":1800}'::jsonb,
          'pass mark is capped by the number of questions (3/3 passes)');
select is((select stars from public.children), 9, 'stars add up (3+2+1+0+3)');
select is((select quests_done from public.children), 3, 'only passed quests count as done');
select is((select earned_seconds from public.children), 1800, 'daily ledger tracks earned seconds');
select is((select count(*)::int from public.quest_log), 0, 'a kid device cannot read the quest log');

reset role;
update public.children set settings = settings || '{"questionsPerQuest":5}' where id = '11111111-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;

-- Validation and token rules
select set_config('t.q', public.t_start('math')::text, true);
select throws_ok($$select public.award_quest(current_setting('t.q')::uuid, 6)$$, 'P0001', 'invalid_input', 'correct cannot exceed the quest total');
select throws_ok($$select public.award_quest(current_setting('t.q')::uuid, -1)$$, 'P0001', 'invalid_input', 'correct cannot be negative');
select throws_ok($$select public.award_quest(gen_random_uuid(), 3)$$, 'P0001', 'invalid_quest', 'unknown quest id is rejected');
select set_config('t.fast', (public.start_quest('math') ->> 'quest_id'), true);
select throws_ok($$select public.award_quest(current_setting('t.fast')::uuid, 5)$$, 'P0001', 'too_fast', 'a quest finished in no time is too fast');

-- A token that belongs to another child is rejected
reset role;
select set_config('request.jwt.claims', '{"sub":"c4000000-0000-0000-0000-000000000004","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.award_quest(current_setting('t.q')::uuid, 5)$$, 'P0001', 'invalid_quest', 'another child''s token is rejected');

-- Idempotent replay: same result, awarded once
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.balance', (select balance_seconds::text from public.children), true);
select set_config('t.q', public.t_start('math')::text, true);
select set_config('t.r1', public.award_quest(current_setting('t.q')::uuid, 5)::text, true);
select set_config('t.r2', public.award_quest(current_setting('t.q')::uuid, 0)::text, true);
select is(current_setting('t.r2')::jsonb, current_setting('t.r1')::jsonb, 'replaying a token returns the stored result');
select is((select balance_seconds from public.children), current_setting('t.balance')::int + 600, 'the replayed token is awarded only once');
reset role;
select is((select count(*)::int from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001' and subject = 'math'), 5,
          'one quest_log row per token (5 math quests so far)');

-- Expired tokens
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.q', public.t_start('math')::text, true);
reset role;
update public.quest_tokens set expires_at = now() - interval '1 minute' where id = current_setting('t.q')::uuid;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.award_quest(current_setting('t.q')::uuid, 5)$$, 'P0001', 'quest_expired', 'an expired token is rejected');

-- Lesson quests: total enforced, lesson recorded from the token
select set_config('t.q', public.t_start('lesson', '33333333-0000-0000-0000-000000000002')::text, true);
select throws_ok($$select public.award_quest(current_setting('t.q')::uuid, 3)$$, 'P0001', 'invalid_input', 'correct cannot exceed the lesson quest total (2)');
select is((public.award_quest(current_setting('t.q')::uuid, 2) ->> 'passed')::boolean, true, '2/2 on a 2-question lesson passes (pass mark capped)');
reset role;
select is((select lesson_id from public.quest_log where subject = 'lesson' limit 1), '33333333-0000-0000-0000-000000000002'::uuid,
          'quest log links the lesson from the token');
select is((select total from public.quest_log where subject = 'lesson' limit 1), 2, 'quest log stores the token total');

-- Daily cap (5 minutes a day, 10 minutes a quest)
update public.children set settings = settings || '{"dailyMaxMinutes":5}', balance_seconds = 0, earned_date = null, earned_seconds = 0
  where id = '11111111-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.r', public.t_quest('math', 5)::text, true);
select is(current_setting('t.r')::jsonb - 'streak_days' - 'earned_today_seconds',
          '{"passed":true,"stars":3,"seconds_awarded":300,"capped":true,"balance_seconds":300}'::jsonb,
          'reward is cut to the remaining daily allowance');
select set_config('t.r', public.t_quest('math', 5)::text, true);
select is(current_setting('t.r')::jsonb - 'streak_days' - 'earned_today_seconds',
          '{"passed":true,"stars":3,"seconds_awarded":0,"capped":true,"balance_seconds":300}'::jsonb,
          'once the cap is hit a pass earns no more time');
select set_config('t.r', public.t_quest('math', 1)::text, true);
select is(current_setting('t.r')::jsonb - 'streak_days' - 'earned_today_seconds',
          '{"passed":false,"stars":0,"seconds_awarded":0,"capped":false,"balance_seconds":300}'::jsonb,
          'a failed quest is not "capped"');

-- A new family-local day resets the ledger
reset role;
select set_config('t.today', public.family_day('11111111-0000-0000-0000-000000000001')::text, true);
update public.children set earned_date = current_setting('t.today')::date - 1, earned_seconds = 300
  where id = '11111111-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.r', public.t_quest('math', 5)::text, true);
select is(current_setting('t.r')::jsonb - 'streak_days' - 'earned_today_seconds',
          '{"passed":true,"stars":3,"seconds_awarded":300,"capped":true,"balance_seconds":600}'::jsonb,
          'yesterday''s earnings do not count today');
select is((select earned_date from public.children), current_setting('t.today')::date, 'ledger date moves to the family-local today');

-- A locked child can still earn (locked only blocks spending, which the app enforces)
reset role;
update public.children set locked = true, balance_seconds = 0, earned_date = null, earned_seconds = 0,
  settings = settings || '{"dailyMaxMinutes":60}' where id = '11111111-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is((public.t_quest('math', 5)::jsonb ->> 'seconds_awarded')::int, 600, 'locked child still earns time');

-- spend_time with idempotency batches
reset role;
update public.children set locked = false, balance_seconds = 600 where id = '11111111-0000-0000-0000-000000000001';
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is(public.spend_time(100, '00000000-0000-0000-0000-0000000000a1'), 500, 'spend_time subtracts seconds');
select is(public.spend_time(100, '00000000-0000-0000-0000-0000000000a1'), 500, 'replaying a batch id does not subtract again');
select is(public.spend_time(1000, '00000000-0000-0000-0000-0000000000a2'), 380, 'spend_time caps each call at 120 seconds');
select is(public.spend_time(-30, '00000000-0000-0000-0000-0000000000a3'), 380, 'negative spend is ignored');
select throws_ok($$select public.spend_time(5, null)$$, 'P0001', 'invalid_input', 'a batch id is required');
reset role;
update public.children set balance_seconds = 50 where id = '11111111-0000-0000-0000-000000000001';
update public.spend_batches set created_at = now() - interval '15 days' where batch_id = '00000000-0000-0000-0000-0000000000a1';
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is(public.spend_time(100, '00000000-0000-0000-0000-0000000000a4'), 0, 'balance floors at zero');
reset role;
select public.purge_expired();
select is((select count(*)::int from public.spend_batches where batch_id = '00000000-0000-0000-0000-0000000000a1'), 0,
          'batches older than fourteen days are purged by the scheduled sweep');
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select * from public.quest_tokens$$, '42501', null, 'quest_tokens is closed to clients');
select throws_ok($$select * from public.spend_batches$$, '42501', null, 'spend_batches is closed to clients');

-- add_bonus (owner only)
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is(public.add_bonus('11111111-0000-0000-0000-000000000001', 5), 300, 'owner adds bonus minutes');
select throws_ok($$select public.add_bonus('11111111-0000-0000-0000-000000000001', 121)$$, 'P0001', 'invalid_input', 'bonus is limited to 120 minutes');
select throws_ok($$select public.add_bonus('11111111-0000-0000-0000-000000000001', 0)$$, 'P0001', 'invalid_input', 'bonus must be positive');
select ok((select count(*)::int from public.quest_log) > 0, 'the owner can read the quest log');

-- Rate limit: 30 quests an hour (a stored result can still be replayed)
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.q', public.t_start('math')::text, true);
reset role;
insert into public.quest_log (child_id, subject, correct, total, seconds_awarded)
  select '11111111-0000-0000-0000-000000000001', 'math', 5, 5, 0 from generate_series(1, 30);
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.award_quest(current_setting('t.q')::uuid, 5)$$, 'P0001', 'rate_limited', 'more than 30 quests an hour is refused');

-- start_quest rate limit: 60 tokens an hour
reset role;
insert into public.quest_tokens (child_id, subject, expected_total)
  select '11111111-0000-0000-0000-000000000001', 'math', 5 from generate_series(1, 60);
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.start_quest('math')$$, 'P0001', 'rate_limited', 'more than 60 quest starts an hour is refused');

select * from finish();
rollback;
