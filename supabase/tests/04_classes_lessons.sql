begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- T: teacher. P: parent of c1 and c2. Q: unrelated grown-up with c3. K1 is paired to c1, K2 to c2.
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('d0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-teacher@example.test', false),
  ('a0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-parent@example.test', false),
  ('b0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-other@example.test', false),
  ('c1000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('c2000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true);
insert into public.children (id, owner_id, nickname) values
  ('11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'Milo'),
  ('11111111-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'Nia'),
  ('11111111-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000003', 'Zed');
insert into public.devices (user_id, child_id) values
  ('c1000000-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001'),
  ('c2000000-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000002');

-- Teacher builds a class and lessons
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
insert into public.classes (id, teacher_id, name) values
  ('22222222-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'Class 3A');
select set_config('t.join', (select join_code from public.classes), true);
select matches(current_setting('t.join'), '^[A-HJ-NP-Z2-9]{8}$', 'class join code is 8 chars from the safe alphabet');
insert into public.lessons (id, author_id, title, text, questions, status) values
  ('33333333-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'Bees', 'Bees make honey.',
   '[{"prompt":"What do bees make?","choices":["Honey","Milk"],"answer":"Honey"}]', 'published'),
  ('33333333-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001', 'Draft', 'Not ready.',
   '[{"prompt":"Q?","choices":["a","b"],"answer":"a"}]', 'draft');
select lives_ok($$insert into public.assignments (lesson_id, class_id, assigned_by) values
                  ('33333333-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001'),
                  ('33333333-0000-0000-0000-000000000002', '22222222-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001')$$,
                'teacher assigns lessons to their class');
select throws_ok($$insert into public.assignments (lesson_id, child_id, assigned_by) values
                   ('33333333-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001')$$,
                 '42501', null, 'teacher cannot assign to a child they do not own');
select throws_ok($$insert into public.lessons (author_id, title, questions) values
                   ('d0000000-0000-0000-0000-000000000001', 'x', '{"not":"an array"}')$$,
                 '23514', null, 'lesson questions must be an array');
select throws_ok($$insert into public.lessons (author_id, title) values
                   ('d0000000-0000-0000-0000-000000000001', repeat('x', 61))$$,
                 '23514', null, 'lesson title is limited to 60 characters');

-- Before joining, nobody sees the lesson
reset role;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is(json_array_length(public.kid_state() -> 'lessons'), 0, 'child not yet in the class sees no lessons');

-- Parent joins c1 (not c2) to the class
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is(public.join_class('ZZZZZZZZ', '11111111-0000-0000-0000-000000000001')::text, null, 'wrong class code -> invalid_code');
select throws_ok(format($$select public.join_class(%L, '11111111-0000-0000-0000-000000000003')$$, current_setting('t.join')),
                 'P0001', 'not_owner', 'cannot enrol a child you do not own');
select is(public.join_class(current_setting('t.join'), '11111111-0000-0000-0000-000000000001') ->> 'name', 'Class 3A',
          'owner enrols their child with the join code');
select is((select count(*)::int from public.classes), 1, 'parent can read the class their child is in');
select is((select count(*)::int from public.lessons where id = '33333333-0000-0000-0000-000000000001'), 1,
          'parent can read a published lesson assigned to their child');
select is((select count(*)::int from public.lessons where id = '33333333-0000-0000-0000-000000000002'), 0,
          'parent cannot read a draft lesson');

-- Kids
reset role;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is(json_array_length(public.kid_state() -> 'lessons'), 1, 'child in the class sees the published lesson (not the draft)');
select is(public.kid_state() -> 'lessons' -> 0 ->> 'title', 'Bees', 'it is the right lesson');
select is(public.kid_state() -> 'lessons' -> 0 ->> 'teacher', 'pgtap-teacher', 'lesson shows the teacher name');
select is(public.kid_state() -> 'child' ->> 'nickname', 'Milo', 'kid_state returns the paired child');

select set_config('t.q', (public.start_quest('lesson', '33333333-0000-0000-0000-000000000001') ->> 'quest_id'), true);
reset role;
update public.quest_tokens set started_at = now() - interval '5 minutes' where id = current_setting('t.q')::uuid;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select set_config('t.r', public.award_quest(current_setting('t.q')::uuid, 1)::text, true);
select set_config('request.jwt.claims', '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":true}', true);
select is(json_array_length(public.kid_state() -> 'lessons'), 0, 'child not in the class does not see the lesson');
select is((select count(*)::int from public.lessons), 0, 'and cannot read lessons directly');

-- Quest log remembers the lesson; unassigned lessons cannot be started
reset role;
select is((select lesson_id from public.quest_log where child_id = '11111111-0000-0000-0000-000000000001' limit 1),
          '33333333-0000-0000-0000-000000000001'::uuid, 'quest log links the assigned lesson');
select set_config('request.jwt.claims', '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select throws_ok($$select public.start_quest('lesson', '33333333-0000-0000-0000-000000000001')$$, 'P0001', 'not_assigned',
                 'a child cannot start a quest for a lesson that is not assigned to them');
reset role;
select is((select count(*)::int from public.quest_log where child_id = '11111111-0000-0000-0000-000000000002'),
          0, 'nothing is logged for it');

-- Unrelated grown-up
select set_config('request.jwt.claims', '{"sub":"b0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is((select count(*)::int from public.classes) + (select count(*)::int from public.lessons) + (select count(*)::int from public.assignments),
          0, 'unrelated grown-up sees no class, lesson or assignment');

-- Parent assigns their own lesson directly to one child
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
insert into public.lessons (id, author_id, title, text, questions, status) values
  ('33333333-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', 'Home lesson', 'Ants dig.',
   '[{"prompt":"Who digs?","choices":["Ants","Cats"],"answer":"Ants"}]', 'published');
select lives_ok($$insert into public.assignments (lesson_id, child_id, assigned_by) values
                  ('33333333-0000-0000-0000-000000000003', '11111111-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002')$$,
                'parent assigns their own lesson to one child');
select throws_ok($$insert into public.assignments (lesson_id, class_id, assigned_by) values
                   ('33333333-0000-0000-0000-000000000003', '22222222-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002')$$,
                 '42501', null, 'cannot assign to a class you do not teach');

reset role;
select set_config('request.jwt.claims', '{"sub":"c2000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is(json_array_length(public.kid_state() -> 'lessons'), 1, 'directly assigned lesson reaches only that child');

-- Class roster: only the teacher, and teachers cannot read children rows
reset role;
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is((select nickname from public.class_roster('22222222-0000-0000-0000-000000000001')), 'Milo', 'teacher sees the roster');
select is((select count(*)::int from public.children), 0, 'teacher cannot read children rows directly');
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select throws_ok($$select * from public.class_roster('22222222-0000-0000-0000-000000000001')$$, 'P0001', 'not_owner', 'a parent cannot read the roster');

-- Leaving the class removes access
reset role;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
delete from public.class_members where child_id = '11111111-0000-0000-0000-000000000001';
reset role;
select set_config('request.jwt.claims', '{"sub":"c1000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is(json_array_length(public.kid_state() -> 'lessons'), 0, 'removed from the class, the child loses the lesson');

select * from finish();
rollback;
