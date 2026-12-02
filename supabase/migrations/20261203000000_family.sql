-- Minute Jar: family layer (see docs/overhaul/PRODUCT.md section 12 and docs/overhaul/API.md).
-- Time zones, schedules, pause, time requests, activity feed, weekly summary, word list.
-- Applies on top of the init + hardening migrations. Every table has RLS; clients never write the new tables.

-- ---------------------------------------------------------------------------
-- Small pure helpers
-- ---------------------------------------------------------------------------

-- ISO 8601 UTC string with millisecond precision; null in, null out. Used for every timestamp in RPC JSON.
create function public.iso_ts(p_ts timestamptz) returns text
language sql immutable set search_path = public
as $$ select to_char(p_ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;

-- Start of a family-local calendar day as an absolute instant.
create function public.local_day_start(p_tz text, p_day date) returns timestamptz
language sql stable set search_path = public
as $$ select p_day::timestamp at time zone p_tz $$;

-- ---------------------------------------------------------------------------
-- Validators (used by CHECK constraints, so they stay executable by clients)
-- ---------------------------------------------------------------------------

create function public.valid_hhmm(t jsonb) returns boolean
language sql immutable set search_path = public
as $$
  select coalesce(jsonb_typeof(t) = 'string' and (t #>> '{}') ~ '^([01][0-9]|2[0-3]):[0-5][05]$', false)
$$;

create function public.valid_day_window(w jsonb) returns boolean
language plpgsql immutable set search_path = public
as $$
declare
  p_from time;
  p_until time;
  p_bed time;
begin
  if jsonb_typeof(w) is distinct from 'object' then return false; end if;
  if (w - 'playFrom' - 'playUntil' - 'bedtime') <> '{}'::jsonb then return false; end if;
  if not (public.valid_hhmm(w -> 'playFrom') and public.valid_hhmm(w -> 'playUntil') and public.valid_hhmm(w -> 'bedtime')) then
    return false;
  end if;
  p_from := (w ->> 'playFrom')::time;
  p_until := (w ->> 'playUntil')::time;
  p_bed := (w ->> 'bedtime')::time;
  return p_from < p_until and p_until <= p_bed and p_bed between time '18:00' and time '23:30';
end
$$;

create function public.valid_schedule(s jsonb) returns boolean
language plpgsql immutable set search_path = public
as $$
declare
  wake_t time;
begin
  if jsonb_typeof(s) is distinct from 'object' or octet_length(s::text) > 600 then return false; end if;
  if (s - 'v' - 'enabled' - 'schoolDays' - 'school' - 'free' - 'wake') <> '{}'::jsonb then return false; end if;
  if jsonb_typeof(s -> 'v') is distinct from 'number' or (s ->> 'v') <> '1' then return false; end if;
  if jsonb_typeof(s -> 'enabled') is distinct from 'boolean' then return false; end if;
  if jsonb_typeof(s -> 'schoolDays') is distinct from 'array' or jsonb_array_length(s -> 'schoolDays') > 7 then
    return false;
  end if;
  if exists (
    select 1 from jsonb_array_elements(s -> 'schoolDays') d
    where jsonb_typeof(d) is distinct from 'number' or (d #>> '{}') !~ '^[1-7]$'
  ) then return false; end if;
  if (select count(distinct d #>> '{}') from jsonb_array_elements(s -> 'schoolDays') d)
     <> jsonb_array_length(s -> 'schoolDays') then
    return false;
  end if;
  if not public.valid_day_window(s -> 'school') or not public.valid_day_window(s -> 'free') then return false; end if;
  if not public.valid_hhmm(s -> 'wake') then return false; end if;
  wake_t := (s ->> 'wake')::time;
  return wake_t between time '05:00' and time '09:30';
end
$$;

create function public.valid_word_list(w jsonb) returns boolean
language plpgsql immutable set search_path = public
as $$
begin
  if jsonb_typeof(w) is distinct from 'array' or jsonb_array_length(w) > 30 then return false; end if;
  if exists (
    select 1 from jsonb_array_elements(w) e
    where jsonb_typeof(e) is distinct from 'string' or (e #>> '{}') !~ '^[a-z][a-z''-]{1,19}$'
  ) then return false; end if;
  return (select count(distinct e #>> '{}') from jsonb_array_elements(w) e) = jsonb_array_length(w);
end
$$;

-- Per-question detail sent with award_quest: [{s, ok, q, a, c}] and nothing else.
create function public.valid_quest_detail(d jsonb) returns boolean
language plpgsql immutable set search_path = public
as $$
begin
  if jsonb_typeof(d) is distinct from 'array' or jsonb_array_length(d) > 20 or octet_length(d::text) > 8192 then
    return false;
  end if;
  return not exists (
    select 1 from jsonb_array_elements(d) e
    where case
      when jsonb_typeof(e) is distinct from 'object' then true
      when (e - 's' - 'ok' - 'q' - 'a' - 'c') <> '{}'::jsonb then true
      when jsonb_typeof(e -> 's') is distinct from 'string' or (e ->> 's') !~ '^[a-z0-9_.]{1,40}$' then true
      when jsonb_typeof(e -> 'ok') is distinct from 'boolean' then true
      when jsonb_typeof(e -> 'q') is distinct from 'string' or char_length(e ->> 'q') > 140 or (e ->> 'q') ~ '[<>]' then true
      when jsonb_typeof(e -> 'a') is distinct from 'string' or char_length(e ->> 'a') > 80 or (e ->> 'a') ~ '[<>]' then true
      when jsonb_typeof(e -> 'c') is distinct from 'string' or char_length(e ->> 'c') > 80 or (e ->> 'c') ~ '[<>]' then true
      else false
    end
  );
end
$$;

-- settings gains the optional `subjects` key (1..4 distinct values; missing = all four).
create or replace function public.valid_settings(s jsonb) returns boolean
language sql immutable set search_path = public
as $$
  select jsonb_typeof(s) = 'object'
    and public.setting_in_range(s, 'minutesPerQuest', 1, 60)
    and public.setting_in_range(s, 'dailyMaxMinutes', 5, 300)
    and public.setting_in_range(s, 'questionsPerQuest', 3, 10)
    and public.setting_in_range(s, 'passMark', 1, 10)
    and public.setting_in_range(s, 'difficulty', 1, 3)
    and (
      not (s ? 'subjects')
      or case
           when jsonb_typeof(s -> 'subjects') = 'array' then
             jsonb_array_length(s -> 'subjects') between 1 and 4
             and not exists (
               select 1 from jsonb_array_elements(s -> 'subjects') e
               where jsonb_typeof(e) <> 'string' or (e #>> '{}') not in ('math', 'spelling', 'reading', 'patterns')
             )
             and (select count(distinct e #>> '{}') from jsonb_array_elements(s -> 'subjects') e)
                 = jsonb_array_length(s -> 'subjects')
           else false
         end
    )
$$;

-- ---------------------------------------------------------------------------
-- profiles / children additions
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column timezone text not null default 'America/New_York',
  add column teaching boolean not null default false,
  add column onboarded boolean not null default false;

create function public.profiles_validate_tz() returns trigger
language plpgsql security definer set search_path = public, pg_catalog
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.timezone) then
    raise exception 'invalid_timezone' using errcode = 'P0001';
  end if;
  return new;
end
$$;

create trigger profiles_validate_tz before insert or update of timezone on public.profiles
  for each row execute function public.profiles_validate_tz();

-- Grown-ups may change only these profile columns (never id / created_at).
revoke update on public.profiles from authenticated;
grant update (display_name, timezone, teaching, onboarded) on public.profiles to authenticated;

alter table public.children
  add column schedule jsonb not null default '{"v":1,"enabled":false,"schoolDays":[1,2,3,4,5],"school":{"playFrom":"15:00","playUntil":"19:30","bedtime":"20:00"},"free":{"playFrom":"08:00","playUntil":"19:30","bedtime":"20:30"},"wake":"07:00"}'::jsonb,
  add column word_list jsonb not null default '[]'::jsonb,
  add column locked_until timestamptz,
  add column created_at timestamptz not null default now();

alter table public.children add constraint children_schedule_valid check (public.valid_schedule(schedule));
alter table public.children add constraint children_word_list_valid check (public.valid_word_list(word_list));

-- Existing rows: creation time = last update (best available), so "oldest child first" is stable.
update public.children set created_at = updated_at;

-- The SQL never hard-codes video ids any more; the client adds defaults when it creates a child.
alter table public.children alter column videos set default '[]'::jsonb;

-- Grown-ups edit rules, schedule, word list, videos and the name directly; everything else on a child row
-- (balance, stars, ledger, pause state) changes only through RPCs, so time cannot be minted or erased by a client.
revoke insert, update on public.children from authenticated;
grant insert (id, owner_id, nickname, avatar, settings, schedule, word_list, videos) on public.children to authenticated;
grant update (nickname, avatar, settings, schedule, word_list, videos) on public.children to authenticated;

alter table public.quest_log
  add column passed boolean,
  add column detail jsonb;
alter table public.quest_log add constraint quest_log_detail_valid
  check (detail is null or public.valid_quest_detail(detail));
update public.quest_log q set passed = (q.correct >= least(4, q.total)) where q.passed is null;

-- ---------------------------------------------------------------------------
-- Time zone helpers
-- ---------------------------------------------------------------------------

create function public.family_tz(p_child uuid) returns text
language sql stable security definer set search_path = public
as $$
  select p.timezone from public.children c join public.profiles p on p.id = c.owner_id where c.id = p_child
$$;

create function public.family_day(p_child uuid, p_at timestamptz default now()) returns date
language sql stable security definer set search_path = public
as $$ select (p_at at time zone public.family_tz(p_child))::date $$;

-- ---------------------------------------------------------------------------
-- JSON diff helpers (rules audit)
-- ---------------------------------------------------------------------------

-- Flatten nested objects to dotted keys; arrays and scalars are leaves.
create function public.jsonb_flatten(j jsonb, prefix text default '') returns table (k text, v jsonb)
language plpgsql immutable set search_path = public
as $$
declare
  e record;
begin
  if jsonb_typeof(j) = 'object' then
    for e in select t.key, t.value from jsonb_each(j) t loop
      if jsonb_typeof(e.value) = 'object' then
        return query select f.k, f.v from public.jsonb_flatten(e.value, prefix || e.key || '.') f;
      else
        k := prefix || e.key;
        v := e.value;
        return next;
      end if;
    end loop;
  end if;
end
$$;

-- [{key, from, to}] for every flattened key whose value differs (missing = null).
create function public.jsonb_diff_flat(p_old jsonb, p_new jsonb) returns jsonb
language sql immutable set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', coalesce(n.k, o.k), 'from', o.v, 'to', n.v) order by coalesce(n.k, o.k)),
                  '[]'::jsonb)
  from public.jsonb_flatten(p_old) o
  full join public.jsonb_flatten(p_new) n on n.k = o.k
  where o.v is distinct from n.v
$$;

-- Keep an audit payload under the activity_events size check by dropping trailing changes.
create function public.cap_changes(p_changes jsonb) returns jsonb
language plpgsql immutable set search_path = public
as $$
declare
  total int := jsonb_array_length(p_changes);
  n int := total;
  candidate jsonb;
begin
  loop
    candidate := jsonb_build_object('changes',
      (select coalesce(jsonb_agg(x.value order by x.ord), '[]'::jsonb)
         from jsonb_array_elements(p_changes) with ordinality as x(value, ord) where x.ord <= n));
    if n < total then
      candidate := candidate || jsonb_build_object('truncated', true);
    end if;
    exit when pg_column_size(candidate) <= 1200 or n <= 1;
    n := n - 1;
  end loop;
  return candidate;
end
$$;

-- ---------------------------------------------------------------------------
-- activity_events (written only by RPCs and triggers)
-- ---------------------------------------------------------------------------

create table public.activity_events (
  id bigserial primary key,
  child_id uuid not null references public.children (id) on delete cascade,
  at timestamptz not null default now(),
  ended_at timestamptz,
  kind text not null check (kind in ('practice', 'play', 'bonus', 'request', 'decision', 'pause', 'resume',
                                     'pause_ended', 'rules', 'words', 'device_linked', 'device_unlinked')),
  actor text not null check (actor in ('child', 'parent', 'system')),
  actor_id uuid,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 1500)
);
create index activity_events_child_at_idx on public.activity_events (child_id, at desc);
create index activity_events_play_idx on public.activity_events (child_id, kind, ended_at desc) where kind = 'play';

alter table public.activity_events enable row level security;
revoke all on public.activity_events from authenticated, anon;
revoke all on sequence public.activity_events_id_seq from authenticated, anon;
grant select on public.activity_events to authenticated;

create policy activity_select on public.activity_events for select to authenticated
  using (public.owns_child(child_id));
create policy activity_no_device_select on public.activity_events as restrictive for select to authenticated
  using (not public.is_anon() and not public.is_device());

create function public.log_activity(
  p_child uuid, p_kind text, p_actor text, p_actor_id uuid, p_data jsonb,
  p_at timestamptz default now(), p_ended timestamptz default null
) returns bigint
language sql security definer set search_path = public
as $$
  insert into public.activity_events (child_id, at, ended_at, kind, actor, actor_id, data)
  values (p_child, p_at, p_ended, p_kind, p_actor, p_actor_id, coalesce(p_data, '{}'::jsonb))
  returning id
$$;

-- ---------------------------------------------------------------------------
-- time_requests
-- ---------------------------------------------------------------------------

create table public.time_requests (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  minutes int not null check (minutes in (5, 10, 15)),
  reason text not null check (reason in ('finish_video', 'finish_game', 'weekend', 'with_friend', 'something_else')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'denied', 'expired', 'cancelled')),
  granted_minutes int check (granted_minutes between 1 and 60),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes',
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null
);
create index time_requests_child_idx on public.time_requests (child_id, created_at desc);
create unique index time_requests_one_pending on public.time_requests (child_id) where status = 'pending';

alter table public.time_requests enable row level security;
revoke all on public.time_requests from authenticated, anon;
grant select on public.time_requests to authenticated;

create policy time_requests_select on public.time_requests for select to authenticated
  using (public.owns_child(child_id) or public.is_paired_child(child_id));

create function public.request_json(r public.time_requests) returns jsonb
language sql immutable set search_path = public
as $$
  select jsonb_build_object(
    'id', r.id, 'child_id', r.child_id, 'minutes', r.minutes, 'reason', r.reason, 'status', r.status,
    'granted_minutes', r.granted_minutes, 'created_at', public.iso_ts(r.created_at),
    'expires_at', public.iso_ts(r.expires_at), 'decided_at', public.iso_ts(r.decided_at))
$$;

create function public.expire_requests(p_child uuid) returns void
language sql security definer set search_path = public
as $$
  update public.time_requests set status = 'expired'
  where child_id = p_child and status = 'pending' and expires_at <= now()
$$;

create function public.expire_my_requests(p_owner uuid) returns void
language sql security definer set search_path = public
as $$
  update public.time_requests t set status = 'expired'
  from public.children c
  where t.child_id = c.id and c.owner_id = p_owner and t.status = 'pending' and t.expires_at <= now()
$$;

-- ---------------------------------------------------------------------------
-- Play state (single source of truth for "can they play right now")
-- ---------------------------------------------------------------------------

-- Deterministic core: the state at an arbitrary instant (tests and play_state use it).
create function public.play_state_at(p_child uuid, p_at timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  c public.children;
  v_tz text;
  v_local timestamp;
  v_date date;
  v_time time;
  v_sched jsonb;
  v_enabled boolean;
  v_wake time;
  v_win jsonb;
  v_next_win jsonb;
  v_block text := 'ok';
  v_until timestamptz := null;
begin
  select * into c from public.children where id = p_child;
  if c.id is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  v_tz := public.family_tz(p_child);
  v_local := p_at at time zone v_tz;
  v_date := v_local::date;
  v_time := v_local::time;
  v_sched := c.schedule;
  v_enabled := coalesce((v_sched ->> 'enabled')::boolean, false);

  if v_enabled then
    v_wake := (v_sched ->> 'wake')::time;
    v_win := case when v_sched -> 'schoolDays' @> to_jsonb(extract(isodow from v_date)::int)
                  then v_sched -> 'school' else v_sched -> 'free' end;
    if v_time >= (v_win ->> 'bedtime')::time or v_time < v_wake then
      v_block := 'bedtime';
      v_until := ((case when v_time < v_wake then v_date else v_date + 1 end) + v_wake) at time zone v_tz;
    end if;
  end if;

  if v_block = 'ok' and c.locked and (c.locked_until is null or c.locked_until > p_at) then
    v_block := 'paused';
    v_until := c.locked_until;
  end if;

  if v_block = 'ok' and v_enabled then
    if v_time < (v_win ->> 'playFrom')::time then
      v_block := 'before_window';
      v_until := (v_date + (v_win ->> 'playFrom')::time) at time zone v_tz;
    elsif v_time >= (v_win ->> 'playUntil')::time then
      v_block := 'after_window';
      v_next_win := case when v_sched -> 'schoolDays' @> to_jsonb(extract(isodow from v_date + 1)::int)
                         then v_sched -> 'school' else v_sched -> 'free' end;
      v_until := ((v_date + 1) + (v_next_win ->> 'playFrom')::time) at time zone v_tz;
    end if;
  end if;

  if v_block = 'ok' and c.balance_seconds = 0 then
    v_block := 'empty';
    v_until := null;
  end if;

  return jsonb_build_object(
    'can_play', v_block = 'ok',
    'can_practice', v_block <> 'bedtime',
    'block', v_block,
    'until', public.iso_ts(v_until));
end
$$;

create function public.play_state(p_child uuid) returns json
language sql stable security definer set search_path = public
as $$ select public.play_state_at(p_child, now())::json $$;

-- ---------------------------------------------------------------------------
-- Pause end, streaks
-- ---------------------------------------------------------------------------

-- play_state is stable and cannot write, so a pause that ran out is cleaned up (and logged) lazily here.
create function public.finish_expired_pause(p_child uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  perform set_config('mj.via_rpc', '1', true);
  update public.children set locked = false, locked_until = null
    where id = p_child and locked and locked_until is not null and locked_until <= now();
  get diagnostics n = row_count;
  perform set_config('mj.via_rpc', '0', true);
  if n > 0 then
    perform public.log_activity(p_child, 'pause_ended', 'system', null, '{}'::jsonb);
  end if;
end
$$;

-- Consecutive school days (per schedule.schoolDays; an empty set means every day counts) with at least one passed
-- set, ending at p_day or the day before. A non-school day with a pass adds one; without a pass it never breaks.
create function public.streak_days_at(p_child uuid, p_day date) returns int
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

-- ---------------------------------------------------------------------------
-- Activity JSON
-- ---------------------------------------------------------------------------

create function public.activity_json(e public.activity_events, p_nickname text) returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'id', e.id, 'child_id', e.child_id, 'nickname', p_nickname,
    'at', public.iso_ts(e.at), 'ended_at', public.iso_ts(e.ended_at),
    'kind', e.kind, 'actor', e.actor, 'actor_id', e.actor_id,
    'data', case
      when e.kind = 'practice' then
        e.data || jsonb_build_object('detail',
          (select q.detail from public.quest_log q where q.id = (e.data ->> 'quest_log_id')::bigint))
      when e.kind = 'request' then
        e.data || coalesce(
          (select jsonb_build_object('status', r.status, 'granted_minutes', r.granted_minutes)
             from public.time_requests r where r.id = (e.data ->> 'request_id')::uuid),
          '{}'::jsonb)
      else e.data
    end)
$$;

-- ---------------------------------------------------------------------------
-- Triggers: rules / words / pause audit, device link audit
-- ---------------------------------------------------------------------------

create function public.children_audit() returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_actor text := case when auth.uid() is null then 'system' else 'parent' end;
  v_all jsonb := '["math","spelling","reading","patterns"]'::jsonb;
  v_old jsonb;
  v_new jsonb;
  v_changes jsonb;
begin
  if old.settings is distinct from new.settings or old.schedule is distinct from new.schedule then
    v_old := (case when old.settings ? 'subjects' then old.settings else old.settings || jsonb_build_object('subjects', v_all) end);
    v_new := (case when new.settings ? 'subjects' then new.settings else new.settings || jsonb_build_object('subjects', v_all) end);
    v_changes := public.jsonb_diff_flat(v_old, v_new)
              || public.jsonb_diff_flat(jsonb_build_object('schedule', old.schedule), jsonb_build_object('schedule', new.schedule));
    if jsonb_array_length(v_changes) > 0 then
      perform public.log_activity(new.id, 'rules', v_actor, auth.uid(), public.cap_changes(v_changes));
    end if;
  end if;
  if old.word_list is distinct from new.word_list then
    perform public.log_activity(new.id, 'words', v_actor, auth.uid(),
      jsonb_build_object('count', jsonb_array_length(new.word_list)));
  end if;
  if old.locked is distinct from new.locked and coalesce(current_setting('mj.via_rpc', true), '') <> '1' then
    if new.locked then
      perform public.log_activity(new.id, 'pause', v_actor, auth.uid(),
        jsonb_build_object('until', public.iso_ts(new.locked_until), 'mode', 'indefinite'));
    else
      perform public.log_activity(new.id, 'resume', v_actor, auth.uid(), '{}'::jsonb);
    end if;
  end if;
  return null;
end
$$;

create trigger children_audit after update on public.children
  for each row execute function public.children_audit();

create function public.devices_after_delete() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  -- A cascade from a deleted child (or account) removes the child first: nothing to log against then.
  if exists (select 1 from public.children c where c.id = old.child_id) then
    perform public.log_activity(old.child_id, 'device_unlinked', 'system', null, jsonb_build_object('label', old.label));
  end if;
  return null;
end
$$;

create trigger devices_after_delete after delete on public.devices
  for each row execute function public.devices_after_delete();

-- pair_device: same behaviour as before, plus a device_linked event.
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
  insert into public.devices (user_id, child_id, label)
    values (uid, found_child, clean_label)
    on conflict (user_id) do update
      set child_id = excluded.child_id, label = excluded.label, paired_at = now(), last_seen = now();
  perform public.log_activity(found_child, 'device_linked', 'system', null, jsonb_build_object('label', clean_label));
  return found_child;
end
$$;

-- ---------------------------------------------------------------------------
-- kid_state
-- ---------------------------------------------------------------------------

create or replace function public.kid_state() returns json
language plpgsql security definer set search_path = public
as $$
declare
  cid uuid := public.device_child();
  child_json json;
  lessons_json json;
  v_tz text;
  v_today date;
  v_a timestamptz;
  v_b timestamptz;
  v_parent text;
  v_earned int;
  v_pending json;
  v_last json;
  v_req_today int;
begin
  update public.devices set last_seen = now() where user_id = auth.uid();
  perform public.finish_expired_pause(cid);
  perform public.expire_requests(cid);

  v_tz := public.family_tz(cid);
  v_today := (now() at time zone v_tz)::date;
  v_a := public.local_day_start(v_tz, v_today);
  v_b := public.local_day_start(v_tz, v_today + 1);

  select json_build_object(
      'id', c.id, 'nickname', c.nickname, 'avatar', c.avatar, 'settings', c.settings,
      'videos', c.videos, 'balance_seconds', c.balance_seconds, 'earned_date', c.earned_date,
      'earned_seconds', c.earned_seconds, 'stars', c.stars, 'quests_done', c.quests_done,
      'locked', c.locked, 'locked_until', public.iso_ts(c.locked_until),
      'schedule', c.schedule, 'word_list', c.word_list),
    case when c.earned_date = v_today then c.earned_seconds else 0 end
    into child_json, v_earned
    from public.children c where c.id = cid;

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

  select coalesce(nullif(btrim(p.display_name), ''), 'your grown-up') into v_parent
    from public.children c join public.profiles p on p.id = c.owner_id where c.id = cid;

  select public.request_json(r)::json into v_pending
    from public.time_requests r where r.child_id = cid and r.status = 'pending';
  select public.request_json(r)::json into v_last
    from public.time_requests r
    where r.child_id = cid and r.created_at > now() - interval '24 hours'
    order by r.created_at desc limit 1;
  select count(*)::int into v_req_today from public.time_requests r
    where r.child_id = cid and r.created_at >= v_a and r.created_at < v_b;

  return json_build_object(
    'child', child_json,
    'lessons', lessons_json,
    'family', json_build_object('timezone', v_tz, 'parent_name', v_parent),
    'play_state', public.play_state(cid),
    'streak_days', public.streak_days_at(cid, v_today),
    'earned_today_seconds', v_earned,
    'pending_request', v_pending,
    'last_request', v_last,
    'requests_today', v_req_today,
    'server_now', public.iso_ts(now()));
end
$$;

-- ---------------------------------------------------------------------------
-- start_quest: bedtime and disabled subjects
-- ---------------------------------------------------------------------------

create or replace function public.start_quest(p_subject text, p_lesson uuid default null) returns json
language plpgsql security definer set search_path = public
as $$
declare
  cid uuid := public.device_child();
  per_quest int;
  total int;
  lesson_ref uuid := null;
  token uuid;
  v_settings jsonb;
begin
  if p_subject is null or p_subject not in ('math', 'spelling', 'reading', 'patterns', 'lesson') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  if public.play_state(cid) ->> 'block' = 'bedtime' then
    raise exception 'bedtime' using errcode = 'P0001';
  end if;
  select c.settings into v_settings from public.children c where c.id = cid;
  if p_subject <> 'lesson' and v_settings ? 'subjects' and not (v_settings -> 'subjects' @> to_jsonb(p_subject)) then
    raise exception 'subject_off' using errcode = 'P0001';
  end if;
  delete from public.quest_tokens where expires_at < now() - interval '1 day';
  if (select count(*) from public.quest_tokens t where t.child_id = cid and t.started_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  per_quest := (v_settings ->> 'questionsPerQuest')::int;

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

-- ---------------------------------------------------------------------------
-- award_quest: family-local day, pass/detail, activity, streak
-- ---------------------------------------------------------------------------

drop function public.award_quest(uuid, int);

create function public.award_quest(p_quest uuid, p_correct int, p_detail jsonb default null) returns json
language plpgsql security definer set search_path = public
as $$
declare
  cid uuid := public.device_child(true);
  t public.quest_tokens;
  c public.children;
  v_today date;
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
  v_has_detail boolean := p_detail is not null and p_detail <> 'null'::jsonb;
  v_log_id bigint;
  v_lesson_title text;
  v_streak int;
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
  if v_has_detail then
    if not public.valid_quest_detail(p_detail)
       or jsonb_array_length(p_detail) <> t.expected_total
       or (select count(*) from jsonb_array_elements(p_detail) e where e ->> 'ok' = 'true') <> p_correct then
      raise exception 'invalid_input' using errcode = 'P0001';
    end if;
  end if;

  v_today := public.family_day(cid);
  select * into c from public.children where id = cid;
  minutes := (c.settings ->> 'minutesPerQuest')::int;
  daily_max := (c.settings ->> 'dailyMaxMinutes')::int;
  pass_mark := (c.settings ->> 'passMark')::int;
  earned := case when c.earned_date = v_today then c.earned_seconds else 0 end;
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
      earned_date = v_today,
      earned_seconds = earned + award
    where id = cid;

  insert into public.quest_log (child_id, lesson_id, subject, correct, total, seconds_awarded, passed, detail)
    values (cid, t.lesson_id, t.subject, p_correct, t.expected_total, award, passed,
            case when v_has_detail then p_detail else null end)
    returning id into v_log_id;

  select left(l.title, 60) into v_lesson_title from public.lessons l where l.id = t.lesson_id;
  perform public.log_activity(cid, 'practice', 'child', null, jsonb_strip_nulls(jsonb_build_object(
    'subject', t.subject, 'lesson_id', t.lesson_id, 'lesson_title', v_lesson_title,
    'correct', p_correct, 'total', t.expected_total, 'passed', passed,
    'seconds_awarded', award, 'capped', passed and award < full_award, 'quest_log_id', v_log_id)));

  -- Bounded retention (120 days): a few rows per call so no single request does unbounded work.
  delete from public.activity_events where ctid in (
    select e.ctid from public.activity_events e
    where e.child_id = cid and e.at < now() - interval '120 days' limit 200);
  update public.quest_log set detail = null where ctid in (
    select q.ctid from public.quest_log q
    where q.child_id = cid and q.detail is not null and q.created_at < now() - interval '120 days' limit 200);

  v_streak := public.streak_days_at(cid, v_today);
  res := jsonb_build_object(
    'passed', passed, 'stars', star_count, 'seconds_awarded', award,
    'capped', passed and award < full_award, 'balance_seconds', new_balance,
    'streak_days', v_streak, 'earned_today_seconds', earned + award);
  update public.quest_tokens set result = res where id = t.id;
  return res::json;
end
$$;

-- ---------------------------------------------------------------------------
-- spend_time: play sessions
-- ---------------------------------------------------------------------------

drop function public.spend_time(int, uuid);

create function public.spend_time(p_seconds int, p_batch uuid, p_kind text default null, p_ref text default null) returns int
language plpgsql security definer set search_path = public
as $$
declare
  cid uuid := public.device_child(true);
  spent int := least(greatest(coalesce(p_seconds, 0), 0), 120);
  new_balance int;
  inserted uuid;
  v_title text;
  v_ref_ok boolean := false;
  v_event bigint;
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

  -- The time is always spent; the kind/ref only decide whether it shows in the activity feed.
  if spent > 0 and p_kind is not null and p_ref is not null then
    if p_kind = 'video' and p_ref ~ '^[A-Za-z0-9_-]{11}$' then
      select left(v ->> 'title', 100) into v_title
        from public.children c, jsonb_array_elements(c.videos) v
        where c.id = cid and v ->> 'id' = p_ref limit 1;
      v_ref_ok := v_title is not null;
    elsif p_kind = 'game' and p_ref in ('pairs', 'toggle') then
      v_title := case p_ref when 'pairs' then 'Pairs' else 'Toggle' end;
      v_ref_ok := true;
    end if;
    if v_ref_ok then
      select e.id into v_event from public.activity_events e
        where e.child_id = cid and e.kind = 'play' and e.data ->> 'ref' = p_ref
          and e.ended_at > now() - interval '120 seconds'
        order by e.ended_at desc limit 1 for update;
      if v_event is not null then
        update public.activity_events
          set ended_at = now(),
              data = jsonb_set(data, '{seconds}', to_jsonb((data ->> 'seconds')::int + spent))
          where id = v_event;
      else
        perform public.log_activity(cid, 'play', 'child', null,
          jsonb_build_object('type', p_kind, 'ref', p_ref, 'title', v_title, 'seconds', spent),
          now() - spent * interval '1 second', now());
      end if;
    end if;
  end if;
  return new_balance;
end
$$;

-- ---------------------------------------------------------------------------
-- add_bonus: logs an activity event
-- ---------------------------------------------------------------------------

create or replace function public.add_bonus(p_child uuid, p_minutes int) returns int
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
  perform public.log_activity(p_child, 'bonus', 'parent', uid, jsonb_build_object('minutes', p_minutes));
  return new_balance;
end
$$;

-- ---------------------------------------------------------------------------
-- Time request RPCs
-- ---------------------------------------------------------------------------

create function public.request_time(p_minutes int, p_reason text) returns json
language plpgsql security definer set search_path = public
as $$
declare
  cid uuid := public.device_child(true);
  r public.time_requests;
  v_tz text;
  v_today date;
  v_state jsonb;
  v_balance int;
begin
  if p_minutes is null or p_minutes not in (5, 10, 15)
     or p_reason is null or p_reason not in ('finish_video', 'finish_game', 'weekend', 'with_friend', 'something_else') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform public.expire_requests(cid);
  select * into r from public.time_requests t where t.child_id = cid and t.status = 'pending';
  if r.id is not null then
    return public.request_json(r)::json;
  end if;

  v_state := public.play_state_at(cid, now());
  select c.balance_seconds into v_balance from public.children c where c.id = cid;
  if v_state ->> 'block' not in ('ok', 'empty') or v_balance >= 300 then
    raise exception 'not_now' using errcode = 'P0001';
  end if;

  v_tz := public.family_tz(cid);
  v_today := (now() at time zone v_tz)::date;
  if (select count(*) from public.time_requests t
        where t.child_id = cid
          and t.created_at >= public.local_day_start(v_tz, v_today)
          and t.created_at < public.local_day_start(v_tz, v_today + 1)) >= 5 then
    raise exception 'daily_limit' using errcode = 'P0001';
  end if;

  insert into public.time_requests (child_id, minutes, reason) values (cid, p_minutes, p_reason) returning * into r;
  perform public.log_activity(cid, 'request', 'child', null,
    jsonb_build_object('request_id', r.id, 'minutes', p_minutes, 'reason', p_reason));
  return public.request_json(r)::json;
end
$$;

create function public.cancel_request(p_id uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare
  cid uuid := public.device_child(true);
  n int;
begin
  update public.time_requests set status = 'cancelled'
    where id = p_id and child_id = cid and status = 'pending';
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
end
$$;

create function public.decide_request(p_id uuid, p_approve boolean, p_minutes int default null) returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  r public.time_requests;
  v_granted int;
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
  perform 1 from public.children c where c.id = r.child_id for update;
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
    update public.time_requests
      set status = 'approved', granted_minutes = v_granted, decided_at = now(), decided_by = uid
      where id = p_id;
  else
    v_granted := null;
    select c.balance_seconds into v_balance from public.children c where c.id = r.child_id;
    update public.time_requests
      set status = 'denied', granted_minutes = null, decided_at = now(), decided_by = uid
      where id = p_id;
  end if;

  perform public.log_activity(r.child_id, 'decision', 'parent', uid, jsonb_build_object(
    'request_id', r.id, 'approved', p_approve, 'minutes_requested', r.minutes,
    'minutes_granted', coalesce(v_granted, 0)));
  return json_build_object(
    'status', case when p_approve then 'approved' else 'denied' end,
    'granted_minutes', v_granted, 'balance_seconds', v_balance);
end
$$;

create function public.list_requests(p_days int default 30) returns setof json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  v_days int := least(greatest(coalesce(p_days, 30), 1), 120);
begin
  perform public.expire_my_requests(uid);
  return query
    select (public.request_json(t) || jsonb_build_object('nickname', c.nickname))::json
    from public.time_requests t join public.children c on c.id = t.child_id
    where c.owner_id = uid and t.created_at > now() - v_days * interval '1 day'
    order by t.created_at desc
    limit 500;
end
$$;

-- ---------------------------------------------------------------------------
-- Pause
-- ---------------------------------------------------------------------------

create function public.set_pause(p_child uuid, p_mode text) returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  c public.children;
  v_tz text;
  v_local timestamp;
  v_wake time;
  v_cand timestamp;
  v_until timestamptz := null;
  v_lock boolean := true;
begin
  select * into c from public.children x where x.id = p_child and x.owner_id = uid for update;
  if c.id is null then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  if p_mode is null or p_mode not in ('hour', 'tomorrow', 'indefinite', 'off') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;

  if p_mode = 'hour' then
    v_until := now() + interval '1 hour';
  elsif p_mode = 'tomorrow' then
    v_tz := public.family_tz(p_child);
    v_local := now() at time zone v_tz;
    v_wake := coalesce((c.schedule ->> 'wake')::time, time '07:00');
    v_cand := v_local::date + v_wake;
    if v_cand <= v_local then
      v_cand := v_cand + interval '1 day';
    end if;
    v_until := v_cand at time zone v_tz;
  elsif p_mode = 'off' then
    v_lock := false;
  end if;

  perform set_config('mj.via_rpc', '1', true);
  update public.children set locked = v_lock, locked_until = v_until where id = p_child returning * into c;
  perform set_config('mj.via_rpc', '0', true);

  if v_lock then
    perform public.log_activity(p_child, 'pause', 'parent', uid,
      jsonb_build_object('until', public.iso_ts(v_until), 'mode', p_mode));
  else
    perform public.log_activity(p_child, 'resume', 'parent', uid, '{}'::jsonb);
  end if;
  return to_json(c);
end
$$;

-- ---------------------------------------------------------------------------
-- Read models for the parent app
-- ---------------------------------------------------------------------------

create function public.child_today(p_child uuid) returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  c public.children;
  v_tz text := public.family_tz(p_child);
  v_today date := (now() at time zone public.family_tz(p_child))::date;
  v_a timestamptz := public.local_day_start(public.family_tz(p_child), v_today);
  v_b timestamptz := public.local_day_start(public.family_tz(p_child), v_today + 1);
  v_sets int; v_passed int; v_correct int; v_total int;
  v_played int; v_given int;
  v_status text;
  v_detail jsonb := '{}'::jsonb;
  v_last_seen timestamptz;
  v_title text;
  v_subject text;
  v_pending jsonb;
  v_recent jsonb;
begin
  select * into c from public.children where id = p_child;

  select count(*)::int, (count(*) filter (where q.passed is true))::int,
         coalesce(sum(q.correct), 0)::int, coalesce(sum(q.total), 0)::int
    into v_sets, v_passed, v_correct, v_total
    from public.quest_log q where q.child_id = p_child and q.created_at >= v_a and q.created_at < v_b;

  select coalesce(sum((e.data ->> 'seconds')::int) filter (where e.kind = 'play'), 0)::int,
         (coalesce(sum((e.data ->> 'minutes')::int) filter (where e.kind = 'bonus'), 0)
          + coalesce(sum((e.data ->> 'minutes_granted')::int) filter (where e.kind = 'decision'), 0)) * 60
    into v_played, v_given
    from public.activity_events e where e.child_id = p_child and e.at >= v_a and e.at < v_b;

  select max(d.last_seen) into v_last_seen from public.devices d where d.child_id = p_child;
  select e.data ->> 'title' into v_title from public.activity_events e
    where e.child_id = p_child and e.kind = 'play' and e.ended_at > now() - interval '90 seconds'
    order by e.ended_at desc limit 1;
  select t.subject into v_subject from public.quest_tokens t
    where t.child_id = p_child and t.result is null
      and t.started_at > now() - interval '15 minutes' and t.expires_at > now()
    order by t.started_at desc limit 1;

  if v_title is not null then
    v_status := 'playing'; v_detail := jsonb_build_object('title', v_title);
  elsif v_subject is not null then
    v_status := 'practising'; v_detail := jsonb_build_object('subject', v_subject);
  elsif v_last_seen is not null and v_last_seen > now() - interval '10 minutes' then
    v_status := 'online';
  elsif v_last_seen is not null then
    v_status := 'offline';
  else
    v_status := 'no_device';
  end if;

  select public.request_json(r) into v_pending
    from public.time_requests r where r.child_id = p_child and r.status = 'pending';

  select coalesce(jsonb_agg(x.j order by x.at desc, x.id desc), '[]'::jsonb) into v_recent
    from (
      select public.activity_json(e, c.nickname) as j, e.at as at, e.id as id
      from public.activity_events e where e.child_id = p_child order by e.at desc, e.id desc limit 3
    ) x;

  return jsonb_build_object(
    'child', jsonb_build_object(
      'id', c.id, 'nickname', c.nickname, 'avatar', c.avatar, 'settings', c.settings, 'schedule', c.schedule,
      'balance_seconds', c.balance_seconds, 'locked', c.locked, 'locked_until', public.iso_ts(c.locked_until)),
    'earned_today_seconds', case when c.earned_date = v_today then c.earned_seconds else 0 end,
    'sets_today', v_sets, 'passed_today', v_passed, 'correct_today', v_correct, 'total_today', v_total,
    'played_today_seconds', v_played, 'bonus_today_seconds', v_given,
    'status', v_status, 'status_detail', v_detail, 'last_seen', public.iso_ts(v_last_seen),
    'play_state', public.play_state_at(p_child, now()),
    'pending_request', v_pending,
    'streak_days', public.streak_days_at(p_child, v_today),
    'recent', v_recent);
end
$$;

create function public.today_overview() returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  v_child record;
  v_result jsonb;
begin
  perform public.expire_my_requests(uid);
  for v_child in select c.id from public.children c where c.owner_id = uid loop
    perform public.finish_expired_pause(v_child.id);
  end loop;
  select coalesce(jsonb_agg(public.child_today(c.id) order by c.created_at, c.id), '[]'::jsonb) into v_result
    from public.children c where c.owner_id = uid;
  return v_result::json;
end
$$;

create function public.activity_feed(p_child uuid default null, p_day date default null) returns json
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

create function public.week_totals(p_child uuid, p_tz text, p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'sets', q.sets, 'passed', q.passed, 'correct', q.correct, 'total', q.total, 'earned_s', q.earned,
    'played_s', e.played, 'given_s', e.given)
  from (
    select count(*)::int as sets, (count(*) filter (where passed is true))::int as passed,
           coalesce(sum(correct), 0)::int as correct, coalesce(sum(total), 0)::int as total,
           coalesce(sum(seconds_awarded), 0)::int as earned
    from public.quest_log
    where child_id = p_child and created_at >= public.local_day_start(p_tz, p_from)
      and created_at < public.local_day_start(p_tz, p_to)
  ) q,
  (
    select coalesce(sum((data ->> 'seconds')::int) filter (where kind = 'play'), 0)::int as played,
           ((coalesce(sum((data ->> 'minutes')::int) filter (where kind = 'bonus'), 0)
             + coalesce(sum((data ->> 'minutes_granted')::int) filter (where kind = 'decision'), 0)) * 60)::int as given
    from public.activity_events
    where child_id = p_child and at >= public.local_day_start(p_tz, p_from)
      and at < public.local_day_start(p_tz, p_to)
  ) e
$$;

create function public.weekly_summary(p_child uuid, p_week_start date) returns json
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
  if p_week_start is null or extract(isodow from p_week_start) <> 1 then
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

  select coalesce(jsonb_agg(jsonb_build_object('id', v.ref, 'title', v.title, 'seconds', v.seconds) order by v.seconds desc, v.ref), '[]'::jsonb)
    into v_videos
    from (
      select e.data ->> 'ref' as ref, max(e.data ->> 'title') as title, sum((e.data ->> 'seconds')::int)::int as seconds
      from public.activity_events e
      where e.child_id = p_child and e.kind = 'play' and e.data ->> 'type' = 'video' and e.at >= v_a and e.at < v_b
      group by 1 order by 3 desc, 1 limit 3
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

create function public.child_insights(p_child uuid) returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  v_tz text;
  v_today date;
  v_cur_ws date;
  v_subjects jsonb;
  v_skills jsonb;
begin
  if not exists (select 1 from public.children c where c.id = p_child and c.owner_id = uid) then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  v_tz := public.family_tz(p_child);
  v_today := public.family_day(p_child);
  v_cur_ws := date_trunc('week', v_today::timestamp)::date;

  select jsonb_agg(jsonb_build_object('subject', s.subject, 'weeks', (
      select jsonb_agg(jsonb_build_object('week_start', to_char(w.ws, 'YYYY-MM-DD'),
               'correct', coalesce(x.correct, 0), 'total', coalesce(x.total, 0)) order by w.ws)
      from (select v_cur_ws - 7 * i as ws from generate_series(0, 3) i) w
      left join lateral (
        select sum(q.correct)::int as correct, sum(q.total)::int as total
        from public.quest_log q
        where q.child_id = p_child and q.subject = s.subject
          and q.created_at >= public.local_day_start(v_tz, w.ws)
          and q.created_at < public.local_day_start(v_tz, w.ws + 7)
      ) x on true)) order by s.ord)
    into v_subjects
    from (values ('math', 1), ('spelling', 2), ('reading', 3), ('patterns', 4)) s(subject, ord);

  select coalesce(jsonb_agg(jsonb_build_object('skill', s.skill, 'correct', s.correct, 'total', s.total)
                            order by s.correct::numeric / s.total, s.total desc, s.skill), '[]'::jsonb)
    into v_skills
    from (
      select x.value ->> 's' as skill, (count(*) filter (where (x.value ->> 'ok')::boolean))::int as correct, count(*)::int as total
      from public.quest_log q cross join lateral jsonb_array_elements(q.detail) x
      where q.child_id = p_child and q.detail is not null
        and q.created_at >= public.local_day_start(v_tz, v_today - 27)
        and q.created_at < public.local_day_start(v_tz, v_today + 1)
      group by 1 having count(*) >= 4
    ) s;

  return jsonb_build_object('subjects', v_subjects, 'skills', v_skills)::json;
end
$$;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.time_requests;
alter publication supabase_realtime add table public.activity_events;
alter publication supabase_realtime add table public.devices;

-- ---------------------------------------------------------------------------
-- Function privileges (re-applied so every new function is closed to the signed-out role)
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

-- Internal helpers are not part of the client API (they run inside security definer RPCs and triggers).
revoke execute on function public.record_pair_failure(uuid) from authenticated;
revoke execute on function public.assert_not_rate_limited(uuid) from authenticated;
revoke execute on function public.device_child(boolean) from authenticated;
revoke execute on function public.require_grownup() from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
revoke execute on function public.block_device_upgrade() from authenticated;
revoke execute on function public.iso_ts(timestamptz) from authenticated;
revoke execute on function public.local_day_start(text, date) from authenticated;
revoke execute on function public.family_tz(uuid) from authenticated;
revoke execute on function public.family_day(uuid, timestamptz) from authenticated;
revoke execute on function public.jsonb_flatten(jsonb, text) from authenticated;
revoke execute on function public.jsonb_diff_flat(jsonb, jsonb) from authenticated;
revoke execute on function public.cap_changes(jsonb) from authenticated;
revoke execute on function public.log_activity(uuid, text, text, uuid, jsonb, timestamptz, timestamptz) from authenticated;
revoke execute on function public.request_json(public.time_requests) from authenticated;
revoke execute on function public.expire_requests(uuid) from authenticated;
revoke execute on function public.expire_my_requests(uuid) from authenticated;
revoke execute on function public.play_state_at(uuid, timestamptz) from authenticated;
revoke execute on function public.play_state(uuid) from authenticated;
revoke execute on function public.finish_expired_pause(uuid) from authenticated;
revoke execute on function public.streak_days_at(uuid, date) from authenticated;
revoke execute on function public.activity_json(public.activity_events, text) from authenticated;
revoke execute on function public.child_today(uuid) from authenticated;
revoke execute on function public.week_totals(uuid, text, date, date) from authenticated;
revoke execute on function public.children_audit() from authenticated;
revoke execute on function public.devices_after_delete() from authenticated;
revoke execute on function public.profiles_validate_tz() from authenticated;
