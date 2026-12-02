begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- Users: A and B are grown-ups, K is an anonymous kid device.
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('a0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-a@example.test', false),
  ('b0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-b@example.test', false),
  ('c0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true);

select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
          0, 'RLS is enabled on every public table');
select ok(exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'children'),
          'children is in the realtime publication');
select is((select count(*)::int from public.profiles
           where id in ('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002')),
          2, 'profiles rows are created for grown-up sign-ups');
select is((select count(*)::int from public.profiles where id = 'c0000000-0000-0000-0000-000000000003'),
          0, 'no profile row for anonymous users');

-- Grown-up A
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;

select lives_ok($$insert into public.children (id, owner_id, nickname, avatar)
                  values ('11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Milo', 'teal')$$,
                'owner can create a child');
select lives_ok($$insert into public.children (id, owner_id, nickname)
                  values ('11111111-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Nia')$$,
                'owner can create a second child');
select is((select count(*)::int from public.children), 2, 'owner reads own children');
select lives_ok($$update public.children set nickname = 'Milo2' where id = '11111111-0000-0000-0000-000000000001'$$,
                'owner can update own child');
select is((select nickname from public.children where id = '11111111-0000-0000-0000-000000000001'), 'Milo2',
          'update was applied');
select throws_ok($$update public.children set settings = '{"minutesPerQuest":0,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1}'
                   where id = '11111111-0000-0000-0000-000000000001'$$,
                 '23514', null, 'invalid settings are rejected by the database');
select is((select settings from public.children where id = '11111111-0000-0000-0000-000000000002'),
          '{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1}'::jsonb,
          'default settings');
select is((select jsonb_array_length(videos) from public.children where id = '11111111-0000-0000-0000-000000000002'),
          0, 'new children start with no videos (the client adds the defaults)');
select throws_ok($$insert into public.children (owner_id, nickname, avatar)
                   values ('a0000000-0000-0000-0000-000000000001', 'Odd', 'fox')$$,
                 '23514', null, 'avatar must be an accent colour name');
select throws_ok($$insert into public.children (owner_id, nickname)
                   values ('b0000000-0000-0000-0000-000000000002', 'Sneaky')$$,
                 '42501', null, 'cannot create a child owned by someone else');

-- Grown-up B cannot touch A's data
reset role;
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;

select is((select count(*)::int from public.children), 0, 'other grown-up cannot read the child');
with u as (update public.children set nickname = 'Hacked' returning 1) select is((select count(*)::int from u), 0, 'other grown-up cannot update the child');
with d as (delete from public.children returning 1) select is((select count(*)::int from d), 0, 'other grown-up cannot delete the child');
select throws_ok($$select public.create_pairing_code('11111111-0000-0000-0000-000000000001')$$,
                 'P0001', 'not_owner', 'other grown-up cannot make a pairing code');
select is((select count(*)::int from public.profiles), 1, 'a grown-up only sees their own profile');
select throws_ok($$select public.add_bonus('11111111-0000-0000-0000-000000000001', 5)$$,
                 'P0001', 'not_owner', 'other grown-up cannot add bonus time');

-- Anonymous kid device K
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;

select throws_ok($$insert into public.children (owner_id, nickname)
                   values ('c0000000-0000-0000-0000-000000000003', 'Kid')$$,
                 '42501', null, 'anonymous user cannot create children');
select throws_ok($$insert into public.classes (teacher_id, name)
                   values ('c0000000-0000-0000-0000-000000000003', 'Class')$$,
                 '42501', null, 'anonymous user cannot create classes');
select throws_ok($$insert into public.materials (author_id, title, content)
                   values ('c0000000-0000-0000-0000-000000000003', 'T', 'C')$$,
                 '42501', null, 'anonymous user cannot create materials');
select throws_ok($$insert into public.lessons (author_id, title)
                   values ('c0000000-0000-0000-0000-000000000003', 'L')$$,
                 '42501', null, 'anonymous user cannot create lessons');
select throws_ok($$select public.create_pairing_code('11111111-0000-0000-0000-000000000001')$$,
                 'P0001', 'not_owner', 'anonymous user cannot make pairing codes');
select throws_ok($$select public.consume_ai_call(5)$$,
                 'P0001', 'not_owner', 'anonymous user cannot use the AI budget');
select is((select count(*)::int from public.children), 0, 'unpaired device sees no children');

-- Signed-out role (anon API key without a session)
reset role;
set local role anon;
select throws_ok($$select public.kid_state()$$, '42501', null, 'signed-out role cannot call RPCs');
select throws_ok($$select count(*) from public.children$$, '42501', null, 'signed-out role cannot read tables');

-- Owner can delete
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select lives_ok($$delete from public.children where id = '11111111-0000-0000-0000-000000000002'$$,
                'owner can delete own child');
select is((select count(*)::int from public.children), 1, 'one child left');

select * from finish();
rollback;
