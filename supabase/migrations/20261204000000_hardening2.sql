-- Minute Jar hardening, round 2 (engineering critique round 1, findings 1, 12, 19, 21, 22, 23).
-- Client contract stays stable. New error codes (all P0001, message = code):
--   too_many_children, too_many_classes, too_many_devices   (caps, on insert / pair_device)
--   rate_limited from kid_state and spend_time              (per-device fixed-window limit)
--   invalid_input from consume_rate for an unknown bucket, and from weekly_summary for an absurd week
-- activity_feed returns [] (not an error) for an out-of-range day.

-- ---------------------------------------------------------------------------
-- 1. Bounded date inputs (finding 1: weekly_summary('-infinity') pinned a connection for the whole timeout)
-- ---------------------------------------------------------------------------
-- The date-taking RPCs only ever read a single day (activity_feed), a week plus the week before it
-- (weekly_summary) or a fixed 28 days (child_insights), so no range can exceed 14 days once the anchor
-- date is finite and sane. list_requests clamps p_days to 120 (the retention window).

create or replace function public.streak_days_at(p_child uuid, p_day date) returns int
language plpgsql stable security definer set search_path = public
as $$
declare
  v_tz text := public.family_tz(p_child);
  v_days jsonb;
  v_passed date[];
  v_cutoff date := p_day - 400;
  v_d date := p_day;
  v_n int := 0;
  v_school boolean;
begin
  if p_day is null or p_day not between date '1900-01-01' and date '2200-01-01' then
    return 0;
  end if;
  select c.schedule -> 'schoolDays' into v_days from public.children c where c.id = p_child;
  select coalesce(array_agg(distinct (q.created_at at time zone v_tz)::date), '{}'::date[]) into v_passed
    from public.quest_log q
    where q.child_id = p_child and q.passed is true
      and q.created_at >= public.local_day_start(v_tz, v_cutoff)
      and q.created_at < public.local_day_start(v_tz, p_day + 1);
  while v_d >= v_cutoff loop
    if v_d = any (v_passed) then
      v_n := v_n + 1;
    else
      v_school := jsonb_array_length(v_days) = 0 or v_days @> to_jsonb(extract(isodow from v_d)::int);
      exit when v_school and v_d <> p_day;
    end if;
    v_d := v_d - 1;
  end loop;
  return v_n;
end
$$;
create or replace function public.weekly_summary(p_child uuid, p_week_start date) returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  v_tz text;
  v_a timestamptz;
  v_b timestamptz;
  v_cur jsonb;
  v_prev jsonb;
  v_days jsonb;
  v_subjects jsonb;
  v_skills jsonb;
  v_videos jsonb;
  v_requests jsonb;
begin
  if not exists (select 1 from public.children c where c.id = p_child and c.owner_id = uid) then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  if p_week_start is null or p_week_start not between date '2000-01-03' and date '2100-01-01'
     or extract(isodow from p_week_start) <> 1 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  v_tz := public.family_tz(p_child);
  v_a := public.local_day_start(v_tz, p_week_start);
  v_b := public.local_day_start(v_tz, p_week_start + 7);
  v_cur := public.week_totals(p_child, v_tz, p_week_start, p_week_start + 7);
  v_prev := public.week_totals(p_child, v_tz, p_week_start - 7, p_week_start);

  select jsonb_agg(jsonb_build_object(
      'date', to_char(g.d, 'YYYY-MM-DD'),
      'sets', coalesce(q.sets, 0), 'passed', coalesce(q.passed, 0),
      'earned_s', coalesce(q.earned, 0), 'played_s', coalesce(p.played, 0)) order by g.d)
    into v_days
    from (select p_week_start + i as d from generate_series(0, 6) i) g
    left join (
      select (created_at at time zone v_tz)::date as d, count(*)::int as sets,
             (count(*) filter (where passed is true))::int as passed, sum(seconds_awarded)::int as earned
      from public.quest_log where child_id = p_child and created_at >= v_a and created_at < v_b group by 1
    ) q on q.d = g.d
    left join (
      select (at at time zone v_tz)::date as d, sum((data ->> 'seconds')::int)::int as played
      from public.activity_events where child_id = p_child and kind = 'play' and at >= v_a and at < v_b group by 1
    ) p on p.d = g.d;

  select coalesce(jsonb_agg(jsonb_build_object('subject', s.subject, 'sets', s.sets, 'correct', s.correct, 'total', s.total)
                            order by s.subject), '[]'::jsonb)
    into v_subjects
    from (
      select subject, count(*)::int as sets, sum(correct)::int as correct, sum(total)::int as total
      from public.quest_log where child_id = p_child and created_at >= v_a and created_at < v_b group by subject
    ) s;

  select coalesce(jsonb_agg(jsonb_build_object('skill', s.skill, 'correct', s.correct, 'total', s.total)
                            order by s.correct::numeric / s.total, s.total desc, s.skill), '[]'::jsonb)
    into v_skills
    from (
      select x.value ->> 's' as skill, (count(*) filter (where (x.value ->> 'ok')::boolean))::int as correct, count(*)::int as total
      from public.quest_log q cross join lateral jsonb_array_elements(q.detail) x
      where q.child_id = p_child and q.created_at >= v_a and q.created_at < v_b and q.detail is not null
      group by 1 having count(*) >= 4
    ) s;

  select coalesce(jsonb_agg(jsonb_build_object('id', v.ref, 'title', v.title, 'seconds', v.seconds) order by v.seconds desc, v.ref collate "C"), '[]'::jsonb)
    into v_videos
    from (
      select e.data ->> 'ref' as ref, max(e.data ->> 'title') as title, sum((e.data ->> 'seconds')::int)::int as seconds
      from public.activity_events e
      where e.child_id = p_child and e.kind = 'play' and e.data ->> 'type' = 'video' and e.at >= v_a and e.at < v_b
      group by 1 order by 3 desc, (e.data ->> 'ref') collate "C" limit 3
    ) v;

  select jsonb_build_object('asked', count(*)::int,
           'approved', (count(*) filter (where status = 'approved'))::int,
           'denied', (count(*) filter (where status = 'denied'))::int)
    into v_requests
    from public.time_requests where child_id = p_child and created_at >= v_a and created_at < v_b;

  return jsonb_build_object(
    'week_start', to_char(p_week_start, 'YYYY-MM-DD'),
    'has_prev_data', (v_prev ->> 'sets')::int > 0,
    'totals', v_cur, 'prev_totals', v_prev,
    'days', v_days, 'subjects', v_subjects, 'skills', v_skills, 'videos', v_videos, 'requests', v_requests,
    'streak_days', public.streak_days_at(p_child, least(p_week_start + 6, public.family_day(p_child))))::json;
end
$$;
create or replace function public.activity_feed(p_child uuid default null, p_day date default null) returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  v_tz text;
  v_day date;
  v_result jsonb;
begin
  if p_child is not null and not exists (select 1 from public.children c where c.id = p_child and c.owner_id = uid) then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  select p.timezone into v_tz from public.profiles p where p.id = uid;
  v_day := coalesce(p_day, (now() at time zone v_tz)::date);
  perform public.expire_my_requests(uid);
  select coalesce(jsonb_agg(x.j order by x.at desc, x.id desc), '[]'::jsonb) into v_result
    from (
      select public.activity_json(e, c.nickname) as j, e.at as at, e.id as id
      from public.activity_events e join public.children c on c.id = e.child_id
      where c.owner_id = uid and (p_child is null or c.id = p_child)
        and e.at >= public.local_day_start(v_tz, v_day) and e.at < public.local_day_start(v_tz, v_day + 1)
      order by e.at desc, e.id desc
      limit 300
    ) x;
  return v_result::json;
end
$$;
-- ---------------------------------------------------------------------------
-- 2. Caps per owner / teacher / child, serialised with an advisory lock so a race cannot overshoot
-- ---------------------------------------------------------------------------
create function public.enforce_children_cap() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('cap:children:' || new.owner_id::text, 0));
  if (select count(*) from public.children c where c.owner_id = new.owner_id) >= 12 then
    raise exception 'too_many_children' using errcode = 'P0001';
  end if;
  return new;
end
$$;
create trigger children_cap before insert on public.children
  for each row execute function public.enforce_children_cap();

create function public.enforce_classes_cap() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('cap:classes:' || new.teacher_id::text, 0));
  if (select count(*) from public.classes c where c.teacher_id = new.teacher_id) >= 20 then
    raise exception 'too_many_classes' using errcode = 'P0001';
  end if;
  return new;
end
$$;
create trigger classes_cap before insert on public.classes
  for each row execute function public.enforce_classes_cap();

create function public.enforce_devices_cap() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('cap:devices:' || new.child_id::text, 0));
  if (select count(*) from public.devices d where d.child_id = new.child_id and d.user_id <> new.user_id) >= 6 then
    raise exception 'too_many_devices' using errcode = 'P0001';
  end if;
  return new;
end
$$;
create trigger devices_cap before insert or update of child_id on public.devices
  for each row execute function public.enforce_devices_cap();

-- ---------------------------------------------------------------------------
-- 3. consume_rate: only known buckets (2 000 made-up bucket names used to insert 2 000 rows)
-- ---------------------------------------------------------------------------
create or replace function public.consume_rate(p_bucket text, p_limit int, p_window interval) returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  used int;
begin
  if p_bucket is null or p_bucket not in ('delete-account', 'ingest-material', 'search-materials', 'generate-lesson')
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

-- ---------------------------------------------------------------------------
-- 4. Indexes: cleanups that scanned every tenant, and foreign keys without a covering index
-- ---------------------------------------------------------------------------
create index quest_tokens_expires_idx on public.quest_tokens (expires_at);
create index quest_tokens_lesson_idx on public.quest_tokens (lesson_id) where lesson_id is not null;
create index pair_attempts_at_idx on public.pair_attempts (at);
create index rate_events_at_idx on public.rate_events (at);
create index pairing_codes_expires_idx on public.pairing_codes (expires_at);
create index spend_batches_child_idx on public.spend_batches (child_id);
create index quest_log_lesson_idx on public.quest_log (lesson_id) where lesson_id is not null;
create index quest_log_passed_idx on public.quest_log (child_id, created_at) where passed;
create index time_requests_decided_by_idx on public.time_requests (decided_by) where decided_by is not null;
create index pairing_codes_created_by_idx on public.pairing_codes (created_by);
create index class_members_added_by_idx on public.class_members (added_by);
create index assignments_assigned_by_idx on public.assignments (assigned_by);
-- Append-only time columns: BRIN is tiny and serves the retention sweeps.
create index activity_events_at_brin on public.activity_events using brin (at);
create index quest_log_created_brin on public.quest_log using brin (created_at);

-- ---------------------------------------------------------------------------
-- 5. Per-device rate limit for the hot kid RPCs (a fixed window counter, one row per device and bucket)
-- ---------------------------------------------------------------------------
create table public.device_rate (
  user_id uuid not null references auth.users (id) on delete cascade,
  bucket text not null,
  window_start timestamptz not null default now(),
  n int not null default 0,
  primary key (user_id, bucket)
);
alter table public.device_rate enable row level security;
revoke all on public.device_rate from authenticated, anon;

-- Counts one call; raises rate_limited past p_limit calls per p_window. The raise rolls the increment back,
-- so the counter stays at the limit until the window ends (which is exactly the wanted behaviour).
create function public.device_hit(p_bucket text, p_limit int, p_window interval) returns void
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_n int;
begin
  insert into public.device_rate as r (user_id, bucket, window_start, n) values (uid, p_bucket, now(), 1)
    on conflict (user_id, bucket) do update
      set n = case when r.window_start <= now() - p_window then 1 else r.n + 1 end,
          window_start = case when r.window_start <= now() - p_window then now() else r.window_start end
    returning r.n into v_n;
  if v_n > p_limit then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
end
$$;

-- kid_state and spend_time keep their signatures: the bodies move to *_core and the public names rate limit first.
alter function public.kid_state() rename to kid_state_core;
alter function public.spend_time(int, uuid, text, text) rename to spend_time_core;

create function public.kid_state() returns json
language plpgsql security definer set search_path = public
as $$
begin
  perform public.device_child();
  perform public.device_hit('kid_state', 120, interval '1 minute');
  return public.kid_state_core();
end
$$;

create function public.spend_time(p_seconds int, p_batch uuid, p_kind text default null, p_ref text default null) returns int
language plpgsql security definer set search_path = public
as $$
begin
  perform public.device_child();
  perform public.device_hit('spend_time', 120, interval '1 minute');
  return public.spend_time_core(p_seconds, p_batch, p_kind, p_ref);
end
$$;

-- ---------------------------------------------------------------------------
-- 6. Ledger accuracy (finding 19): log the minutes that really entered the jar when it clamps at 24 h
-- ---------------------------------------------------------------------------
create or replace function public.add_bonus(p_child uuid, p_minutes int) returns int
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  old_balance int;
  new_balance int;
begin
  if not exists (select 1 from public.children c where c.id = p_child and c.owner_id = uid) then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 120 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  select balance_seconds into old_balance from public.children where id = p_child for update;
  update public.children set balance_seconds = least(86400, balance_seconds + p_minutes * 60)
    where id = p_child returning balance_seconds into new_balance;
  perform public.log_activity(p_child, 'bonus', 'parent', uid,
    jsonb_build_object('minutes', round((new_balance - old_balance) / 60.0)::int));
  return new_balance;
end
$$;

create or replace function public.decide_request(p_id uuid, p_approve boolean, p_minutes int default null) returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  r public.time_requests;
  v_granted int;
  v_actual int := 0;
  v_old int;
  v_balance int;
begin
  if p_approve is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  select t.* into r from public.time_requests t
    join public.children c on c.id = t.child_id
    where t.id = p_id and c.owner_id = uid;
  if r.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  -- Same lock order as the kid RPCs (child row first) so spending and approving cannot interleave badly.
  select c.balance_seconds into v_old from public.children c where c.id = r.child_id for update;
  update public.time_requests set status = 'expired'
    where id = p_id and status = 'pending' and expires_at <= now();
  select * into r from public.time_requests t where t.id = p_id for update;
  if r.status <> 'pending' then
    raise exception 'not_pending' using errcode = 'P0001', detail = r.status;
  end if;

  if p_approve then
    v_granted := coalesce(p_minutes, r.minutes);
    if v_granted < 1 or v_granted > 60 then
      raise exception 'invalid_input' using errcode = 'P0001';
    end if;
    update public.children set balance_seconds = least(86400, balance_seconds + v_granted * 60)
      where id = r.child_id returning balance_seconds into v_balance;
    v_actual := round((v_balance - v_old) / 60.0)::int;
    update public.time_requests
      set status = 'approved', granted_minutes = v_granted, decided_at = now(), decided_by = uid
      where id = p_id;
  else
    v_granted := null;
    v_balance := v_old;
    update public.time_requests
      set status = 'denied', granted_minutes = null, decided_at = now(), decided_by = uid
      where id = p_id;
  end if;

  perform public.log_activity(r.child_id, 'decision', 'parent', uid, jsonb_build_object(
    'request_id', r.id, 'approved', p_approve, 'minutes_requested', r.minutes,
    'minutes_granted', v_actual));
  return json_build_object(
    'status', case when p_approve then 'approved' else 'denied' end,
    'granted_minutes', v_granted, 'balance_seconds', v_balance);
end
$$;

-- ---------------------------------------------------------------------------
-- 7. Time zones the client cannot use (finding 21)
-- ---------------------------------------------------------------------------
create or replace function public.profiles_validate_tz() returns trigger
language plpgsql security definer set search_path = public, pg_catalog
as $$
begin
  if new.timezone ~ '^(posix|right)/' or new.timezone = 'Factory'
     or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.timezone) then
    raise exception 'invalid_timezone' using errcode = 'P0001';
  end if;
  return new;
end
$$;
update public.profiles set timezone = 'America/New_York' where timezone ~ '^(posix|right)/' or timezone = 'Factory';

-- ---------------------------------------------------------------------------
-- 8. Re-pairing a device leaves a trail for the family it left (finding 22)
-- ---------------------------------------------------------------------------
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
  -- Moving to a different family: delete first so the device_unlinked trigger records it for the old one.
  delete from public.devices where user_id = uid and child_id <> found_child;
  insert into public.devices (user_id, child_id, label)
    values (uid, found_child, clean_label)
    on conflict (user_id) do update
      set label = excluded.label, paired_at = now(), last_seen = now();
  perform public.log_activity(found_child, 'device_linked', 'system', null, jsonb_build_object('label', clean_label));
  return found_child;
end
$$;

-- ---------------------------------------------------------------------------
-- 9. Scheduled cleanup (the same deletes the hot paths do inline, off the request path)
-- ---------------------------------------------------------------------------
create function public.purge_expired() returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.quest_tokens where expires_at < now() - interval '1 day';
  delete from public.pair_attempts where at < now() - interval '1 day';
  delete from public.rate_events where at < now() - interval '1 day';
  delete from public.spend_batches where created_at < now() - interval '2 days';
  delete from public.pairing_codes where expires_at < now();
  delete from public.device_rate where window_start < now() - interval '1 day';
  delete from public.activity_events where at < now() - interval '120 days';
  update public.quest_log set detail = null where detail is not null and created_at < now() - interval '120 days';
end
$$;

-- pg_cron is optional (not every environment ships it): schedule the sweep when it is there, ignore otherwise.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('minutejar-purge-expired', '17 * * * *', 'select public.purge_expired()');
  end if;
exception when others then
  raise notice 'pg_cron not scheduled: %', sqlerrm;
end
$$;

-- ---------------------------------------------------------------------------
-- 10. Privileges for everything new (new functions default to executable by clients)
-- ---------------------------------------------------------------------------
revoke all on function public.enforce_children_cap() from public, anon, authenticated;
revoke all on function public.enforce_classes_cap() from public, anon, authenticated;
revoke all on function public.enforce_devices_cap() from public, anon, authenticated;
revoke all on function public.device_hit(text, int, interval) from public, anon, authenticated;
revoke all on function public.kid_state_core() from public, anon, authenticated;
revoke all on function public.spend_time_core(int, uuid, text, text) from public, anon, authenticated;
revoke all on function public.purge_expired() from public, anon, authenticated;
revoke all on function public.kid_state() from public, anon;
revoke all on function public.spend_time(int, uuid, text, text) from public, anon;
grant execute on function public.kid_state() to authenticated, service_role;
grant execute on function public.spend_time(int, uuid, text, text) to authenticated, service_role;
grant execute on function public.kid_state_core() to service_role;
grant execute on function public.spend_time_core(int, uuid, text, text) to service_role;
grant execute on function public.purge_expired() to service_role;
