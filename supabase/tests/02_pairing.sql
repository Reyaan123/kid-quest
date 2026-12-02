begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

-- A: grown-up. K1/K2/K3: anonymous kid devices. RL: a random device used for the rate-limit test
-- (failed attempts are recorded outside the test transaction, so each run needs a fresh user).
select set_config('t.rl', gen_random_uuid()::text, true);
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-pair-a@example.test', false),
  ('c1000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c2000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c3000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true);
insert into auth.users (id, instance_id, aud, role, email, is_anonymous)
  values (current_setting('t.rl')::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true);

-- Grown-up A creates two children and a pairing code
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
insert into public.children (id, owner_id, nickname) values
  ('11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Milo'),
  ('11111111-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Nia');
select set_config('t.code1', (public.create_pairing_code('11111111-0000-0000-0000-000000000001')::jsonb ->> 'code'), true);
select matches(current_setting('t.code1'), '^[A-HJ-NP-Z2-9]{8}$', 'pairing code is 8 chars from the safe alphabet');
select ok(((select public.create_pairing_code('11111111-0000-0000-0000-000000000002')::jsonb ->> 'expires_at')::timestamptz) > now() + interval '14 minutes',
          'create_pairing_code returns an expiry about 15 minutes out');
select throws_ok($$select * from public.pairing_codes$$, '42501', null, 'pairing_codes is closed to clients');
select throws_ok($$select * from public.pair_attempts$$, '42501', null, 'pair_attempts is closed to clients');
select throws_ok($$select * from public.ai_usage$$, '42501', null, 'ai_usage is closed to clients');

-- K1 pairs
reset role;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;

select is(public.pair_device('AAAAAAAA', 'Kid tablet'), null::uuid, 'wrong code -> invalid_code');
select is(public.pair_device(lower(current_setting('t.code1')), '  Kid tablet '), '11111111-0000-0000-0000-000000000001'::uuid,
          'right code (any case) pairs the device and returns the child');
select is((select count(*)::int from public.children), 1, 'paired device sees exactly one child');
select is((select id from public.children), '11111111-0000-0000-0000-000000000001'::uuid, 'and it is the paired child');
with u as (update public.children set stars = 999, balance_seconds = 86400 returning 1) select is((select count(*)::int from u), 0, 'device cannot update children directly');
with d as (delete from public.children returning 1) select is((select count(*)::int from d), 0, 'device cannot delete children');
select throws_ok($$insert into public.devices (user_id, child_id) values ('c1000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000002')$$,
                 '42501', null, 'device cannot link itself to another child');
select throws_ok($$update public.devices set child_id = '11111111-0000-0000-0000-000000000002'$$,
                 '42501', null, 'device cannot re-point its own pairing');
select is((select label from public.devices), 'Kid tablet', 'device label was cleaned');

-- Single use, and expiry
reset role;
select set_config('request.jwt.claims', '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is(public.pair_device(current_setting('t.code1'), 'x'), null::uuid, 'a code works only once');

reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select set_config('t.code2', (public.create_pairing_code('11111111-0000-0000-0000-000000000002')::jsonb ->> 'code'), true);

reset role;
update public.pairing_codes set expires_at = now() - interval '1 minute' where code = current_setting('t.code2');
select set_config('request.jwt.claims', '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is(public.pair_device(current_setting('t.code2'), 'x'), null::uuid, 'an expired code is rejected');

reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select set_config('t.code3', (public.create_pairing_code('11111111-0000-0000-0000-000000000002')::jsonb ->> 'code'), true);

reset role;
select set_config('request.jwt.claims', '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is(public.pair_device(current_setting('t.code3'), null), '11111111-0000-0000-0000-000000000002'::uuid,
          'K2 pairs to the second child (null label defaults)');
select is((select id from public.children), '11111111-0000-0000-0000-000000000002'::uuid, 'K2 sees only its own child');

-- Unpaired device K3
reset role;
select set_config('request.jwt.claims', '{"sub":"c3000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.kid_state()$$, 'P0001', 'not_paired', 'unpaired device: kid_state -> not_paired');
select throws_ok($$select public.spend_time(5, gen_random_uuid())$$, 'P0001', 'not_paired', 'unpaired device: spend_time -> not_paired');
select throws_ok($$select public.award_quest(gen_random_uuid(), 5)$$, 'P0001', 'not_paired', 'unpaired device: award_quest -> not_paired');
select throws_ok($$select public.start_quest('math')$$, 'P0001', 'not_paired', 'unpaired device: start_quest -> not_paired');
select is((select count(*)::int from public.children), 0, 'unpaired device sees no children');

-- Owner sees devices; removing one un-pairs it
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is((select count(*)::int from public.devices), 2, 'owner sees the devices paired to their children');
select lives_ok($$delete from public.devices where user_id = 'c1000000-0000-0000-0000-000000000001'$$, 'owner can unpair a device');

reset role;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.kid_state()$$, 'P0001', 'not_paired', 'an unpaired device loses access');

-- unpair_self
reset role;
select set_config('request.jwt.claims', '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select lives_ok($$select public.unpair_self()$$, 'a device can unlink itself');
select throws_ok($$select public.kid_state()$$, 'P0001', 'not_paired', 'after unlinking the device is unpaired');

-- Rate limit: 10 failures per hour, then even a valid code is refused
reset role;
select set_config('request.jwt.claims', json_build_object('sub', current_setting('t.rl'), 'role', 'authenticated', 'is_anonymous', true)::text, true);
set local role authenticated;
select is(public.pair_device('BBBBBBBB', 'x'), null::uuid, 'failed attempt ' || g)
  from generate_series(1, 10) g;
select throws_ok($$select public.pair_device('BBBBBBBB', 'x')$$, 'P0001', 'rate_limited', 'attempt 11 is rate limited');

select * from finish();
rollback;
