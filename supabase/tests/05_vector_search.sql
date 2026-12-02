begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- T and U are grown-ups with their own materials; K is an anonymous kid device.
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('d0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-vec-t@example.test', false),
  ('e0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'pgtap-vec-u@example.test', false),
  ('c0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true);

-- One-hot 384-dimension vectors: e1 points along axis 1, e2 along axis 2.
select set_config('t.e1', '[' || array_to_string(array(select case when g = 1 then 1 else 0 end from generate_series(1, 384) g), ',') || ']', true);
select set_config('t.e2', '[' || array_to_string(array(select case when g = 2 then 1 else 0 end from generate_series(1, 384) g), ',') || ']', true);

-- T stores two chunks
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
insert into public.materials (id, author_id, title, content) values
  ('44444444-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'T notes', 'T text');
select lives_ok(format($$insert into public.material_chunks (material_id, author_id, chunk_index, content, embedding) values
                         ('44444444-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 0, 'T chunk A', %L),
                         ('44444444-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 1, 'T chunk B', %L)$$,
                        current_setting('t.e1'), current_setting('t.e2')),
                'author stores chunks for their own material');

-- U stores a chunk with the very same vector as T's chunk A
reset role;
select set_config('request.jwt.claims', '{"sub":"e0000000-0000-0000-0000-000000000002","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
insert into public.materials (id, author_id, title, content) values
  ('44444444-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000002', 'U notes', 'U text');
select lives_ok(format($$insert into public.material_chunks (material_id, author_id, chunk_index, content, embedding) values
                         ('44444444-0000-0000-0000-000000000002', 'e0000000-0000-0000-0000-000000000002', 0, 'U secret', %L)$$,
                        current_setting('t.e1')),
                'second author stores a chunk');

select is((select count(*)::int from public.match_material_chunks(current_setting('t.e1')::extensions.vector, 6)), 1,
          'U only gets back their own chunk');
select is((select content from public.match_material_chunks(current_setting('t.e1')::extensions.vector, 6)), 'U secret',
          'and it is theirs');
select is((select count(*)::int from public.material_chunks), 1, 'U cannot select other authors'' chunks directly');
select throws_ok($$insert into public.material_chunks (material_id, author_id, chunk_index, content, embedding)
                   select '44444444-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000002', 5, 'planted', embedding
                   from public.material_chunks limit 1$$,
                 '42501', null, 'cannot add chunks to someone else''s material');
with d as (delete from public.material_chunks where content <> 'U secret' returning 1)
  select is((select count(*)::int from d), 0, 'cannot delete other authors'' chunks');

-- T searches
reset role;
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
select is((select count(*)::int from public.match_material_chunks(current_setting('t.e1')::extensions.vector, 6)), 2,
          'T gets back only their two chunks');
select is((select count(*)::int from public.match_material_chunks(current_setting('t.e1')::extensions.vector, 6) where content = 'U secret'), 0,
          'never another author''s chunk');
select is((select content from public.match_material_chunks(current_setting('t.e1')::extensions.vector, 6) limit 1), 'T chunk A',
          'nearest chunk comes first');
select is((select round(similarity::numeric, 3) from public.match_material_chunks(current_setting('t.e1')::extensions.vector, 6) limit 1),
          1.000, 'identical vector has similarity 1');
select is((select round(similarity::numeric, 3) from public.match_material_chunks(current_setting('t.e1')::extensions.vector, 6) offset 1 limit 1),
          0.000, 'orthogonal vector has similarity 0');
select is((select title from public.match_material_chunks(current_setting('t.e1')::extensions.vector, 6) limit 1), 'T notes',
          'results carry the material title');
select is((select count(*)::int from public.match_material_chunks(current_setting('t.e1')::extensions.vector, 0)), 1,
          'count is clamped to at least 1');

-- Kid device and signed-out role
reset role;
select set_config('request.jwt.claims', '{"sub":"c0000000-0000-0000-0000-000000000003","role":"authenticated","is_anonymous":true}', true);
set local role authenticated;
select is((select count(*)::int from public.match_material_chunks(current_setting('t.e1')::extensions.vector, 6)), 0,
          'a kid device gets no chunks');
reset role;
set local role anon;
select throws_ok(format($$select * from public.match_material_chunks(%L::extensions.vector, 6)$$, current_setting('t.e1')),
                 '42501', null, 'signed-out role cannot search');

-- Deleting a material removes its chunks
reset role;
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-0000-0000-000000000001","role":"authenticated","is_anonymous":false}', true);
set local role authenticated;
delete from public.materials where id = '44444444-0000-0000-0000-000000000001';
select is((select count(*)::int from public.material_chunks), 0, 'chunks are removed with their material');

select * from finish();
rollback;
