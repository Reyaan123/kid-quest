begin;
create extension if not exists pgtap with schema extensions;
select plan(59);

-- A, B: grown-ups. D: paired kid device. U: unpaired anonymous user.
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-hard-a@example.test', false),
  ('b0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-hard-b@example.test', false),
  ('c0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c5000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true);
insert into public.children (id, owner_id, nickname) values
  ('11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Milo'),
  ('11111111-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'Zed');
insert into public.devices (user_id, child_id) values
  ('c0000000-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000001');
insert into public.classes (id, teacher_id, name) values
  ('22222222-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'B class');
insert into public.lessons (id, author_id, title, questions, status) values
  ('33333333-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Mine',
   '[{"prompt":"Q?","choices":["a","b"],"answer":"a"}]', 'published');
insert into public.assignments (id, lesson_id, child_id, assigned_by) values
  ('44444444-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000001',
   '11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001');
insert into public.materials (id, author_id, title, content) values
  ('55555555-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Bees', 'Bees make honey.');

-- C1: assignments cannot be updated, so they cannot be retargeted at someone else's class/child
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select throws_ok($$update public.assignments set class_id = '22222222-0000-0000-0000-000000000002', child_id = null$$,
                 '42501', null, 'C1: assignments cannot be retargeted at another teacher''s class');
select throws_ok($$update public.assignments set child_id = '11111111-0000-0000-0000-000000000002'$$,
                 '42501', null, 'C1: assignments cannot be retargeted at another child');
select is((select count(*)::int from pg_policies where tablename = 'assignments' and cmd = 'UPDATE'), 0, 'C1: no update policy on assignments');
select lives_ok($$delete from public.assignments where id = '44444444-0000-0000-0000-000000000001'$$, 'owner can still delete an assignment');

-- H1: a device account cannot be upgraded into a grown-up
reset role;
select throws_ok($$update auth.users set is_anonymous = false, email = 'device-upgrade@example.test'
                    where id = 'c0000000-0000-0000-0000-000000000003'$$,
                 'P0001', 'device_accounts_cannot_upgrade', 'H1: trigger blocks upgrading a paired device account');
select is((select count(*)::int from public.profiles where id = 'c0000000-0000-0000-0000-000000000003'), 0,
          'H1: no profile was created for the device account');
select lives_ok($$update auth.users set is_anonymous = false, email = 'plain-upgrade@example.test'
                  where id = 'c5000000-0000-0000-0000-000000000005'$$,
                'H1: an unpaired anonymous user can still be upgraded');
select is((select count(*)::int from public.profiles where id = 'c5000000-0000-0000-0000-000000000005'), 1,
          'H1: and gets a grown-up profile');

-- H1: grown-ups (profile holders) cannot pair as devices
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select set_config('t.code', (public.create_pairing_code('11111111-0000-0000-0000-000000000001')::jsonb ->> 'code'), true);
reset role;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is(public.pair_device(current_setting('t.code'), 'x'), null::uuid, 'H1: a profile holder cannot pair (returns null)');
reset role;
select is((select count(*)::int from public.devices where user_id = 'b0000000-0000-0000-0000-000000000002'), 0, 'H1: no device row for the grown-up');
select is((select count(*)::int from public.pairing_codes where code = current_setting('t.code')), 1, 'H1: and the code was not consumed');
select is((select count(*)::int from public.pair_attempts where user_id = 'b0000000-0000-0000-0000-000000000002'), 1, 'H1: the attempt was recorded as a failure');

-- H1: even a device holding a grown-up-looking token is refused
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select throws_ok($$select public.create_pairing_code('11111111-0000-0000-0000-000000000001')$$,
                 'P0001', 'not_owner', 'H1: require_grownup denies a device user');
select throws_ok($$insert into public.children (owner_id, nickname) values ('c0000000-0000-0000-0000-000000000003', 'X')$$,
                 '42501', null, 'H1: restrictive policy blocks a device creating children');
select throws_ok($$insert into public.lessons (author_id, title) values ('c0000000-0000-0000-0000-000000000003', 'X')$$,
                 '42501', null, 'H1: restrictive policy blocks a device creating lessons');
select throws_ok($$insert into public.classes (teacher_id, name) values ('c0000000-0000-0000-0000-000000000003', 'X')$$,
                 '42501', null, 'H1: restrictive policy blocks a device creating classes');
select throws_ok($$select public.consume_rate('x', 5, interval '1 hour')$$, 'P0001', 'not_owner', 'H1: devices cannot use grown-up rate buckets');

-- M5: validation (as grown-up A)
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select lives_ok($$insert into public.lessons (author_id, title, text, questions) values
  ('a0000000-0000-0000-0000-000000000001', 'ok', 'text', '[{"prompt":"Q?","choices":["a","b","c","d"],"answer":"d"}]')$$, 'M5: a valid lesson is accepted');
select throws_ok($$insert into public.lessons (author_id, title, questions) values ('a0000000-0000-0000-0000-000000000001', 'x', '[{"prompt":"Q?","choices":["a"],"answer":"a"}]')$$,
                 '23514', null, 'M5: a question needs at least 2 choices');
select throws_ok($$insert into public.lessons (author_id, title, questions) values ('a0000000-0000-0000-0000-000000000001', 'x', '[{"prompt":"Q?","choices":["a","b","c","d","e"],"answer":"a"}]')$$,
                 '23514', null, 'M5: a question has at most 4 choices');
select throws_ok($$insert into public.lessons (author_id, title, questions) values ('a0000000-0000-0000-0000-000000000001', 'x', '[{"prompt":"Q?","choices":["a","b"],"answer":"z"}]')$$,
                 '23514', null, 'M5: the answer must be one of the choices');
select throws_ok($$insert into public.lessons (author_id, title, questions) values ('a0000000-0000-0000-0000-000000000001', 'x', '[{"prompt":"Q?","choices":["a","a"],"answer":"a"}]')$$,
                 '23514', null, 'M5: choices must be unique');
select throws_ok($$insert into public.lessons (author_id, title, questions) values ('a0000000-0000-0000-0000-000000000001', 'x', '[{"prompt":"Q?","choices":["a",2],"answer":"a"}]')$$,
                 '23514', null, 'M5: choices must be strings');
select throws_ok($$insert into public.lessons (author_id, title, questions) values ('a0000000-0000-0000-0000-000000000001', 'x', jsonb_build_array(jsonb_build_object('prompt', repeat('p', 301), 'choices', jsonb_build_array('a', 'b'), 'answer', 'a')))$$,
                 '23514', null, 'M5: prompt is limited to 300 characters');
select throws_ok($$insert into public.lessons (author_id, title, questions) values ('a0000000-0000-0000-0000-000000000001', 'x', jsonb_build_array(jsonb_build_object('prompt', 'Q', 'choices', jsonb_build_array(repeat('c', 81), 'b'), 'answer', 'b')))$$,
                 '23514', null, 'M5: choices are limited to 80 characters');
select throws_ok($$insert into public.lessons (author_id, title, questions) values ('a0000000-0000-0000-0000-000000000001', 'x', '["just a string"]')$$,
                 '23514', null, 'M5: questions must be objects');
select throws_ok($$insert into public.lessons (author_id, title, text) values ('a0000000-0000-0000-0000-000000000001', 'x', repeat('t', 5001))$$,
                 '23514', null, 'M5: lesson text is limited to 5000 characters');

select lives_ok($$update public.children set videos = '[{"id":"75NQK-Sm1YY","title":"ok"}]' where id = '11111111-0000-0000-0000-000000000001'$$, 'M5: valid videos accepted');
select throws_ok($$update public.children set videos = '[{"id":"short","title":"ok"}]' where id = '11111111-0000-0000-0000-000000000001'$$,
                 '23514', null, 'M5: video id must be 11 safe characters');
select throws_ok($$update public.children set videos = '[{"id":"75NQK-Sm1Y<","title":"ok"}]' where id = '11111111-0000-0000-0000-000000000001'$$,
                 '23514', null, 'M5: video id rejects markup characters');
select throws_ok($$update public.children set videos = jsonb_build_array(jsonb_build_object('id', '75NQK-Sm1YY', 'title', repeat('t', 101))) where id = '11111111-0000-0000-0000-000000000001'$$,
                 '23514', null, 'M5: video title is limited to 100 characters');
select throws_ok($$update public.children set videos = (select jsonb_agg(jsonb_build_object('id', '75NQK-Sm1YY', 'title', 't')) from generate_series(1, 61)) where id = '11111111-0000-0000-0000-000000000001'$$,
                 '23514', null, 'M5: at most 60 videos');
select throws_ok($$update public.children set settings = settings || jsonb_build_object('junk', repeat('x', 3000)) where id = '11111111-0000-0000-0000-000000000001'$$,
                 '23514', null, 'M5: settings cannot carry a large payload');

select throws_ok($$update public.profiles set display_name = 'a<b>c' where id = 'a0000000-0000-0000-0000-000000000001'$$,
                 '23514', null, 'M5: display name rejects angle brackets');
select throws_ok($$update public.profiles set display_name = repeat('n', 61) where id = 'a0000000-0000-0000-0000-000000000001'$$,
                 '23514', null, 'M5: display name is limited to 60 characters');
select lives_ok($$update public.profiles set display_name = repeat('n', 60) where id = 'a0000000-0000-0000-0000-000000000001'$$, 'M5: 60 characters is fine');

reset role;
insert into auth.users (id, instance_id, aud, role, email, is_anonymous, raw_user_meta_data) values
  ('e0000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'pgtap-hard-e@example.test', false, '{"display_name":"<b>Eve</b>"}');
select is((select display_name from public.profiles where id = 'e0000000-0000-0000-0000-000000000009'), 'bEve/b',
          'M5: sign-up display name is stripped of angle brackets');

-- L1: join codes are server generated
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select lives_ok($$insert into public.classes (name) values ('No code supplied')$$, 'L1: a class can be created without teacher_id or join_code');
select matches((select join_code from public.classes where name = 'No code supplied'), '^[A-HJ-NP-Z2-9]{8}$', 'L1: the server generated the join code');
select throws_ok($$insert into public.classes (name, join_code) values ('Mine', 'AAAAAAAA')$$, '42501', null, 'L1: cannot choose a join code on insert');
select throws_ok($$update public.classes set join_code = 'AAAAAAAA' where name = 'No code supplied'$$, '42501', null, 'L1: cannot change a join code');
select lives_ok($$update public.classes set name = 'Renamed' where name = 'No code supplied'$$, 'L1: can still rename a class');

-- L6: no truncate / trigger / references
select is((select count(*)::int from information_schema.role_table_grants
           where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')),
          0, 'L6: authenticated has no truncate/trigger/references on public tables');

-- M4: rate buckets and the global AI cap
select is(public.consume_rate('ingest-material', 2, interval '1 hour'), true, 'M4: first event is allowed');
select is(public.consume_rate('ingest-material', 2, interval '1 hour'), true, 'M4: second event is allowed');
select is(public.consume_rate('ingest-material', 2, interval '1 hour'), false, 'M4: third event is refused');
select is(public.consume_rate('search-materials', 2, interval '1 hour'), true, 'M4: buckets are independent');
select throws_ok($$select public.consume_rate('ingest-material', 0, interval '1 hour')$$, 'P0001', 'invalid_input', 'M4: limit must be positive');
select throws_ok($$select * from public.rate_events$$, '42501', null, 'M4: rate_events is closed to clients');

select is(public.consume_ai_call(5, 2), true, 'M4: AI call 1 within the global cap');
select is(public.consume_ai_call(5, 2), true, 'M4: AI call 2 within the global cap');
select is(public.consume_ai_call(5, 2), false, 'M4: global cap reached');
reset role;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is(public.consume_ai_call(5, 2), false, 'M4: the global cap applies to other authors too');

-- L4: atomic replace of a material's chunks
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select set_config('t.vec', '[' || array_to_string(array_fill(0.1::float, array[384]), ',') || ']', true);
select is(public.replace_material_chunks('55555555-0000-0000-0000-000000000001',
            jsonb_build_array(jsonb_build_object('chunk_index', 0, 'content', 'one', 'embedding', current_setting('t.vec')),
                              jsonb_build_object('chunk_index', 1, 'content', 'two', 'embedding', current_setting('t.vec')))), 2,
          'L4: replace_material_chunks inserts the new chunks');
select is(public.replace_material_chunks('55555555-0000-0000-0000-000000000001',
            jsonb_build_array(jsonb_build_object('chunk_index', 0, 'content', 'only', 'embedding', current_setting('t.vec')))), 1,
          'L4: and replaces the old ones');
select is((select count(*)::int from public.material_chunks where material_id = '55555555-0000-0000-0000-000000000001'), 1, 'L4: exactly one chunk remains');
select throws_ok($$select public.replace_material_chunks('55555555-0000-0000-0000-000000000001', '[{"chunk_index":0,"content":"bad","embedding":"[1,2]"}]')$$,
                 null, null, 'L4: a bad chunk aborts the whole replacement');
select is((select content from public.material_chunks where material_id = '55555555-0000-0000-0000-000000000001'), 'only', 'L4: the old chunks survive a failed replacement');
reset role;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select throws_ok($$select public.replace_material_chunks('55555555-0000-0000-0000-000000000001', '[]')$$, 'P0001', 'not_found', 'L4: cannot replace another author''s chunks');

select * from finish();
rollback;
