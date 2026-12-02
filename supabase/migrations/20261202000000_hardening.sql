-- Security hardening pass (see docs/ARCHITECTURE.md). Applies on top of the init migration.

-- ---------------------------------------------------------------------------
-- L5: pin search_path on the helper functions that lacked one
-- ---------------------------------------------------------------------------
alter function public.is_anon() set search_path = public;
alter function public.set_updated_at() set search_path = public;
alter function public.gen_code() set search_path = public;
alter function public.setting_in_range(jsonb, text, int, int) set search_path = public;
alter function public.valid_settings(jsonb) set search_path = public;

-- ---------------------------------------------------------------------------
-- C1: assignments can no longer be updated (no retargeting at foreign classes/children)
-- ---------------------------------------------------------------------------
drop policy if exists assignments_update on public.assignments;
revoke update on public.assignments from authenticated;

-- ---------------------------------------------------------------------------
-- H1: device accounts can never become grown-ups
-- ---------------------------------------------------------------------------
create function public.is_device() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.devices d where d.user_id = auth.uid()) $$;

create function public.block_device_upgrade() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if coalesce(old.is_anonymous, false) and not coalesce(new.is_anonymous, false)
     and exists (select 1 from public.devices d where d.user_id = old.id) then
    raise exception 'device_accounts_cannot_upgrade' using errcode = 'P0001';
  end if;
  return new;
end
$$;

create trigger block_device_upgrade before update on auth.users
  for each row when (old.is_anonymous and not new.is_anonymous)
  execute function public.block_device_upgrade();

-- Profile creation: sanitized display name, never for device accounts.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if not coalesce(new.is_anonymous, false)
     and not exists (select 1 from public.devices d where d.user_id = new.id) then
    insert into public.profiles (id, display_name)
    values (
      new.id,
      coalesce(
        nullif(btrim(left(translate(
          coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, ''), '@', 1)),
          '<>', ''), 60)), ''),
        'Grown-up'
      )
    )
    on conflict (id) do nothing;
  end if;
  return new;
end
$$;

create or replace function public.require_grownup() returns uuid
language plpgsql stable security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or public.is_anon() or exists (select 1 from public.devices d where d.user_id = uid) then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  return uid;
end
$$;

create or replace function public.pair_device(p_code text, p_label text default 'Tablet') returns uuid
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
  -- Grown-ups (anyone with a profile) can never become a kid device.
  if exists (select 1 from public.profiles p where p.id = uid) then
    perform public.record_pair_failure(uid);
    return null;
  end if;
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

-- Defense in depth: restrictive policies on grown-up-owned tables.
do $$
declare
  t text;
begin
  foreach t in array array['children', 'classes', 'materials', 'material_chunks', 'lessons', 'assignments']
  loop
    execute format(
      'create policy %I on public.%I as restrictive for insert to authenticated
         with check (not public.is_anon() and not public.is_device())', t || '_no_device_insert', t);
    execute format(
      'create policy %I on public.%I as restrictive for delete to authenticated
         using (not public.is_anon() and not public.is_device())', t || '_no_device_delete', t);
    if t <> 'assignments' then
      execute format(
        'create policy %I on public.%I as restrictive for update to authenticated
           using (not public.is_anon() and not public.is_device())
           with check (not public.is_anon() and not public.is_device())', t || '_no_device_update', t);
    end if;
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- M5: JSON / text validation
-- ---------------------------------------------------------------------------
create function public.valid_question(q jsonb) returns boolean
language plpgsql immutable set search_path = public
as $$
declare
  choices jsonb;
begin
  if jsonb_typeof(q) <> 'object' then return false; end if;
  if jsonb_typeof(q -> 'prompt') <> 'string' or char_length(q ->> 'prompt') not between 1 and 300 then return false; end if;
  choices := q -> 'choices';
  if jsonb_typeof(choices) <> 'array' or jsonb_array_length(choices) not between 2 and 4 then return false; end if;
  if exists (
    select 1 from jsonb_array_elements(choices) c
    where jsonb_typeof(c) <> 'string' or char_length(c #>> '{}') not between 1 and 80
  ) then return false; end if;
  if (select count(distinct c #>> '{}') from jsonb_array_elements(choices) c) <> jsonb_array_length(choices) then
    return false;
  end if;
  if jsonb_typeof(q -> 'answer') <> 'string' or not (choices @> (q -> 'answer')) then return false; end if;
  return true;
end
$$;

create function public.valid_questions(qs jsonb) returns boolean
language plpgsql immutable set search_path = public
as $$
begin
  if jsonb_typeof(qs) <> 'array' or jsonb_array_length(qs) > 20 or octet_length(qs::text) > 30000 then
    return false;
  end if;
  return not exists (select 1 from jsonb_array_elements(qs) e where not public.valid_question(e));
end
$$;

create function public.valid_videos(vs jsonb) returns boolean
language plpgsql immutable set search_path = public
as $$
begin
  if jsonb_typeof(vs) <> 'array' or jsonb_array_length(vs) > 60 or octet_length(vs::text) > 20000 then
    return false;
  end if;
  return not exists (
    select 1 from jsonb_array_elements(vs) v
    where jsonb_typeof(v) <> 'object'
       or jsonb_typeof(v -> 'id') <> 'string' or (v ->> 'id') !~ '^[A-Za-z0-9_-]{11}$'
       or jsonb_typeof(v -> 'title') <> 'string' or char_length(v ->> 'title') not between 1 and 100
  );
end
$$;

alter table public.lessons add constraint lessons_questions_valid check (public.valid_questions(questions));
alter table public.lessons add constraint lessons_text_len check (char_length(text) <= 5000);
alter table public.children add constraint children_videos_valid check (public.valid_videos(videos));
alter table public.children add constraint children_settings_size check (octet_length(settings::text) <= 2000);

alter table public.profiles drop constraint if exists profiles_display_name_check;
alter table public.profiles add constraint profiles_display_name_valid
  check (char_length(display_name) <= 60 and display_name !~ '[<>]');

-- ---------------------------------------------------------------------------
-- L1 / L6: table privileges
-- ---------------------------------------------------------------------------
-- Class join codes are server-generated only.
alter table public.classes alter column teacher_id set default auth.uid();
revoke insert, update on public.classes from authenticated;
grant insert (id, teacher_id, name) on public.classes to authenticated;
grant update (name) on public.classes to authenticated;

revoke truncate, trigger, references on all tables in schema public from authenticated;
revoke truncate, trigger, references on all tables in schema public from anon;

-- ---------------------------------------------------------------------------
-- New server-side tables (RLS on, no client policies, no client privileges)
-- ---------------------------------------------------------------------------
create table public.quest_tokens (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  subject text not null check (subject in ('math', 'spelling', 'reading', 'patterns', 'lesson')),
  lesson_id uuid references public.lessons (id) on delete set null,
  expected_total int not null check (expected_total between 1 and 20),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '3 hours',
  result jsonb
);
create index quest_tokens_child_idx on public.quest_tokens (child_id, started_at desc);

create table public.spend_batches (
  batch_id uuid primary key,
  child_id uuid not null references public.children (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index spend_batches_created_idx on public.spend_batches (created_at);

create table public.rate_events (
  user_id uuid not null,
  bucket text not null,
  at timestamptz not null default now()
);
create index rate_events_idx on public.rate_events (user_id, bucket, at);

create table public.ai_global_usage (
  day date primary key,
  calls int not null default 0 check (calls >= 0)
);

alter table public.quest_tokens enable row level security;
alter table public.spend_batches enable row level security;
alter table public.rate_events enable row level security;
alter table public.ai_global_usage enable row level security;
revoke all on public.quest_tokens, public.spend_batches, public.rate_events, public.ai_global_usage
  from authenticated, anon;

-- ---------------------------------------------------------------------------
-- NEW CONTRACT: server-issued quest tokens
-- ---------------------------------------------------------------------------
drop function public.award_quest(text, int, int, uuid);
drop function public.spend_time(int);

create function public.start_quest(p_subject text, p_lesson uuid default null) returns json
language plpgsql security definer set search_path = public
as $$
declare
  cid uuid := public.device_child();
  per_quest int;
  total int;
  lesson_ref uuid := null;
  token uuid;
begin
  if p_subject is null or p_subject not in ('math', 'spelling', 'reading', 'patterns', 'lesson') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  delete from public.quest_tokens where expires_at < now() - interval '1 day';
  if (select count(*) from public.quest_tokens t where t.child_id = cid and t.started_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  select (c.settings ->> 'questionsPerQuest')::int into per_quest from public.children c where c.id = cid;

  if p_subject = 'lesson' then
    if p_lesson is null then
      raise exception 'invalid_input' using errcode = 'P0001';
    end if;
    select l.id, least(per_quest, jsonb_array_length(l.questions)) into lesson_ref, total
    from public.lessons l
    where l.id = p_lesson and l.status = 'published'
      and exists (
        select 1 from public.assignments a
        where a.lesson_id = l.id
          and (a.child_id = cid
            or a.class_id in (select m.class_id from public.class_members m where m.child_id = cid)));
    if lesson_ref is null then
      raise exception 'not_assigned' using errcode = 'P0001';
    end if;
    if total < 1 then
      raise exception 'invalid_input' using errcode = 'P0001';
    end if;
  else
    total := per_quest;
  end if;

  insert into public.quest_tokens (child_id, subject, lesson_id, expected_total)
    values (cid, p_subject, lesson_ref, total) returning id into token;
  return json_build_object('quest_id', token, 'total', total);
end
$$;

create function public.award_quest(p_quest uuid, p_correct int) returns json
language plpgsql security definer set search_path = public
as $$
declare
  cid uuid := public.device_child(true);
  t public.quest_tokens;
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
  res jsonb;
begin
  select * into t from public.quest_tokens q where q.id = p_quest and q.child_id = cid for update;
  if t.id is null then
    raise exception 'invalid_quest' using errcode = 'P0001';
  end if;
  if t.result is not null then
    return t.result::json;
  end if;
  if t.expires_at < now() then
    raise exception 'quest_expired' using errcode = 'P0001';
  end if;
  if (select count(*) from public.quest_log q where q.child_id = cid and q.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  if now() - t.started_at < t.expected_total * interval '3 seconds' then
    raise exception 'too_fast' using errcode = 'P0001';
  end if;
  if p_correct is null or p_correct < 0 or p_correct > t.expected_total then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  select * into c from public.children where id = cid;
  minutes := (c.settings ->> 'minutesPerQuest')::int;
  daily_max := (c.settings ->> 'dailyMaxMinutes')::int;
  pass_mark := (c.settings ->> 'passMark')::int;
  earned := case when c.earned_date = today then c.earned_seconds else 0 end;
  remaining := greatest(0, daily_max * 60 - earned);
  passed := p_correct >= least(pass_mark, t.expected_total);
  ratio := p_correct::numeric / t.expected_total;
  star_count := case when ratio >= 1 then 3 when ratio >= 0.8 then 2 when ratio >= 0.5 then 1 else 0 end;
  full_award := case when passed then minutes * 60 else 0 end;
  award := least(full_award, remaining);
  new_balance := least(86400, c.balance_seconds + award);

  update public.children set
      stars = stars + star_count,
      quests_done = quests_done + case when passed then 1 else 0 end,
      balance_seconds = new_balance,
      earned_date = today,
      earned_seconds = earned + award
    where id = cid;

  insert into public.quest_log (child_id, lesson_id, subject, correct, total, seconds_awarded)
    values (cid, t.lesson_id, t.subject, p_correct, t.expected_total, award);

  res := jsonb_build_object(
    'passed', passed, 'stars', star_count, 'seconds_awarded', award,
    'capped', passed and award < full_award, 'balance_seconds', new_balance);
  update public.quest_tokens set result = res where id = t.id;
  return res::json;
end
$$;

create function public.spend_time(p_seconds int, p_batch uuid) returns int
language plpgsql security definer set search_path = public
as $$
declare
  cid uuid := public.device_child(true);
  spent int := least(greatest(coalesce(p_seconds, 0), 0), 120);
  new_balance int;
  inserted uuid;
begin
  if p_batch is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  delete from public.spend_batches where created_at < now() - interval '2 days';
  insert into public.spend_batches (batch_id, child_id) values (p_batch, cid)
    on conflict (batch_id) do nothing returning batch_id into inserted;
  if inserted is null then
    select balance_seconds into new_balance from public.children where id = cid;
    return new_balance;
  end if;
  update public.children set balance_seconds = greatest(0, balance_seconds - spent)
    where id = cid returning balance_seconds into new_balance;
  update public.devices set last_seen = now() where user_id = auth.uid();
  return new_balance;
end
$$;

-- ---------------------------------------------------------------------------
-- M4: rate limits and the global AI cap
-- ---------------------------------------------------------------------------
-- Returns true (and counts the event) while the caller is under p_limit events per p_window.
create function public.consume_rate(p_bucket text, p_limit int, p_window interval) returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  used int;
begin
  if p_bucket is null or char_length(p_bucket) not between 1 and 40
     or p_limit is null or p_limit < 1 or p_limit > 10000
     or p_window is null or p_window <= interval '0' or p_window > interval '1 day' then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text || ':' || p_bucket, 0));
  delete from public.rate_events where at < now() - interval '1 day';
  select count(*) into used from public.rate_events
    where user_id = uid and bucket = p_bucket and at > now() - p_window;
  if used >= p_limit then
    return false;
  end if;
  insert into public.rate_events (user_id, bucket) values (uid, p_bucket);
  return true;
end
$$;

-- Daily AI call budget: per author and (optionally) global. Counts only when both pass.
drop function public.consume_ai_call(int);
create function public.consume_ai_call(p_limit int default 20, p_global_limit int default null) returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  today date := (now() at time zone 'utc')::date;
  used int;
  global_used int;
begin
  insert into public.ai_usage (author_id, day, calls) values (uid, today, 0)
    on conflict (author_id, day) do nothing;
  select calls into used from public.ai_usage where author_id = uid and day = today for update;
  if used >= greatest(coalesce(p_limit, 20), 0) then
    return false;
  end if;
  if p_global_limit is not null then
    insert into public.ai_global_usage (day, calls) values (today, 0) on conflict (day) do nothing;
    select calls into global_used from public.ai_global_usage where day = today for update;
    if global_used >= greatest(p_global_limit, 0) then
      return false;
    end if;
    update public.ai_global_usage set calls = calls + 1 where day = today;
  end if;
  update public.ai_usage set calls = calls + 1 where author_id = uid and day = today;
  return true;
end
$$;

-- ---------------------------------------------------------------------------
-- L4: atomic re-ingest (security invoker: RLS applies)
-- ---------------------------------------------------------------------------
create function public.replace_material_chunks(p_material uuid, p_chunks jsonb) returns int
language plpgsql security invoker set search_path = public, extensions
as $$
declare
  inserted int;
begin
  if jsonb_typeof(p_chunks) <> 'array' or jsonb_array_length(p_chunks) > 400 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.materials m where m.id = p_material and m.author_id = auth.uid()) then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  delete from public.material_chunks where material_id = p_material;
  insert into public.material_chunks (material_id, author_id, chunk_index, content, embedding)
    select p_material, auth.uid(), (e.value ->> 'chunk_index')::int, e.value ->> 'content',
           (e.value ->> 'embedding')::extensions.vector(384)
    from jsonb_array_elements(p_chunks) e;
  get diagnostics inserted = row_count;
  return inserted;
end
$$;

-- ---------------------------------------------------------------------------
-- Function privileges (re-applied so new functions are closed to the signed-out role)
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

revoke execute on function public.record_pair_failure(uuid) from authenticated;
revoke execute on function public.assert_not_rate_limited(uuid) from authenticated;
revoke execute on function public.device_child(boolean) from authenticated;
revoke execute on function public.require_grownup() from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
revoke execute on function public.block_device_upgrade() from authenticated;
