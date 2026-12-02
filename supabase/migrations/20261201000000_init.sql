-- Kid Quest backend (see docs/ARCHITECTURE.md). Tables, RLS, RPCs.

create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Small helpers
-- ---------------------------------------------------------------------------

create function public.is_anon() returns boolean
language sql stable
as $$ select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) $$;

create function public.set_updated_at() returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- 8 chars from an unambiguous alphabet (32 symbols, so no modulo bias).
create function public.gen_code() returns text
language plpgsql volatile
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(8);
  out text := '';
begin
  for i in 0..7 loop
    out := out || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return out;
end
$$;

create function public.setting_in_range(s jsonb, k text, lo int, hi int) returns boolean
language sql immutable
as $$
  select case
    when jsonb_typeof(s -> k) = 'number' and (s ->> k) ~ '^[0-9]{1,4}$'
      then (s ->> k)::int between lo and hi
    else false
  end
$$;

create function public.valid_settings(s jsonb) returns boolean
language sql immutable
as $$
  select jsonb_typeof(s) = 'object'
    and public.setting_in_range(s, 'minutesPerQuest', 1, 60)
    and public.setting_in_range(s, 'dailyMaxMinutes', 5, 300)
    and public.setting_in_range(s, 'questionsPerQuest', 3, 10)
    and public.setting_in_range(s, 'passMark', 1, 10)
    and public.setting_in_range(s, 'difficulty', 1, 3)
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 40),
  created_at timestamptz not null default now()
);

create table public.children (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 20),
  avatar text not null default 'blue' check (avatar in ('blue', 'purple', 'teal', 'green', 'gold', 'red')),
  settings jsonb not null default '{"minutesPerQuest":10,"dailyMaxMinutes":60,"questionsPerQuest":5,"passMark":4,"difficulty":1}'::jsonb
    check (public.valid_settings(settings)),
  videos jsonb not null default '[{"id":"75NQK-Sm1YY","title":"The Very Hungry Caterpillar"},{"id":"hq3yfQnllfQ","title":"Phonics Song – A for Apple"},{"id":"pZw9veQ76fo","title":"Five Little Ducks"},{"id":"e_04ZrNroTo","title":"Wheels on the Bus"},{"id":"XqZsoesa55w","title":"Baby Shark Dance"}]'::jsonb
    check (jsonb_typeof(videos) = 'array' and jsonb_array_length(videos) <= 100),
  balance_seconds int not null default 0 check (balance_seconds between 0 and 86400),
  earned_date date,
  earned_seconds int not null default 0 check (earned_seconds >= 0),
  stars int not null default 0 check (stars >= 0),
  quests_done int not null default 0 check (quests_done >= 0),
  locked boolean not null default false,
  updated_at timestamptz not null default now()
);
create index children_owner_idx on public.children (owner_id);

create table public.devices (
  user_id uuid primary key references auth.users (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  label text not null default 'Tablet' check (char_length(label) <= 40),
  paired_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index devices_child_idx on public.devices (child_id);

create table public.pairing_codes (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  child_id uuid not null references public.children (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '15 minutes'
);
create index pairing_codes_child_idx on public.pairing_codes (child_id);

-- No FK on user_id: failures are recorded outside the caller's transaction.
create table public.pair_attempts (
  user_id uuid not null,
  at timestamptz not null default now()
);
create index pair_attempts_user_idx on public.pair_attempts (user_id, at);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  join_code text not null unique default public.gen_code() check (join_code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  created_at timestamptz not null default now()
);
create index classes_teacher_idx on public.classes (teacher_id);

create table public.class_members (
  class_id uuid not null references public.classes (id) on delete cascade,
  child_id uuid not null references public.children (id) on delete cascade,
  added_by uuid not null references public.profiles (id) on delete cascade,
  primary key (class_id, child_id)
);
create index class_members_child_idx on public.class_members (child_id);

create table public.materials (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  content text not null check (char_length(content) <= 50000),
  created_at timestamptz not null default now()
);
create index materials_author_idx on public.materials (author_id);

create table public.material_chunks (
  id bigserial primary key,
  material_id uuid not null references public.materials (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  chunk_index int not null check (chunk_index >= 0),
  content text not null,
  embedding extensions.vector(384) not null
);
create index material_chunks_material_idx on public.material_chunks (material_id, chunk_index);
create index material_chunks_author_idx on public.material_chunks (author_id);
create index material_chunks_embedding_idx on public.material_chunks
  using hnsw (embedding extensions.vector_cosine_ops);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 60),
  text text not null default '' check (char_length(text) <= 5000),
  questions jsonb not null default '[]'::jsonb
    check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 20),
  status text not null default 'draft' check (status in ('draft', 'published')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lessons_author_idx on public.lessons (author_id);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  class_id uuid references public.classes (id) on delete cascade,
  child_id uuid references public.children (id) on delete cascade,
  assigned_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((class_id is null) <> (child_id is null))
);
create index assignments_lesson_idx on public.assignments (lesson_id);
create index assignments_class_idx on public.assignments (class_id);
create index assignments_child_idx on public.assignments (child_id);

create table public.quest_log (
  id bigserial primary key,
  child_id uuid not null references public.children (id) on delete cascade,
  lesson_id uuid references public.lessons (id) on delete set null,
  subject text not null,
  correct int not null check (correct >= 0),
  total int not null check (total > 0),
  seconds_awarded int not null check (seconds_awarded >= 0),
  created_at timestamptz not null default now()
);
create index quest_log_child_idx on public.quest_log (child_id, created_at desc);

create table public.ai_usage (
  author_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  calls int not null default 0 check (calls >= 0),
  primary key (author_id, day)
);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create trigger children_updated_at before update on public.children
  for each row execute function public.set_updated_at();
create trigger lessons_updated_at before update on public.lessons
  for each row execute function public.set_updated_at();

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(new.is_anonymous, false) then
    insert into public.profiles (id, display_name)
    values (
      new.id,
      coalesce(
        nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, ''), '@', 1))), 40), ''),
        'Grown-up'
      )
    )
    on conflict (id) do nothing;
  end if;
  return new;
end
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
create trigger on_auth_user_upgraded after update of is_anonymous on auth.users
  for each row when (old.is_anonymous and not new.is_anonymous)
  execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RLS helper functions (security definer so policies never recurse)
-- ---------------------------------------------------------------------------

create function public.owns_child(p_child uuid) returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.children c where c.id = p_child and c.owner_id = auth.uid()) $$;

create function public.is_class_teacher(p_class uuid) returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.classes c where c.id = p_class and c.teacher_id = auth.uid()) $$;

create function public.is_paired_child(p_child uuid) returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.devices d where d.child_id = p_child and d.user_id = auth.uid()) $$;

create function public.parent_in_class(p_class uuid) returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.class_members m
    join public.children c on c.id = m.child_id
    where m.class_id = p_class and c.owner_id = auth.uid()
  )
$$;

create function public.lesson_assigned_to_my_child(p_lesson uuid) returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.assignments a
    where a.lesson_id = p_lesson
      and ((a.child_id is not null and public.owns_child(a.child_id))
        or (a.class_id is not null and public.parent_in_class(a.class_id)))
  )
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.children enable row level security;
alter table public.devices enable row level security;
alter table public.pairing_codes enable row level security;
alter table public.pair_attempts enable row level security;
alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.materials enable row level security;
alter table public.material_chunks enable row level security;
alter table public.lessons enable row level security;
alter table public.assignments enable row level security;
alter table public.quest_log enable row level security;
alter table public.ai_usage enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- children
create policy children_select on public.children for select to authenticated
  using (owner_id = (select auth.uid()) or public.is_paired_child(id));
create policy children_insert on public.children for insert to authenticated
  with check (owner_id = (select auth.uid()) and not public.is_anon());
create policy children_update on public.children for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy children_delete on public.children for delete to authenticated
  using (owner_id = (select auth.uid()));

-- devices
create policy devices_select on public.devices for select to authenticated
  using (user_id = (select auth.uid()) or public.owns_child(child_id));
create policy devices_delete on public.devices for delete to authenticated
  using (public.owns_child(child_id));

-- classes
create policy classes_select on public.classes for select to authenticated
  using (teacher_id = (select auth.uid()) or public.parent_in_class(id));
create policy classes_insert on public.classes for insert to authenticated
  with check (teacher_id = (select auth.uid()) and not public.is_anon());
create policy classes_update on public.classes for update to authenticated
  using (teacher_id = (select auth.uid())) with check (teacher_id = (select auth.uid()));
create policy classes_delete on public.classes for delete to authenticated
  using (teacher_id = (select auth.uid()));

-- class_members
create policy class_members_select on public.class_members for select to authenticated
  using (public.is_class_teacher(class_id) or public.owns_child(child_id));
create policy class_members_delete on public.class_members for delete to authenticated
  using (public.is_class_teacher(class_id) or public.owns_child(child_id));

-- materials
create policy materials_select on public.materials for select to authenticated
  using (author_id = (select auth.uid()));
create policy materials_insert on public.materials for insert to authenticated
  with check (author_id = (select auth.uid()) and not public.is_anon());
create policy materials_update on public.materials for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy materials_delete on public.materials for delete to authenticated
  using (author_id = (select auth.uid()));

-- material_chunks
create policy chunks_select on public.material_chunks for select to authenticated
  using (author_id = (select auth.uid()));
create policy chunks_insert on public.material_chunks for insert to authenticated
  with check (
    author_id = (select auth.uid()) and not public.is_anon()
    and exists (select 1 from public.materials m where m.id = material_id and m.author_id = (select auth.uid()))
  );
create policy chunks_update on public.material_chunks for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy chunks_delete on public.material_chunks for delete to authenticated
  using (author_id = (select auth.uid()));

-- lessons
create policy lessons_select on public.lessons for select to authenticated
  using (
    author_id = (select auth.uid())
    or (status = 'published' and public.lesson_assigned_to_my_child(id))
  );
create policy lessons_insert on public.lessons for insert to authenticated
  with check (author_id = (select auth.uid()) and not public.is_anon());
create policy lessons_update on public.lessons for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy lessons_delete on public.lessons for delete to authenticated
  using (author_id = (select auth.uid()));

-- assignments
create policy assignments_select on public.assignments for select to authenticated
  using (
    assigned_by = (select auth.uid())
    or (class_id is not null and (public.is_class_teacher(class_id) or public.parent_in_class(class_id)))
    or (child_id is not null and public.owns_child(child_id))
  );
create policy assignments_insert on public.assignments for insert to authenticated
  with check (
    assigned_by = (select auth.uid()) and not public.is_anon()
    and exists (select 1 from public.lessons l where l.id = lesson_id and l.author_id = (select auth.uid()))
    and (class_id is null or public.is_class_teacher(class_id))
    and (child_id is null or public.owns_child(child_id))
  );
create policy assignments_update on public.assignments for update to authenticated
  using (assigned_by = (select auth.uid())) with check (assigned_by = (select auth.uid()));
create policy assignments_delete on public.assignments for delete to authenticated
  using (assigned_by = (select auth.uid()));

-- quest_log
create policy quest_log_select on public.quest_log for select to authenticated
  using (public.owns_child(child_id));

-- pairing_codes, pair_attempts, ai_usage: RLS on, no policies (RPC only).

-- Table privileges: nothing for the signed-out role; RPC-only tables closed to clients.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on public.pairing_codes, public.pair_attempts, public.ai_usage from authenticated;
revoke insert, update on public.devices from authenticated;
revoke insert, update, delete on public.quest_log from authenticated;
revoke insert, update on public.class_members from authenticated;
revoke insert, delete on public.profiles from authenticated;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- A failed code attempt cannot be recorded and then raised (the raise rolls the
-- record back), so pair_device / join_class RETURN NULL for a bad code after
-- recording the failure, and raise only for rate_limited.
create function public.record_pair_failure(p_user uuid) returns void
language sql security definer set search_path = public
as $$ insert into public.pair_attempts (user_id) values (p_user) $$;

create function public.assert_not_rate_limited(p_user uuid) returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.pair_attempts where at < now() - interval '1 day';
  if (select count(*) from public.pair_attempts where user_id = p_user and at > now() - interval '1 hour') >= 10 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
end
$$;

create function public.require_grownup() returns uuid
language plpgsql stable security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or public.is_anon() then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  return uid;
end
$$;

create function public.create_pairing_code(p_child uuid) returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  new_code text;
  expiry timestamptz;
begin
  if not exists (select 1 from public.children c where c.id = p_child and c.owner_id = uid) then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  delete from public.pairing_codes where expires_at < now() or child_id = p_child;
  for i in 1..5 loop
    new_code := public.gen_code();
    begin
      insert into public.pairing_codes (code, child_id, created_by) values (new_code, p_child, uid)
        returning expires_at into expiry;
      return json_build_object('code', new_code, 'expires_at', expiry);
    exception when unique_violation then
      null;
    end;
  end loop;
  raise exception 'try_again' using errcode = 'P0001';
end
$$;

create function public.pair_device(p_code text, p_label text default 'Tablet') returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  found_child uuid;
  clean_code text := upper(btrim(coalesce(p_code, '')));
  clean_label text := left(btrim(coalesce(nullif(btrim(p_label), ''), 'Tablet')), 40);
begin
  if uid is null then
    return null;
  end if;
  perform public.assert_not_rate_limited(uid);
  select pc.child_id into found_child
    from public.pairing_codes pc
    where pc.code = clean_code and pc.expires_at > now()
    for update;
  if found_child is null then
    perform public.record_pair_failure(uid);
    return null;
  end if;
  delete from public.pairing_codes where code = clean_code;
  insert into public.devices (user_id, child_id, label)
    values (uid, found_child, clean_label)
    on conflict (user_id) do update
      set child_id = excluded.child_id, label = excluded.label, paired_at = now(), last_seen = now();
  return found_child;
end
$$;

create function public.join_class(p_code text, p_child uuid) returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  cls public.classes;
begin
  if not exists (select 1 from public.children c where c.id = p_child and c.owner_id = uid) then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  perform public.assert_not_rate_limited(uid);
  select * into cls from public.classes where join_code = upper(btrim(coalesce(p_code, '')));
  if cls.id is null then
    perform public.record_pair_failure(uid);
    return null;
  end if;
  insert into public.class_members (class_id, child_id, added_by)
    values (cls.id, p_child, uid)
    on conflict do nothing;
  return json_build_object('class_id', cls.id, 'name', cls.name);
end
$$;

create function public.unpair_self() returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_paired' using errcode = 'P0001';
  end if;
  delete from public.devices where user_id = auth.uid();
end
$$;

create function public.class_roster(p_class uuid) returns table (child_id uuid, nickname text, avatar text)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.classes c where c.id = p_class and c.teacher_id = public.require_grownup()) then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  return query
    select ch.id, ch.nickname, ch.avatar
    from public.class_members m join public.children ch on ch.id = m.child_id
    where m.class_id = p_class
    order by ch.nickname;
end
$$;

-- The child the calling kid device is paired to (optionally locking that row).
create function public.device_child(p_lock boolean default false) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  found_child uuid;
begin
  if auth.uid() is null then
    raise exception 'not_paired' using errcode = 'P0001';
  end if;
  select d.child_id into found_child from public.devices d where d.user_id = auth.uid();
  if found_child is null then
    raise exception 'not_paired' using errcode = 'P0001';
  end if;
  if p_lock then
    perform 1 from public.children where id = found_child for update;
  end if;
  return found_child;
end
$$;

create function public.kid_state() returns json
language plpgsql security definer set search_path = public
as $$
declare
  cid uuid := public.device_child();
  child_json json;
  lessons_json json;
begin
  update public.devices set last_seen = now() where user_id = auth.uid();
  select json_build_object(
      'id', c.id, 'nickname', c.nickname, 'avatar', c.avatar, 'settings', c.settings,
      'videos', c.videos, 'balance_seconds', c.balance_seconds, 'earned_date', c.earned_date,
      'earned_seconds', c.earned_seconds, 'stars', c.stars, 'quests_done', c.quests_done,
      'locked', c.locked)
    into child_json from public.children c where c.id = cid;

  select coalesce(json_agg(x.j order by x.sort desc), '[]'::json) into lessons_json
  from (
    select json_build_object('id', l.id, 'title', l.title, 'text', l.text, 'questions', l.questions,
             'teacher', coalesce(p.display_name, '')) as j,
           (select max(a.created_at) from public.assignments a
             where a.lesson_id = l.id
               and (a.child_id = cid
                 or a.class_id in (select m.class_id from public.class_members m where m.child_id = cid))) as sort
    from public.lessons l
    left join public.profiles p on p.id = l.author_id
    where l.status = 'published'
      and exists (
        select 1 from public.assignments a
        where a.lesson_id = l.id
          and (a.child_id = cid
            or a.class_id in (select m.class_id from public.class_members m where m.child_id = cid)))
    order by sort desc
    limit 30
  ) x;

  return json_build_object('child', child_json, 'lessons', lessons_json);
end
$$;

create function public.award_quest(p_subject text, p_correct int, p_total int, p_lesson uuid default null) returns json
language plpgsql security definer set search_path = public
as $$
declare
  cid uuid := public.device_child(true);
  c public.children;
  today date := (now() at time zone 'utc')::date;
  minutes int;
  daily_max int;
  pass_mark int;
  earned int;
  remaining int;
  full_award int;
  award int;
  passed boolean;
  star_count int;
  ratio numeric;
  new_balance int;
  lesson_ref uuid := null;
  clean_subject text := left(btrim(coalesce(p_subject, '')), 30);
begin
  if p_total is null or p_correct is null or p_total < 1 or p_total > 20
     or p_correct < 0 or p_correct > p_total or clean_subject = '' then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if (select count(*) from public.quest_log q where q.child_id = cid and q.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;

  select * into c from public.children where id = cid;
  minutes := (c.settings ->> 'minutesPerQuest')::int;
  daily_max := (c.settings ->> 'dailyMaxMinutes')::int;
  pass_mark := (c.settings ->> 'passMark')::int;
  earned := case when c.earned_date = today then c.earned_seconds else 0 end;
  remaining := greatest(0, daily_max * 60 - earned);
  passed := p_total > 0 and p_correct >= least(pass_mark, p_total);
  ratio := p_correct::numeric / p_total;
  star_count := case when ratio >= 1 then 3 when ratio >= 0.8 then 2 when ratio >= 0.5 then 1 else 0 end;
  full_award := case when passed then minutes * 60 else 0 end;
  award := least(full_award, remaining);
  new_balance := least(86400, c.balance_seconds + award);

  if p_lesson is not null and exists (
    select 1 from public.lessons l
    where l.id = p_lesson and l.status = 'published'
      and exists (
        select 1 from public.assignments a
        where a.lesson_id = l.id
          and (a.child_id = cid
            or a.class_id in (select m.class_id from public.class_members m where m.child_id = cid)))
  ) then
    lesson_ref := p_lesson;
  end if;

  update public.children set
      stars = stars + star_count,
      quests_done = quests_done + case when passed then 1 else 0 end,
      balance_seconds = new_balance,
      earned_date = today,
      earned_seconds = earned + award
    where id = cid;

  insert into public.quest_log (child_id, lesson_id, subject, correct, total, seconds_awarded)
    values (cid, lesson_ref, clean_subject, p_correct, p_total, award);

  return json_build_object(
    'passed', passed, 'stars', star_count, 'seconds_awarded', award,
    'capped', passed and award < full_award, 'balance_seconds', new_balance);
end
$$;

create function public.spend_time(p_seconds int) returns int
language plpgsql security definer set search_path = public
as $$
declare
  cid uuid := public.device_child(true);
  spent int := least(greatest(coalesce(p_seconds, 0), 0), 120);
  new_balance int;
begin
  update public.children set balance_seconds = greatest(0, balance_seconds - spent)
    where id = cid returning balance_seconds into new_balance;
  update public.devices set last_seen = now() where user_id = auth.uid();
  return new_balance;
end
$$;

create function public.add_bonus(p_child uuid, p_minutes int) returns int
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  new_balance int;
begin
  if not exists (select 1 from public.children c where c.id = p_child and c.owner_id = uid) then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 120 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  update public.children set balance_seconds = least(86400, balance_seconds + p_minutes * 60)
    where id = p_child returning balance_seconds into new_balance;
  return new_balance;
end
$$;

-- Daily AI call budget per author. Returns false (and does not count) once the limit is reached.
create function public.consume_ai_call(p_limit int default 20) returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  today date := (now() at time zone 'utc')::date;
  used int;
begin
  insert into public.ai_usage (author_id, day, calls) values (uid, today, 0)
    on conflict (author_id, day) do nothing;
  select calls into used from public.ai_usage where author_id = uid and day = today for update;
  if used >= greatest(coalesce(p_limit, 20), 0) then
    return false;
  end if;
  update public.ai_usage set calls = calls + 1 where author_id = uid and day = today;
  return true;
end
$$;

-- Vector search as the caller (security invoker): RLS plus the explicit filter keep it to the author's own chunks.
create function public.match_material_chunks(p_query extensions.vector(384), p_count int default 6)
returns table (material_id uuid, title text, content text, similarity double precision)
language sql stable security invoker set search_path = public, extensions
as $$
  select c.material_id, m.title, c.content, (1 - (c.embedding <=> p_query))::double precision as similarity
  from public.material_chunks c
  join public.materials m on m.id = c.material_id
  where c.author_id = auth.uid()
  order by c.embedding <=> p_query
  limit least(greatest(coalesce(p_count, 6), 1), 20)
$$;

-- ---------------------------------------------------------------------------
-- Function privileges: nothing for the signed-out role.
-- ---------------------------------------------------------------------------

do $$
declare
  fn record;
begin
  for fn in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    execute format('revoke all on function %s from public, anon', fn.sig);
    execute format('grant execute on function %s to authenticated, service_role', fn.sig);
  end loop;
end
$$;

-- Internal helpers are not part of the client API.
revoke execute on function public.record_pair_failure(uuid) from authenticated;
revoke execute on function public.assert_not_rate_limited(uuid) from authenticated;
revoke execute on function public.device_child(boolean) from authenticated;
revoke execute on function public.require_grownup() from authenticated;
revoke execute on function public.handle_new_user() from authenticated;

alter publication supabase_realtime add table public.children;
