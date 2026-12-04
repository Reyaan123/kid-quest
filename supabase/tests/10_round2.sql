begin;
create extension if not exists pgtap with schema extensions;
select plan(164);

-- Round 2 (docs/overhaul/API.md section 15): detail by role, requests-only limits, member roles, one open set,
-- late play judged when it happened, jar events, push, anonymous clean-up, privileges.
--
-- Cast: A (Alex) owns Maya and Theo. B owns Zoe. F (Fiona) full member of A, R (Grandma) requests-only member of A,
-- N (Nora) joins by invite, X outsider. D device of Maya, D2 device of Theo.
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('a2000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-r2-a@example.test', false),
  ('b2000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-r2-b@example.test', false),
  ('f2000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-r2-f@example.test', false),
  ('e2000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-r2-r@example.test', false),
  ('e3000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-r2-n@example.test', false),
  ('e4000000-0000-0000-0000-0000000000e4', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-r2-x@example.test', false),
  ('c2000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c3000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true);
update public.profiles set display_name = 'Alex' where id = 'a2000000-0000-0000-0000-000000000001';
update public.profiles set display_name = 'Fiona' where id = 'f2000000-0000-0000-0000-0000000000f1';
update public.profiles set display_name = 'Grandma' where id = 'e2000000-0000-0000-0000-0000000000e2';
update public.profiles set display_name = 'Nora' where id = 'e3000000-0000-0000-0000-0000000000e3';
insert into public.children (id, owner_id, nickname, created_at) values
  ('22222222-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'Maya', '2020-01-01'),
  ('22222222-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000001', 'Theo', '2020-01-02'),
  ('22222222-0000-0000-0000-000000000003', 'b2000000-0000-0000-0000-000000000002', 'Zoe', '2020-01-01');
insert into public.devices (user_id, child_id, label, paired_at) values
  ('c2000000-0000-0000-0000-0000000000c2', '22222222-0000-0000-0000-000000000001', 'Maya iPad', now() - interval '30 days'),
  ('c3000000-0000-0000-0000-0000000000c3', '22222222-0000-0000-0000-000000000002', 'Theo tablet', now() - interval '30 days');
insert into public.family_members (owner_id, member_id, role) values
  ('a2000000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-0000000000f1', 'full'),
  ('a2000000-0000-0000-0000-000000000001', 'e2000000-0000-0000-0000-0000000000e2', 'requests');

-- Helpers (rolled back with the transaction).
create function public.t_tz_for_hour(p_hour int) returns text
language plpgsql stable
as $$
declare h int := ((p_hour - extract(hour from now() at time zone 'utc')::int + 36) % 24) - 12;
begin
  return case when h = 0 then 'UTC' when h > 0 then 'Etc/GMT-' || h else 'Etc/GMT+' || (-h) end;
end $$;
-- The family zone in which it is now 12:xx, so "three days ago" is also 12:xx and "13 hours ago" is 23:xx.
update public.profiles set timezone = public.t_tz_for_hour(12) where id = 'a2000000-0000-0000-0000-000000000001';
create function public.t_today() returns date
language sql stable as $$ select (now() at time zone public.t_tz_for_hour(12))::date $$;
create function public.t_as(p_uid text, p_anon boolean default false) returns void
language sql
as $$ select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated', 'is_anonymous', p_anon)::text, true) $$;
create function public.t_err(p_sql text) returns text
language plpgsql
as $$
declare m text;
begin
  execute p_sql;
  return 'no error';
exception when others then
  get stacked diagnostics m = message_text;
  return m;
end $$;
create function public.t_start(p_subject text) returns uuid
language plpgsql
as $$
declare q uuid;
begin
  q := (public.start_quest(p_subject) ->> 'quest_id')::uuid;
  update public.quest_tokens set started_at = now() - interval '5 minutes' where id = q;
  return q;
end $$;
create function public.t_pending(p_child uuid, p_minutes int, p_age interval) returns uuid
language sql
as $$
  insert into public.time_requests (child_id, minutes, reason, created_at, expires_at)
  values (p_child, p_minutes, 'finish_game', clock_timestamp() - p_age, clock_timestamp() - p_age + interval '10 minutes') returning id
$$;
create function public.t_detail() returns jsonb
language sql immutable
as $$ select jsonb_agg(jsonb_build_object('s', 'math.add10', 'ok', true, 'q', g || ' + 1 = ?', 'a', (g + 1)::text, 'c', (g + 1)::text))
      from generate_series(1, 5) g $$;
create function public.t_feed_practice(p_child uuid) returns jsonb
language sql
as $$ select e -> 'data' from jsonb_array_elements(public.activity_feed(p_child)::jsonb) e where e ->> 'kind' = 'practice' limit 1 $$;
-- Maya's device last reported play this long ago (it was offline since).
create function public.t_offline(p_since interval) returns void
language sql
as $$ update public.devices set last_spend_at = now() - p_since where user_id = 'c2000000-0000-0000-0000-0000000000c2' $$;
create function public.t_jar_events() returns jsonb
language sql
as $$ select public.kid_state()::jsonb -> 'jar_events' $$;

-- ===========================================================================
-- 1. Feature detection
-- ===========================================================================
select public.t_as('a2000000-0000-0000-0000-000000000001');
select ok(public.server_features()::jsonb -> 'features' @> '["detail_by_role","requests_limits","member_roles","one_open_quest","late_play_v2","jar_events","push"]'::jsonb,
          'server_features lists the seven round-2 flags');
select ok(public.server_features()::jsonb -> 'features' @> '["auto_answer","family_members","export_family"]'::jsonb, 'and still the family-2 flags');
select ok((public.server_features()::jsonb ->> 'vapid_public_key') ~ '^B[A-Za-z0-9_-]{86}$', 'server_features returns the public VAPID key (base64url P-256 point)');
select ok((select bool_and(r -> 'features' @> '["push","jar_events"]'::jsonb) from jsonb_array_elements(public.today_overview()::jsonb) r),
          'every today_overview row carries the new flags');

-- ===========================================================================
-- 2. detail_by_role: practice details stay with full access (critic probe)
-- ===========================================================================
select public.t_as('c2000000-0000-0000-0000-0000000000c2', true);
select ok((public.award_quest(public.t_start('math'), 5, public.t_detail())::jsonb ->> 'passed')::boolean, 'Maya passes a set with per-question detail');
select public.t_as('e2000000-0000-0000-0000-0000000000e2');
select is(public.t_feed_practice('22222222-0000-0000-0000-000000000001') ? 'detail', false, 'a requests-only member gets no detail from activity_feed(child)');
select is((select e -> 'data' ? 'detail' from jsonb_array_elements(public.activity_feed(null)::jsonb) e where e ->> 'kind' = 'practice' limit 1), false,
          'nor from activity_feed(null)');
select is((select x -> 'data' ? 'detail' from jsonb_array_elements(public.today_overview()::jsonb) r, jsonb_array_elements(r -> 'recent') x
            where x ->> 'kind' = 'practice' limit 1), false, 'nor from today_overview().recent');
select is((public.t_feed_practice('22222222-0000-0000-0000-000000000001') ->> 'correct')::int, 5, 'the practice summary itself is still there');
select public.t_as('a2000000-0000-0000-0000-000000000001');
select is(jsonb_array_length(public.t_feed_practice('22222222-0000-0000-0000-000000000001') -> 'detail'), 5, 'the owner still sees the detail');
select is((select x -> 'data' -> 'detail' -> 0 ->> 'q' from jsonb_array_elements(public.today_overview()::jsonb) r, jsonb_array_elements(r -> 'recent') x
            where x ->> 'kind' = 'practice' limit 1), '1 + 1 = ?', 'and in today_overview().recent');
select public.t_as('f2000000-0000-0000-0000-0000000000f1');
select is(jsonb_array_length(public.t_feed_practice('22222222-0000-0000-0000-000000000001') -> 'detail'), 5, 'a full member still sees the detail');

-- ===========================================================================
-- 3. requests_limits: gift cap, pause owner (critic probes)
-- ===========================================================================
update public.children set balance_seconds = 0 where id in ('22222222-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000002');
select public.t_as('e2000000-0000-0000-0000-0000000000e2');
select is(public.add_bonus('22222222-0000-0000-0000-000000000001', 20), 1200, 'a requests-only member can give 20 minutes');
select is(public.t_err($$select public.add_bonus('22222222-0000-0000-0000-000000000001', 15)$$), 'bonus_limit', '20 + 15 is over the 30-minute daily cap: bonus_limit');
select is((select balance_seconds from public.children where id = '22222222-0000-0000-0000-000000000001'), 1200, 'and nothing was added');
select is(public.add_bonus('22222222-0000-0000-0000-000000000001', 10), 1800, 'exactly 30 in a day is allowed');
select is(public.t_err($$select public.add_bonus('22222222-0000-0000-0000-000000000001', 1)$$), 'bonus_limit', 'one more minute is not');
select is(public.add_bonus('22222222-0000-0000-0000-000000000002', 1), 60, 'the cap is per child');
select is(public.t_err($$select public.add_bonus('22222222-0000-0000-0000-000000000001', 0)$$), 'invalid_input', 'bad minutes are still invalid_input first');
select public.t_as('a2000000-0000-0000-0000-000000000001');
select is(public.add_bonus('22222222-0000-0000-0000-000000000001', 120), 9000, 'the owner has no daily gift cap');
select public.t_as('f2000000-0000-0000-0000-0000000000f1');
select is(public.add_bonus('22222222-0000-0000-0000-000000000001', 60), 12600, 'nor does a full member');

-- pauses
select public.t_as('a2000000-0000-0000-0000-000000000001');
select lives_ok($$select public.set_pause('22222222-0000-0000-0000-000000000001', 'indefinite')$$, 'the owner pauses indefinitely');
select is((select locked_by from public.children where id = '22222222-0000-0000-0000-000000000001'), 'a2000000-0000-0000-0000-000000000001'::uuid, 'the pause records its owner');
select is((public.set_pause('22222222-0000-0000-0000-000000000001', 'indefinite')::jsonb ?| array['locked_by', 'locked_at', 'rolled_trim_seconds']), false,
          'set_pause does not return the internal columns');
select public.t_as('e2000000-0000-0000-0000-0000000000e2');
select is(public.t_err($$select public.set_pause('22222222-0000-0000-0000-000000000001', 'off')$$), 'not_allowed', 'a requests-only member cannot lift the owner''s pause');
select is((select locked from public.children where id = '22222222-0000-0000-0000-000000000001'), true, 'play stays paused');
select is(public.t_err($$select public.set_pause('22222222-0000-0000-0000-000000000001', 'hour')$$), 'not_allowed', 'nor shorten it to an hour');
select lives_ok($$select public.set_pause('22222222-0000-0000-0000-000000000001', 'indefinite')$$, 'but may confirm it (same end)');
select is((select locked_by from public.children where id = '22222222-0000-0000-0000-000000000001'), 'a2000000-0000-0000-0000-000000000001'::uuid, 'and the owner keeps the pause');
select is(public.t_err($$select public.set_pause('22222222-0000-0000-0000-000000000001', 'off')$$), 'not_allowed', 'so it still cannot be lifted by the member');
select public.t_as('a2000000-0000-0000-0000-000000000001');
select lives_ok($$select public.set_pause('22222222-0000-0000-0000-000000000001', 'hour')$$, 'the owner pauses for an hour');
select public.t_as('e2000000-0000-0000-0000-0000000000e2');
select lives_ok($$select public.set_pause('22222222-0000-0000-0000-000000000001', 'tomorrow')$$, 'a member may extend it until tomorrow');
select is((select locked_by from public.children where id = '22222222-0000-0000-0000-000000000001'), 'a2000000-0000-0000-0000-000000000001'::uuid, 'an extended pause keeps its owner');
select public.t_as('f2000000-0000-0000-0000-0000000000f1');
select lives_ok($$select public.set_pause('22222222-0000-0000-0000-000000000001', 'off')$$, 'a full member can lift the owner''s pause');
select is((select (locked, locked_by, locked_at)::text from public.children where id = '22222222-0000-0000-0000-000000000001'), '(f,,)', 'lifting clears the owner and time');
select public.t_as('e2000000-0000-0000-0000-0000000000e2');
select lives_ok($$select public.set_pause('22222222-0000-0000-0000-000000000001', 'hour')$$, 'a requests-only member may pause when nothing is in force');
select lives_ok($$select public.set_pause('22222222-0000-0000-0000-000000000001', 'off')$$, 'and lift their own pause');
select public.t_as('a2000000-0000-0000-0000-000000000001');
select public.set_pause('22222222-0000-0000-0000-000000000001', 'hour');
update public.children set locked_until = now() - interval '1 minute' where id = '22222222-0000-0000-0000-000000000001';
select public.t_as('e2000000-0000-0000-0000-0000000000e2');
select lives_ok($$select public.set_pause('22222222-0000-0000-0000-000000000001', 'off')$$, 'a pause that already ran out is not in force');
select public.t_as('a2000000-0000-0000-0000-000000000001');
select public.set_pause('22222222-0000-0000-0000-000000000001', 'hour');
update public.children set locked_until = now() - interval '1 minute' where id = '22222222-0000-0000-0000-000000000001';
select public.today_overview();
select is((select (locked, locked_by)::text from public.children where id = '22222222-0000-0000-0000-000000000001'), '(f,)', 'the lazy pause end clears the owner too');

-- ===========================================================================
-- 4. member_roles (critic probes: role not changed on rejoin; member_removed logged and codes revoked)
-- ===========================================================================
select public.t_as('a2000000-0000-0000-0000-000000000001');
select ok(public.t_err($$select public.create_invite()$$) like '%does not exist%', 'create_invite needs a role (no default)');
select set_config('t.c1', public.create_invite('full')::jsonb ->> 'code', true);
select public.t_as('e2000000-0000-0000-0000-0000000000e2');
select is(public.t_err(format('select public.accept_invite(%L)', current_setting('t.c1'))), 'already_member', 'an existing member is told already_member');
select is((select role from public.family_members where member_id = 'e2000000-0000-0000-0000-0000000000e2'), 'requests', 'and the full-access code did not upgrade them');
select is((select count(*)::int from public.invite_codes where code = current_setting('t.c1')), 1, 'the code was not used up');
select is((select count(*)::int from public.pair_attempts where user_id = 'e2000000-0000-0000-0000-0000000000e2'), 0, 'and it was not counted as a failure');
select public.t_as('e3000000-0000-0000-0000-0000000000e3');
select is(public.accept_invite(current_setting('t.c1'))::jsonb ->> 'role', 'full', 'a new grown-up joins with the code''s role');
select is((select count(*)::int from public.activity_events where kind = 'member_joined' and actor_id = 'e3000000-0000-0000-0000-0000000000e3'), 2,
          'member_joined is logged on each of the family''s children');
select is((select data::text from public.activity_events where kind = 'member_joined' limit 1),
          '{"name": "Nora", "role": "full", "member_id": "e3000000-0000-0000-0000-0000000000e3"}', 'with the member''s name and role');
select ok((public.create_pairing_code('22222222-0000-0000-0000-000000000001')::jsonb ->> 'code') is not null, 'the full member makes a pairing code');

select public.t_as('f2000000-0000-0000-0000-0000000000f1');
select is(public.t_err($$select public.set_member_role('a2000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-0000000000e3', 'requests')$$),
          'not_owner', 'a member cannot change roles');
select public.t_as('c2000000-0000-0000-0000-0000000000c2', true);
select is(public.t_err($$select public.set_member_role('a2000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-0000000000e3', 'requests')$$),
          'not_owner', 'a device cannot change roles');
select public.t_as('a2000000-0000-0000-0000-000000000001');
select is(public.t_err($$select public.set_member_role('b2000000-0000-0000-0000-000000000002', 'e3000000-0000-0000-0000-0000000000e3', 'requests')$$),
          'not_owner', 'p_family must be the caller''s own family');
select is(public.t_err($$select public.set_member_role('a2000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-0000000000e3', 'owner')$$),
          'invalid_input', 'an unknown role is invalid_input');
select is(public.t_err($$select public.set_member_role('a2000000-0000-0000-0000-000000000001', 'e4000000-0000-0000-0000-0000000000e4', 'full')$$),
          'not_found', 'a non-member is not_found');
select lives_ok($$select public.set_member_role('a2000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-0000000000e3', 'requests')$$,
                'the owner changes Nora to requests-only');
select is((select role from public.family_members where member_id = 'e3000000-0000-0000-0000-0000000000e3'), 'requests', 'the role changed');
select is((select data ->> 'from' || '>' || (data ->> 'role') from public.activity_events where kind = 'role_changed' limit 1), 'full>requests',
          'role_changed records from and to');
select is((select count(*)::int from public.pairing_codes where created_by = 'e3000000-0000-0000-0000-0000000000e3'), 0,
          'losing full access revokes the member''s pairing codes');
select public.set_member_role('a2000000-0000-0000-0000-000000000001', 'e3000000-0000-0000-0000-0000000000e3', 'requests');
select is((select count(*)::int from public.activity_events where kind = 'role_changed'), 2, 'setting the same role again logs nothing');

select public.t_as('f2000000-0000-0000-0000-0000000000f1');
select ok((public.create_pairing_code('22222222-0000-0000-0000-000000000002')::jsonb ->> 'code') is not null, 'Fiona makes a pairing code');
select public.t_as('a2000000-0000-0000-0000-000000000001');
select lives_ok($$select public.remove_member('f2000000-0000-0000-0000-0000000000f1')$$, 'the owner removes Fiona');
select is((select count(*)::int from public.activity_events where kind = 'member_removed'), 2, 'member_removed is logged on each child');
select is((select (actor, actor_id::text, data ->> 'name', data ->> 'role')::text from public.activity_events where kind = 'member_removed' limit 1),
          '(parent,a2000000-0000-0000-0000-000000000001,Fiona,full)', 'with the owner as actor and the removed member''s name');
select is((select count(*)::int from public.pairing_codes where created_by = 'f2000000-0000-0000-0000-0000000000f1'), 0, 'and her live pairing codes are revoked');
select is((select count(*)::int from jsonb_array_elements(public.activity_feed('22222222-0000-0000-0000-000000000001')::jsonb) e
            where e ->> 'kind' = 'member_removed' and e ->> 'actor_name' = 'Alex'), 1, 'the feed names who removed her');
select public.t_as('f2000000-0000-0000-0000-0000000000f1');
select is(public.today_overview()::jsonb, '[]'::jsonb, 'a removed member sees no children');
select public.t_as('e3000000-0000-0000-0000-0000000000e3');
select lives_ok($$select public.leave_family('a2000000-0000-0000-0000-000000000001')$$, 'Nora leaves');
select is((select (actor_id::text, data ->> 'name')::text from public.activity_events where kind = 'member_left' limit 1),
          '(e3000000-0000-0000-0000-0000000000e3,Nora)', 'member_left is logged with the member as actor');
select ok(not has_function_privilege('anon', 'public.set_member_role(uuid, uuid, text)', 'execute')
          and has_function_privilege('authenticated', 'public.set_member_role(uuid, uuid, text)', 'execute'), 'set_member_role is for signed-in users only');

-- ===========================================================================
-- 5. one_open_quest (critic probe: two tabs, one answer key)
-- ===========================================================================
select public.t_as('c2000000-0000-0000-0000-0000000000c2', true);
select set_config('t.q1', public.t_start('spelling')::text, true);
select set_config('t.q2', public.t_start('spelling')::text, true);
select ok((select voided_at is not null from public.quest_tokens where id = current_setting('t.q1')::uuid), 'a second start voids the first token');
select is(public.t_err(format('select public.award_quest(%L, 5)', current_setting('t.q1'))), 'quest_replaced', 'awarding the first tab is quest_replaced');
select ok((public.award_quest(current_setting('t.q2')::uuid, 5)::jsonb ->> 'passed')::boolean, 'the newer set still earns');
select is(public.t_err(format('select public.award_quest(%L, 5)', current_setting('t.q1'))), 'quest_replaced', 'the voided one stays replaced');
select set_config('t.q3', public.t_start('math')::text, true);
select is((public.award_quest(current_setting('t.q2')::uuid, 5)::jsonb ->> 'passed'), 'true', 'an awarded token still replays after a new start');
select ok((select voided_at is null from public.quest_tokens where id = current_setting('t.q2')::uuid), 'and was not voided');
select is(public.t_err(format('select public.award_quest(%L, 5)', 'ffffffff-0000-0000-0000-000000000000')), 'invalid_quest', 'unknown tokens are still invalid_quest');
update public.quest_tokens set expires_at = now() - interval '1 minute' where id = current_setting('t.q1')::uuid;
select is(public.t_err(format('select public.award_quest(%L, 5)', current_setting('t.q1'))), 'quest_replaced', 'quest_replaced is checked before quest_expired');
select public.t_as('a2000000-0000-0000-0000-000000000001');
update public.quest_tokens set result = '{}'::jsonb where id = current_setting('t.q3')::uuid;
select is((select r ->> 'status' from jsonb_array_elements(public.today_overview()::jsonb) r where r -> 'child' ->> 'nickname' = 'Maya') = 'practising', false,
          'Today does not show "practising" for voided or finished sets');

-- ===========================================================================
-- 6. late_play_v2 (critic probes: p_at judged at the time of play)
-- ===========================================================================
update public.children set schedule = '{"v":1,"enabled":true,"schoolDays":[],"school":{"playFrom":"15:00","playUntil":"19:30","bedtime":"20:00"},"free":{"playFrom":"08:00","playUntil":"19:30","bedtime":"20:30"},"wake":"07:00"}'::jsonb,
  balance_seconds = 3000, locked = false, locked_until = null where id = '22222222-0000-0000-0000-000000000001';
delete from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and kind = 'play';
select public.t_as('c2000000-0000-0000-0000-0000000000c2', true);
select is(public.spend_time(120, '9c000000-0000-4000-8000-000000000001', 'game', 'pairs', now() - interval '3 days'), 2880, 'a batch from 3 days ago is charged');
select ok((select abs(extract(epoch from (ended_at - (now() - interval '3 days')))) < 2 from public.activity_events
            where child_id = '22222222-0000-0000-0000-000000000001' and kind = 'play'), 'it is recorded when it happened, not when it was replayed');
select is((select data ? 'late' from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and kind = 'play'), false,
          'play inside that day''s window is not late');
select is((select seconds from public.play_days where child_id = '22222222-0000-0000-0000-000000000001' and day = public.t_today() - 3), 120,
          'it counts toward that day''s play');
select is((select count(*)::int from public.play_days where child_id = '22222222-0000-0000-0000-000000000001' and day = public.t_today()), 0, 'not toward today''s');
select public.t_as('a2000000-0000-0000-0000-000000000001');
select is((select (r ->> 'played_today_seconds')::int from jsonb_array_elements(public.today_overview()::jsonb) r where r -> 'child' ->> 'nickname' = 'Maya'), 0,
          'Today''s played time does not include it');
select public.t_as('c2000000-0000-0000-0000-0000000000c2', true);
select is(public.spend_time(120, '9c000000-0000-4000-8000-000000000001', 'game', 'pairs', now() - interval '3 days'), 2880, 'replaying the same batch id is ignored');
select is((select last_spend_at from public.devices where user_id = 'c2000000-0000-0000-0000-0000000000c2'), now(), 'the device''s last play report is remembered');
select public.spend_time(30, '9c000000-0000-4000-8000-0000000000b1', 'game', 'toggle', now() - interval '13 hours');
select ok((select abs(extract(epoch from (ended_at - (now() - interval '2 minutes')))) < 2 from public.activity_events
            where child_id = '22222222-0000-0000-0000-000000000001' and data ->> 'ref' = 'toggle'), 'a device that reported play just now cannot backdate (2 minutes of slack)');
select is((select data ? 'late' from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and data ->> 'ref' = 'toggle'), false,
          'and the moved batch is judged at that time');
delete from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and data ->> 'ref' = 'toggle';
select public.t_offline('1 day');
select public.spend_time(60, '9c000000-0000-4000-8000-000000000002', 'game', 'toggle', now() - interval '13 hours');
select is((select data ->> 'late' from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and data ->> 'ref' = 'toggle'), 'true',
          'play at 23:xx last night is late (bedtime then)');
select public.t_offline('5 days');
select public.spend_time(30, '9c000000-0000-4000-8000-000000000003', 'game', 'pairs', now() - interval '100 hours');
select ok((select abs(extract(epoch from (ended_at - (now() - interval '72 hours')))) < 2 from public.activity_events
            where child_id = '22222222-0000-0000-0000-000000000001' and data ->> 'ref' = 'pairs' order by ended_at limit 1), 'p_at more than 72 hours back is moved to 72 hours');
update public.devices set paired_at = now() - interval '13 hours' where user_id = 'c2000000-0000-0000-0000-0000000000c2';
delete from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and kind = 'play';
select public.t_offline('5 days');
select public.spend_time(30, '9c000000-0000-4000-8000-000000000004', 'game', 'toggle', now() - interval '20 hours');
select ok((select abs(extract(epoch from (ended_at - (now() - interval '13 hours')))) < 2 and not (data ? 'late') from public.activity_events
            where child_id = '22222222-0000-0000-0000-000000000001' and kind = 'play'), 'p_at before pairing moves to the pairing time and is never late');
update public.devices set paired_at = now() - interval '30 days' where user_id = 'c2000000-0000-0000-0000-0000000000c2';
delete from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and kind = 'play';
select public.spend_time(30, '9c000000-0000-4000-8000-000000000005', 'game', 'toggle', now() + interval '1 hour');
select ok((select abs(extract(epoch from (ended_at - now()))) < 2 from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and kind = 'play'),
          'p_at in the future is moved to now');

-- play cap on the day of play
update public.children set settings = settings || '{"dailyPlayMaxMinutes":15}'::jsonb, balance_seconds = 3000 where id = '22222222-0000-0000-0000-000000000001';
insert into public.play_days (child_id, day, seconds) values ('22222222-0000-0000-0000-000000000001', public.t_today(), 900)
  on conflict (child_id, day) do update set seconds = 900;
delete from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and kind = 'play';
select is(public.kid_state()::jsonb -> 'play_state' ->> 'block', 'play_cap', 'today the play cap is reached');
select public.t_offline('3 days');
select public.spend_time(60, '9c000000-0000-4000-8000-000000000006', 'game', 'pairs', now() - interval '2 days');
select is((select data ? 'late' from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and kind = 'play'), false,
          'play two days ago is judged by that day''s cap, so it is not late');
select is((select seconds from public.play_days where child_id = '22222222-0000-0000-0000-000000000001' and day = public.t_today()), 900, 'and does not use today''s cap');
select public.spend_time(60, '9c000000-0000-4000-8000-000000000007', 'game', 'toggle');
select is((select data ->> 'late' from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and data ->> 'ref' = 'toggle'), 'true',
          'play now, over today''s cap, is late');
update public.children set settings = settings - 'dailyPlayMaxMinutes' where id = '22222222-0000-0000-0000-000000000001';

-- a pause counts from when it was set
delete from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and kind = 'play';
select public.t_as('a2000000-0000-0000-0000-000000000001');
select public.set_pause('22222222-0000-0000-0000-000000000001', 'indefinite');
select public.t_as('c2000000-0000-0000-0000-0000000000c2', true);
select public.t_offline('3 hours');
select public.spend_time(60, '9c000000-0000-4000-8000-000000000008', 'game', 'pairs', now() - interval '2 hours');
select is((select data ? 'late' from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and data ->> 'ref' = 'pairs'), false,
          'play from before the pause was set is not late');
select public.spend_time(60, '9c000000-0000-4000-8000-000000000009', 'game', 'toggle');
select is((select data ->> 'late' from public.activity_events where child_id = '22222222-0000-0000-0000-000000000001' and data ->> 'ref' = 'toggle'), 'true',
          'play during the pause is late');
select public.t_as('a2000000-0000-0000-0000-000000000001');
select public.set_pause('22222222-0000-0000-0000-000000000001', 'off');

-- batch ids live 14 days
insert into public.spend_batches (batch_id, child_id, created_at) values
  ('9c000000-0000-4000-8000-0000000000a1', '22222222-0000-0000-0000-000000000001', now() - interval '10 days'),
  ('9c000000-0000-4000-8000-0000000000a2', '22222222-0000-0000-0000-000000000001', now() - interval '15 days');
select public.purge_expired();
select is((select string_agg(batch_id::text, ',') from public.spend_batches where batch_id::text like '9c000000-0000-4000-8000-0000000000a%'),
          '9c000000-0000-4000-8000-0000000000a1', 'the sweep keeps batch ids for 14 days');

-- carry-over trim pays for play from before the trim, at most the time the device was offline before the new day
select public.t_offline('14 hours');
update public.children set settings = settings || '{"carryOverMaxMinutes":10}'::jsonb, balance_seconds = 3600, rolled_date = public.t_today() - 1,
  rolled_trim_seconds = 0 where id = '22222222-0000-0000-0000-000000000001';
select public.t_as('c2000000-0000-0000-0000-0000000000c2', true);
select is((public.kid_state()::jsonb -> 'child' ->> 'balance_seconds')::int, 600, 'the new day trims the jar to 10 minutes');
select is((select rolled_trim_seconds from public.children where id = '22222222-0000-0000-0000-000000000001'), 3000, 'and remembers the 50 minutes trimmed');
select is(public.spend_time(120, '9c000000-0000-4000-8000-000000000010', 'game', 'pairs', now() - interval '1 day'), 600,
          'yesterday''s play replayed today is paid from the trimmed minutes');
select is((select rolled_trim_seconds from public.children where id = '22222222-0000-0000-0000-000000000001'), 2880, 'which shrink by that much');
select is(public.spend_time(120, '9c000000-0000-4000-8000-000000000011', 'game', 'pairs'), 480, 'today''s play is charged to today''s jar');
update public.devices set last_spend_at = public.local_day_start(public.t_tz_for_hour(12), public.t_today()) - interval '10 minutes'
  where user_id = 'c2000000-0000-0000-0000-0000000000c2';
update public.children set balance_seconds = 3600, rolled_date = public.t_today() - 1, rolled_trim_seconds = 0 where id = '22222222-0000-0000-0000-000000000001';
select public.kid_state();
select is((select rolled_trim_seconds from public.children where id = '22222222-0000-0000-0000-000000000001'), 600,
          'a device last heard from 10 minutes before midnight can only have 10 minutes of yesterday''s play paid from the trim');
update public.devices set last_spend_at = now() where user_id = 'c2000000-0000-0000-0000-0000000000c2';
update public.children set balance_seconds = 3600, rolled_date = public.t_today() - 1, rolled_trim_seconds = 0 where id = '22222222-0000-0000-0000-000000000001';
select public.kid_state();
select is((select rolled_trim_seconds from public.children where id = '22222222-0000-0000-0000-000000000001'), 0,
          'a device that was online after midnight gets nothing back');
update public.children set settings = settings - 'carryOverMaxMinutes' where id = '22222222-0000-0000-0000-000000000001';

-- ===========================================================================
-- 7. jar_events and answered_by_name
-- ===========================================================================
delete from public.activity_events where child_id = '22222222-0000-0000-0000-000000000002';
update public.children set balance_seconds = 0 where id = '22222222-0000-0000-0000-000000000002';
select public.t_as('a2000000-0000-0000-0000-000000000001');
select public.add_bonus('22222222-0000-0000-0000-000000000002', 10);
select public.adjust_jar('22222222-0000-0000-0000-000000000002', -5, 'undo');
select public.adjust_jar('22222222-0000-0000-0000-000000000002', -3, 'consequence');
select public.t_as('e2000000-0000-0000-0000-0000000000e2');
select public.add_bonus('22222222-0000-0000-0000-000000000002', 5);
update public.children set balance_seconds = 0 where id = '22222222-0000-0000-0000-000000000002';
select public.t_as('c3000000-0000-0000-0000-0000000000c3', true);
select set_config('t.r1', public.request_time(10, 'weekend')::jsonb ->> 'id', true);
select is(public.kid_state()::jsonb -> 'pending_request' -> 'answered_by_name', 'null'::jsonb, 'a pending request has answered_by_name null');
select public.t_as('e2000000-0000-0000-0000-0000000000e2');
select is(public.t_err(format('select public.decide_request(%L, true, 60)', current_setting('t.r1'))), 'bonus_limit',
          'a requests-only member cannot turn a 10-minute request into an hour');
select public.decide_request(current_setting('t.r1')::uuid, true, null, 'dinner');
select public.t_as('c3000000-0000-0000-0000-0000000000c3', true);
select is(public.kid_state()::jsonb -> 'last_request' ->> 'answered_by_name', 'Grandma', 'last_request names the grown-up who answered');
select set_config('t.r2', public.t_pending('22222222-0000-0000-0000-000000000002', 10, interval '20 minutes')::text, true);
update public.children set settings = settings || '{"autoAnswer":{"mode":"give","upTo":10,"ifPassedToday":false}}'::jsonb where id = '22222222-0000-0000-0000-000000000002';
select public.kid_state();
update public.children set settings = settings - 'autoAnswer' where id = '22222222-0000-0000-0000-000000000002';
select set_config('t.r3', public.t_pending('22222222-0000-0000-0000-000000000002', 5, interval '0 minutes')::text, true);
select public.t_as('a2000000-0000-0000-0000-000000000001');
select public.decide_request(current_setting('t.r3')::uuid, false);

select public.t_as('c3000000-0000-0000-0000-0000000000c3', true);
select is((select jsonb_agg(e ->> 'kind') from jsonb_array_elements(public.t_jar_events()) e),
          '["answer","gift","take_back","undo","gift","auto_answer"]'::jsonb, 'jar_events lists jar changes newest first (no denial)');
select is((select (e ->> 'minutes', e ->> 'actor_name', e ->> 'note')::text from jsonb_array_elements(public.t_jar_events()) e where e ->> 'kind' = 'answer'),
          '(10,Grandma,dinner)', 'answer: minutes, who and the note');
select is((select (e ->> 'minutes', e ->> 'actor_name')::text from jsonb_array_elements(public.t_jar_events()) e where e ->> 'kind' = 'gift' order by (e ->> 'id')::bigint limit 1),
          '(10,Alex)', 'gift: plus minutes and the giver');
select is((select (e ->> 'minutes', e ->> 'reason')::text from jsonb_array_elements(public.t_jar_events()) e where e ->> 'kind' = 'undo'), '(-5,undo)', 'undo: minus minutes');
select is((select (e ->> 'minutes', e ->> 'reason', e ->> 'actor_name')::text from jsonb_array_elements(public.t_jar_events()) e where e ->> 'kind' = 'take_back'),
          '(-3,consequence,Alex)', 'take_back: minus minutes and the reason');
select is((select e -> 'actor_name' from jsonb_array_elements(public.t_jar_events()) e where e ->> 'kind' = 'auto_answer'), 'null'::jsonb, 'the rule has no name');
select ok((select bool_and(e ?& array['id', 'kind', 'minutes', 'actor_name', 'reason', 'note', 'at']) from jsonb_array_elements(public.t_jar_events()) e),
          'every jar event has the seven keys');
select public.t_as('a2000000-0000-0000-0000-000000000001');
select is((select r ->> 'answered_by_name' from public.list_requests() r where r ->> 'id' = current_setting('t.r1')), 'Grandma', 'list_requests: answered_by_name');
select is((select r -> 'answered_by_name' from public.list_requests() r where r ->> 'id' = current_setting('t.r2'))::jsonb, 'null'::jsonb, 'an automatic answer has no name');
select is((select r ->> 'answered_by_name' from public.list_requests() r where r ->> 'id' = current_setting('t.r3')), 'Alex', 'a denial names who said no');
select is((select (r ->> 'bonus_today_seconds')::int from jsonb_array_elements(public.today_overview()::jsonb) r where r -> 'child' ->> 'nickname' = 'Theo'), 1800,
          'given today = 10 + 5 + 10 + 10 minus the 5 undone (take-backs for a reason do not count)');
select is((public.weekly_summary('22222222-0000-0000-0000-000000000002', date_trunc('week', public.t_today()::timestamp)::date)::jsonb -> 'totals' ->> 'given_s')::int, 1800,
          'the week''s given time does not count the undone gift either');
-- carry-over shows up as a take-back by the rule; old events and the limit
update public.children set settings = settings || '{"carryOverMaxMinutes":0}'::jsonb, balance_seconds = 600, rolled_date = public.t_today() - 1
  where id = '22222222-0000-0000-0000-000000000002';
select public.t_as('c3000000-0000-0000-0000-0000000000c3', true);
select is((select (e ->> 'kind', e ->> 'minutes', e ->> 'reason')::text || coalesce(e ->> 'actor_name', '-') from jsonb_array_elements(public.t_jar_events()) e limit 1),
          '(take_back,-10,carry_over)-', 'the carry-over trim is a take_back with reason carry_over and no name');
update public.activity_events set at = now() - interval '8 days' where child_id = '22222222-0000-0000-0000-000000000002' and kind = 'bonus';
select is((select count(*)::int from jsonb_array_elements(public.t_jar_events()) e where e ->> 'kind' = 'gift'), 0, 'events older than 7 days are left out');
insert into public.activity_events (child_id, kind, actor, actor_id, data)
  select '22222222-0000-0000-0000-000000000002', 'bonus', 'parent', 'a2000000-0000-0000-0000-000000000001', '{"minutes":1}'::jsonb from generate_series(1, 25);
select is(jsonb_array_length(public.t_jar_events()), 20, 'at most 20 events');
update public.children set settings = settings - 'carryOverMaxMinutes' where id = '22222222-0000-0000-0000-000000000002';

-- ===========================================================================
-- 8. Push
-- ===========================================================================
select public.t_as('a2000000-0000-0000-0000-000000000001');
select lives_ok($$select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/abc:def', repeat('B', 87), 'abcdefghijklmnopqrstuv')$$, 'a grown-up saves a subscription');
select is(public.t_err($$select public.save_push_subscription('http://fcm.googleapis.com/x', repeat('B', 87), 'abcdefghijklmnopqrstuv')$$), 'invalid_input', 'plain http is refused');
select is(public.t_err($$select public.save_push_subscription('https://evil.example.com/x', repeat('B', 87), 'abcdefghijklmnopqrstuv')$$), 'invalid_input', 'an unknown host is refused');
select is(public.t_err($$select public.save_push_subscription('https://fcm.googleapis.com.evil.com/x', repeat('B', 87), 'abcdefghijklmnopqrstuv')$$), 'invalid_input', 'a look-alike host is refused');
select is(public.t_err($$select public.save_push_subscription('https://me@fcm.googleapis.com/x', repeat('B', 87), 'abcdefghijklmnopqrstuv')$$), 'invalid_input', 'user info in the URL is refused');
select is(public.t_err($$select public.save_push_subscription('https://127.0.0.1/x', repeat('B', 87), 'abcdefghijklmnopqrstuv')$$), 'invalid_input', 'an IP address is refused');
select is(public.t_err($$select public.save_push_subscription('https://fcm.googleapis.com/x', 'short', 'abcdefghijklmnopqrstuv')$$), 'invalid_input', 'a bad p256dh key is refused');
select is(public.t_err($$select public.save_push_subscription('https://fcm.googleapis.com/x', repeat('B', 87), 'a b')$$), 'invalid_input', 'a bad auth secret is refused');
select ok(not public.valid_push_endpoint('https://my-bucket.storage.googleapis.com/x') and not public.valid_push_endpoint('https://jmt17.googleapis.com/x'),
          'other Google API hosts are refused (only fcm.googleapis.com)');
select ok(public.valid_push_endpoint('https://web.push.apple.com/QGx') and public.valid_push_endpoint('https://updates.push.services.mozilla.com/wpush/v2/x')
          and public.valid_push_endpoint('https://wns2-par02p.notify.windows.com/w/?token=x'), 'Apple, Mozilla and Windows push hosts are accepted');
select public.t_as('c2000000-0000-0000-0000-0000000000c2', true);
select is(public.t_err($$select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/dev', repeat('B', 87), 'abcdefghijklmnopqrstuv')$$), 'not_owner', 'a device cannot subscribe');
select public.t_as('e2000000-0000-0000-0000-0000000000e2');
select lives_ok($$select public.save_push_subscription('https://web.push.apple.com/grandma', repeat('C', 87), 'abcdefghijklmnopqrstuv')$$, 'a requests-only member subscribes too');
select set_config('request.jwt.claims', '{"sub":"a2000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.push_subscriptions), 1, 'a grown-up reads only their own subscriptions');
select throws_ok($$insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ('a2000000-0000-0000-0000-000000000001', 'https://fcm.googleapis.com/x', repeat('B', 87), 'abcdefghijklmnopqrstuv')$$,
                 '42501', null, 'direct inserts are refused');
select throws_ok($$select * from public.app_config$$, '42501', null, 'app_config has no client privileges');
reset role;

-- claim_push: the message and the family's subscriptions, once
select set_config('t.p1', public.t_pending('22222222-0000-0000-0000-000000000001', 10, interval '0 minutes')::text, true);
select is(public.claim_push(current_setting('t.p1')::uuid) - 'subscriptions' - 'request_id',
          jsonb_build_object('title', 'Minute Jar', 'body', 'Maya asks for 10 more minutes', 'url', '/kid-quest/parent/#today', 'tag', 'mj-request-' || current_setting('t.p1')),
          'claim_push builds the notification text');
update public.time_requests set push_sent_at = null where id = current_setting('t.p1')::uuid;
select is((select jsonb_agg(s ->> 'endpoint' order by s ->> 'endpoint') from jsonb_array_elements(public.claim_push(current_setting('t.p1')::uuid) -> 'subscriptions') s),
          '["https://fcm.googleapis.com/fcm/send/abc:def","https://web.push.apple.com/grandma"]'::jsonb, 'it targets the owner and every member');
select is(public.claim_push(current_setting('t.p1')::uuid), null, 'a request is pushed once');
update public.time_requests set push_sent_at = null, created_at = now() - interval '5 minutes' where id = current_setting('t.p1')::uuid;
select is(public.claim_push(current_setting('t.p1')::uuid), null, 'a request older than 2 minutes is not pushed');
update public.time_requests set status = 'cancelled' where id = current_setting('t.p1')::uuid;
select public.t_as('e2000000-0000-0000-0000-0000000000e2');
select lives_ok($$select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/abc:def', repeat('D', 87), 'abcdefghijklmnopqrstuv')$$, 'the same browser, another account');
select is((select user_id from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/fcm/send/abc:def'), 'e2000000-0000-0000-0000-0000000000e2'::uuid,
          'moves the endpoint to that account');
select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/n' || g, repeat('E', 87), 'abcdefghijklmnopqrstuv') from generate_series(1, 10) g;
select is((select count(*)::int from public.push_subscriptions where user_id = 'e2000000-0000-0000-0000-0000000000e2'), 10, 'at most 10 subscriptions per grown-up');
select lives_ok($$select public.delete_push_subscription('https://fcm.googleapis.com/fcm/send/n10')$$, 'delete_push_subscription removes one');
select lives_ok($$select public.delete_push_subscription('https://fcm.googleapis.com/fcm/send/n10')$$, 'and is idempotent');
select is((select count(*)::int from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/fcm/send/n10'), 0, 'it is gone');
select public.drop_push_endpoint('https://fcm.googleapis.com/fcm/send/n9');
select is((select count(*)::int from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/fcm/send/n9'), 0, 'drop_push_endpoint removes a dead endpoint');

-- the trigger queues a call only when push is configured
create function public.t_queue() returns int
language plpgsql
as $$
declare n int;
begin
  execute 'select count(*)::int from net.http_request_queue' into n;
  return n;
exception when others then
  return -1;
end $$;
delete from public.app_config where key in ('push_function_url', 'push_hook_secret');
select ok(public.t_queue() >= 0, 'pg_net is installed (net.http_request_queue exists)');
select set_config('t.q0', public.t_queue()::text, true);
select public.t_pending('22222222-0000-0000-0000-000000000001', 5, interval '0 minutes');
select is(public.t_queue(), current_setting('t.q0')::int, 'without push_function_url nothing is queued');
update public.time_requests set status = 'cancelled' where child_id = '22222222-0000-0000-0000-000000000001' and status = 'pending';
insert into public.app_config (key, value) values ('push_function_url', 'http://127.0.0.1:9/functions/v1/send-push');
select public.t_pending('22222222-0000-0000-0000-000000000001', 5, interval '0 minutes');
select is(public.t_queue(), current_setting('t.q0')::int + 1, 'with it, a new request queues one call to send-push');
update public.time_requests set status = 'cancelled' where child_id = '22222222-0000-0000-0000-000000000001' and status = 'pending';

-- ===========================================================================
-- 9. Anonymous clean-up and scheduled jobs
-- ===========================================================================
insert into auth.users (id, instance_id, aud, role, email, is_anonymous, created_at) values
  ('c7000000-0000-0000-0000-000000000007', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true, now() - interval '8 days'),
  ('c8000000-0000-0000-0000-000000000008', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true, now() - interval '8 days'),
  ('c9000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true, now() - interval '1 day'),
  ('aa000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-r2-old@example.test', false, now() - interval '30 days');
insert into auth.users (id, instance_id, aud, role, email, is_anonymous, created_at, last_sign_in_at) values
  ('cb000000-0000-0000-0000-0000000000cb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true, now() - interval '30 days', now() - interval '1 day');
insert into public.devices (user_id, child_id, label) values ('c8000000-0000-0000-0000-000000000008', '22222222-0000-0000-0000-000000000003', 'Old tablet');
select ok(public.purge_anonymous_users() >= 1, 'purge_anonymous_users deletes something');
select is((select string_agg(id::text, ',' order by id) from auth.users where id in ('c7000000-0000-0000-0000-000000000007', 'c8000000-0000-0000-0000-000000000008',
            'c9000000-0000-0000-0000-000000000009', 'aa000000-0000-0000-0000-0000000000aa', 'cb000000-0000-0000-0000-0000000000cb')),
          'aa000000-0000-0000-0000-0000000000aa,c8000000-0000-0000-0000-000000000008,c9000000-0000-0000-0000-000000000009,cb000000-0000-0000-0000-0000000000cb',
          'it removes only anonymous users idle for over 7 days with no device (a recent sign-in counts)');
select ok(exists (select 1 from cron.job where jobname = 'minutejar-purge-anon'), 'the anonymous clean-up is scheduled');
select ok(exists (select 1 from cron.job where jobname = 'minutejar-purge-expired'), 'the retention sweep is scheduled');

-- ===========================================================================
-- 10. Privileges
-- ===========================================================================
select ok(not has_function_privilege('authenticated', 'public.jar_events_json(uuid)', 'execute')
          and not has_function_privilege('authenticated', 'public.claim_push(uuid)', 'execute')
          and not has_function_privilege('authenticated', 'public.drop_push_endpoint(text)', 'execute')
          and not has_function_privilege('authenticated', 'public.child_today(uuid, uuid)', 'execute')
          and not has_function_privilege('authenticated', 'public.activity_json(public.activity_events, text, boolean)', 'execute')
          and not has_function_privilege('authenticated', 'public.purge_anonymous_users()', 'execute')
          and not has_function_privilege('authenticated', 'public.display_name_of(uuid)', 'execute')
          and not has_function_privilege('authenticated', 'public.log_member_event(uuid, text, uuid, jsonb)', 'execute'),
          'the new internal helpers are not callable by clients');
select ok(has_function_privilege('service_role', 'public.claim_push(uuid)', 'execute')
          and has_function_privilege('service_role', 'public.drop_push_endpoint(text)', 'execute'), 'the edge function (service role) may claim and drop');
select ok(has_function_privilege('authenticated', 'public.save_push_subscription(text, text, text)', 'execute')
          and not has_function_privilege('anon', 'public.save_push_subscription(text, text, text)', 'execute')
          and not has_function_privilege('anon', 'public.delete_push_subscription(text)', 'execute')
          and not has_function_privilege('anon', 'public.server_features()', 'execute'), 'the signed-out role can call none of the new RPCs');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname = 'activity_json' and p.pronargs = 2), 0, 'the old activity_json (with detail for everyone) is gone');
select ok(not has_table_privilege('authenticated', 'public.play_days', 'select') and not has_table_privilege('authenticated', 'public.app_config', 'select'),
          'play_days and app_config are RPC-only');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prosecdef and (p.proconfig is null or not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'))), 0,
          'every security definer function pins its search_path');

-- rate limit on grown-up writes (last: it uses up the owner's minute)
select public.t_as('a2000000-0000-0000-0000-000000000001');
select ok((select count(*) from generate_series(1, 70) g
           where public.t_err($$select public.add_bonus('22222222-0000-0000-0000-000000000001', 1)$$) = 'rate_limited') >= 10,
          'more than 60 grown-up writes a minute are rate_limited');
select is(public.t_err($$select public.set_pause('22222222-0000-0000-0000-000000000001', 'hour')$$), 'rate_limited', 'the limit is shared by set_pause');

select * from finish();
rollback;
