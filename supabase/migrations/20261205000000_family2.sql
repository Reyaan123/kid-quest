-- Minute Jar: family layer 2 (docs/overhaul/BACKEND-TODO.md items 1-5, 7, 8; docs/overhaul/API.md sections 13+).
-- Applies on top of init, hardening, family and hardening2. Every new table has RLS and no client privileges;
-- every new function is closed to the signed-out role and pins search_path.
--
-- New error codes (all P0001, message = code):
--   too_many_members, too_many_families, too_many_invites   (family caps)
--   invalid_input from adjust_jar / decide_request(note) / rename_device / create_invite
--   rate_limited from export_family
-- New RPCs: server_features, adjust_jar, accept_invite, create_invite, list_family, remove_member, leave_family,
--   revoke_invite, rename_device, export_family.
-- Changed signatures: decide_request(+ p_note), spend_time(+ p_at). Both keep working for old callers.

-- ---------------------------------------------------------------------------
-- 1. Columns
-- ---------------------------------------------------------------------------

-- Day-scoped counters for the daily play cap (played_*) and the carry-over trim (rolled_date). RPC-written only.
alter table public.children
  add column played_date date,
  add column played_seconds int not null default 0 check (played_seconds >= 0),
  add column rolled_date date;

alter table public.time_requests
  add column note text check (note is null or note in ('do_a_set', 'dinner', 'homework', 'bedtime_soon'));

alter table public.quest_log
  add column duration_s int check (duration_s is null or duration_s between 0 and 86400);

-- New activity kind: a grown-up (or the day rollover) took minutes out of the jar.
alter table public.activity_events drop constraint activity_events_kind_check;
alter table public.activity_events add constraint activity_events_kind_check
  check (kind in ('practice', 'play', 'bonus', 'request', 'decision', 'pause', 'resume', 'pause_ended', 'rules',
                  'words', 'device_linked', 'device_unlinked', 'adjust'));

-- ---------------------------------------------------------------------------
-- 2. Validators (used by CHECK constraints, so they stay executable by clients)
-- ---------------------------------------------------------------------------

-- settings.autoAnswer: exactly {mode, upTo, ifPassedToday}. Off = the key is absent.
create function public.valid_auto_answer(a jsonb) returns boolean
language sql immutable set search_path = public
as $$
  select coalesce(
    jsonb_typeof(a) = 'object'
    and (a - 'mode' - 'upTo' - 'ifPassedToday') = '{}'::jsonb
    and jsonb_typeof(a -> 'mode') = 'string' and (a ->> 'mode') in ('deny', 'give')
    and jsonb_typeof(a -> 'upTo') = 'number' and (a ->> 'upTo') in ('5', '10', '15')
    and jsonb_typeof(a -> 'ifPassedToday') = 'boolean',
    false)
$$;

-- settings gains autoAnswer, dailyPlayMaxMinutes (15..300) and carryOverMaxMinutes (0..120); all optional.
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
    and (not (s ? 'autoAnswer') or public.valid_auto_answer(s -> 'autoAnswer'))
    and (not (s ? 'dailyPlayMaxMinutes') or public.setting_in_range(s, 'dailyPlayMaxMinutes', 15, 300))
    and (not (s ? 'carryOverMaxMinutes') or public.setting_in_range(s, 'carryOverMaxMinutes', 0, 120))
$$;

-- Word list: up to 30 entries of one or two words (letters, with ' and - inside), 2..30 characters, capitals kept,
-- distinct ignoring case. Everything the old rule (lowercase, 2..20, one word) accepted is still accepted.
create or replace function public.valid_word_list(w jsonb) returns boolean
language plpgsql immutable set search_path = public
as $$
begin
  if jsonb_typeof(w) is distinct from 'array' or jsonb_array_length(w) > 30 then return false; end if;
  if exists (
    select 1 from jsonb_array_elements(w) e
    where jsonb_typeof(e) is distinct from 'string'
       or (e #>> '{}') !~ '^[A-Za-z][A-Za-z'' -]{0,28}[A-Za-z]$'
       or (e #>> '{}') ~ '[ ][ ''-]|[ ''-][ ]'
       or length(e #>> '{}') - length(replace(e #>> '{}', ' ', '')) > 1
  ) then return false; end if;
  return (select count(distinct lower(e #>> '{}')) from jsonb_array_elements(w) e) = jsonb_array_length(w);
end
$$;

-- schedule.overrides: up to 10 {from, to, type:'free'} date ranges (YYYY-MM-DD, from <= to, at most 121 days).
create function public.valid_overrides(o jsonb) returns boolean
language plpgsql immutable set search_path = public
as $$
declare
  e jsonb;
  d1 date;
  d2 date;
begin
  if jsonb_typeof(o) is distinct from 'array' or jsonb_array_length(o) > 10 then return false; end if;
  for e in select x.value from jsonb_array_elements(o) x loop
    if jsonb_typeof(e) is distinct from 'object' or (e - 'from' - 'to' - 'type') <> '{}'::jsonb then return false; end if;
    if jsonb_typeof(e -> 'from') is distinct from 'string' or jsonb_typeof(e -> 'to') is distinct from 'string'
       or jsonb_typeof(e -> 'type') is distinct from 'string' or (e ->> 'type') <> 'free' then
      return false;
    end if;
    if (e ->> 'from') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (e ->> 'to') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
    begin
      d1 := (e ->> 'from')::date;
      d2 := (e ->> 'to')::date;
    exception when others then
      return false;
    end;
    if to_char(d1, 'YYYY-MM-DD') <> (e ->> 'from') or to_char(d2, 'YYYY-MM-DD') <> (e ->> 'to') then return false; end if;
    if d1 < date '2020-01-01' or d2 > date '2100-12-31' or d2 < d1 or d2 - d1 > 120 then return false; end if;
  end loop;
  return true;
end
$$;

-- The schedule JSON grows by up to ten holiday ranges, so the size cap moves from 600 to 1200 bytes.
create or replace function public.valid_schedule(s jsonb) returns boolean
language plpgsql immutable set search_path = public
as $$
declare
  wake_t time;
begin
  if jsonb_typeof(s) is distinct from 'object' or octet_length(s::text) > 1200 then return false; end if;
  if (s - 'v' - 'enabled' - 'schoolDays' - 'school' - 'free' - 'wake' - 'overrides') <> '{}'::jsonb then return false; end if;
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
  if s ? 'overrides' and not public.valid_overrides(s -> 'overrides') then return false; end if;
  wake_t := (s ->> 'wake')::time;
  return wake_t between time '05:00' and time '09:30';
end
$$;

-- Is p_date inside one of the schedule's holiday ranges (those days use the `free` window and are not school days)?
create function public.schedule_overridden(p_sched jsonb, p_date date) returns boolean
language sql immutable set search_path = public
as $$
  select exists (
    select 1 from jsonb_array_elements(coalesce(p_sched -> 'overrides', '[]'::jsonb)) o
    where p_date between (o ->> 'from')::date and (o ->> 'to')::date)
$$;

-- ---------------------------------------------------------------------------
-- 3. Capabilities the clients can ask for
-- ---------------------------------------------------------------------------

create function public.feature_list() returns jsonb
language sql immutable set search_path = public
as $$
  select '["auto_answer","jar_adjust","late_play","word_case","word_multiword","request_note","family_members",
           "rename_device","practice_duration","play_cap","carry_over","holidays","export_family","setup_event"]'::jsonb
$$;

-- Any signed-in session (grown-up or device) may read the constant list; the signed-out role may not.
create function public.server_features() returns json
language sql immutable set search_path = public
as $$ select public.feature_list()::json $$;

-- ---------------------------------------------------------------------------
-- 4. Second grown-up: tables, access helpers
-- ---------------------------------------------------------------------------

create table public.family_members (
  owner_id uuid not null references public.profiles (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('full', 'requests')),
  created_at timestamptz not null default now(),
  primary key (owner_id, member_id),
  check (owner_id <> member_id)
);
create index family_members_member_idx on public.family_members (member_id);

create table public.invite_codes (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('full', 'requests')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index invite_codes_owner_idx on public.invite_codes (owner_id);
create index invite_codes_expires_idx on public.invite_codes (expires_at);

alter table public.family_members enable row level security;
alter table public.invite_codes enable row level security;
revoke all on public.family_members, public.invite_codes from authenticated, anon;

-- 'owner' | 'full' | 'requests' | null: what p_uid is to the family that owns p_child.
create function public.child_role(p_uid uuid, p_child uuid) returns text
language sql stable security definer set search_path = public
as $$
  select case when c.owner_id = p_uid then 'owner'
              else (select fm.role from public.family_members fm where fm.owner_id = c.owner_id and fm.member_id = p_uid)
         end
  from public.children c where c.id = p_child
$$;

-- Level 'full' = owner or full member. Level 'requests' = also a requests-only member.
create function public.child_access_ok(p_uid uuid, p_child uuid, p_level text) returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(
    case public.child_role(p_uid, p_child)
      when 'owner' then true
      when 'full' then true
      when 'requests' then p_level = 'requests'
      else false
    end, false)
$$;

create function public.assert_child_access(p_uid uuid, p_child uuid, p_level text) returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.child_access_ok(p_uid, p_child, p_level) then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
end
$$;

-- Every child the grown-up may see: own children plus the children of families they were invited to.
create function public.visible_child_ids(p_uid uuid) returns setof uuid
language sql stable security definer set search_path = public
as $$
  select c.id from public.children c
  where c.owner_id = p_uid
     or exists (select 1 from public.family_members fm where fm.owner_id = c.owner_id and fm.member_id = p_uid)
  order by c.id
$$;

-- Row-level-security helpers for the signed-in caller (granted to clients like owns_child).
create function public.can_see_child(p_child uuid) returns boolean
language sql stable security definer set search_path = public
as $$ select public.child_role(auth.uid(), p_child) is not null $$;

create function public.can_manage_child(p_child uuid, p_level text default 'full') returns boolean
language sql stable security definer set search_path = public
as $$ select public.child_access_ok(auth.uid(), p_child, p_level) $$;

-- Policies: reading is for the owner and every member; editing the rules, the word list and the devices is for the
-- owner and full members; creating and deleting children stays with the owner only.
drop policy children_select on public.children;
-- The row's own owner_id is checked inline first: "insert ... returning" evaluates this policy for a row that a
-- function query (can_see_child) cannot see yet.
create policy children_select on public.children for select to authenticated
  using (owner_id = (select auth.uid()) or public.can_see_child(id) or public.is_paired_child(id));
drop policy children_update on public.children;
create policy children_update on public.children for update to authenticated
  using (public.can_manage_child(id, 'full')) with check (public.can_manage_child(id, 'full'));
drop policy devices_select on public.devices;
create policy devices_select on public.devices for select to authenticated
  using (user_id = (select auth.uid()) or public.can_see_child(child_id));
drop policy devices_delete on public.devices;
create policy devices_delete on public.devices for delete to authenticated
  using (public.can_manage_child(child_id, 'full'));
drop policy quest_log_select on public.quest_log;
-- Per-question answers: owner and full members only (a requests-only member reads Today and Activity).
create policy quest_log_select on public.quest_log for select to authenticated
  using (public.can_manage_child(child_id, 'full'));
drop policy activity_select on public.activity_events;
create policy activity_select on public.activity_events for select to authenticated
  using (public.can_see_child(child_id));
drop policy time_requests_select on public.time_requests;
create policy time_requests_select on public.time_requests for select to authenticated
  using (public.can_see_child(child_id) or public.is_paired_child(child_id));

-- ---------------------------------------------------------------------------
-- 5. play_state_at: holidays and the daily play cap; streak: holidays are not school days
-- ---------------------------------------------------------------------------

create or replace function public.play_state_at(p_child uuid, p_at timestamptz) returns jsonb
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
  v_cap int;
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
                       and not public.schedule_overridden(v_sched, v_date)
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
                              and not public.schedule_overridden(v_sched, v_date + 1)
                         then v_sched -> 'school' else v_sched -> 'free' end;
      v_until := ((v_date + 1) + (v_next_win ->> 'playFrom')::time) at time zone v_tz;
    end if;
  end if;

  -- Daily play cap: the play seconds counted for the family-local day of p_at reached settings.dailyPlayMaxMinutes.
  if v_block = 'ok' and c.settings ? 'dailyPlayMaxMinutes' then
    v_cap := (c.settings ->> 'dailyPlayMaxMinutes')::int;
    if (case when c.played_date = v_date then c.played_seconds else 0 end) >= v_cap * 60 then
      v_block := 'play_cap';
      v_until := public.local_day_start(v_tz, v_date + 1);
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

-- Same as before, but a holiday range (schedule.overrides) is a non-school day, so it never breaks a streak.
create or replace function public.streak_days_at(p_child uuid, p_day date) returns int
language plpgsql stable security definer set search_path = public
as $$
declare
  v_tz text := public.family_tz(p_child);
  v_sched jsonb;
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
  select c.schedule into v_sched from public.children c where c.id = p_child;
  v_days := v_sched -> 'schoolDays';
  select coalesce(array_agg(distinct (q.created_at at time zone v_tz)::date), '{}'::date[]) into v_passed
    from public.quest_log q
    where q.child_id = p_child and q.passed is true
      and q.created_at >= public.local_day_start(v_tz, v_cutoff)
      and q.created_at < public.local_day_start(v_tz, p_day + 1);
  while v_d >= v_cutoff loop
    if v_d = any (v_passed) then
      v_n := v_n + 1;
    else
      v_school := (jsonb_array_length(v_days) = 0 or v_days @> to_jsonb(extract(isodow from v_d)::int))
                  and not public.schedule_overridden(v_sched, v_d);
      exit when v_school and v_d <> p_day;
    end if;
    v_d := v_d - 1;
  end loop;
  return v_n;
end
$$;

-- ---------------------------------------------------------------------------
-- 6. JSON views: the request note, the name of the grown-up who acted
-- ---------------------------------------------------------------------------

create or replace function public.request_json(r public.time_requests) returns jsonb
language sql immutable set search_path = public
as $$
  select jsonb_build_object(
    'id', r.id, 'child_id', r.child_id, 'minutes', r.minutes, 'reason', r.reason, 'status', r.status,
    'granted_minutes', r.granted_minutes, 'note', r.note, 'created_at', public.iso_ts(r.created_at),
    'expires_at', public.iso_ts(r.expires_at), 'decided_at', public.iso_ts(r.decided_at))
$$;

-- actor_name: the display name of the grown-up behind a parent event (null for the child, the system, or an account
-- that no longer exists), so the log can say "Grandma gave 10 minutes".
create or replace function public.activity_json(e public.activity_events, p_nickname text) returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'id', e.id, 'child_id', e.child_id, 'nickname', p_nickname,
    'at', public.iso_ts(e.at), 'ended_at', public.iso_ts(e.ended_at),
    'kind', e.kind, 'actor', e.actor, 'actor_id', e.actor_id,
    'actor_name', case when e.actor = 'parent' then
        (select nullif(btrim(p.display_name), '') from public.profiles p where p.id = e.actor_id) end,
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
-- 7. Rules audit: the first save after creating a child is "setup", not a change
-- ---------------------------------------------------------------------------

create or replace function public.children_audit() returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_actor text := case when auth.uid() is null then 'system' else 'parent' end;
  v_all jsonb := '["math","spelling","reading","patterns"]'::jsonb;
  v_old jsonb;
  v_new jsonb;
  v_changes jsonb;
  v_payload jsonb;
begin
  if old.settings is distinct from new.settings or old.schedule is distinct from new.schedule then
    v_old := (case when old.settings ? 'subjects' then old.settings else old.settings || jsonb_build_object('subjects', v_all) end);
    v_new := (case when new.settings ? 'subjects' then new.settings else new.settings || jsonb_build_object('subjects', v_all) end);
    v_changes := public.jsonb_diff_flat(v_old, v_new)
              || public.jsonb_diff_flat(jsonb_build_object('schedule', old.schedule), jsonb_build_object('schedule', new.schedule));
    if jsonb_array_length(v_changes) > 0 then
      v_payload := public.cap_changes(v_changes);
      if new.created_at > now() - interval '1 hour'
         and not exists (select 1 from public.activity_events e where e.child_id = new.id and e.kind = 'rules') then
        v_payload := v_payload || jsonb_build_object('setup', true);
      end if;
      perform public.log_activity(new.id, 'rules', v_actor, auth.uid(), v_payload);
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

-- ---------------------------------------------------------------------------
-- 8. Day rollover (carry-over) and the "if I don't answer" rule
-- ---------------------------------------------------------------------------

-- Lazy day-change work, called wherever the jar is read or changed: when the family-local day differs from
-- children.rolled_date, trim the jar to settings.carryOverMaxMinutes (when set) and log the minutes that fell away.
create function public.roll_day(p_child uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_today date := public.family_day(p_child);
  c public.children;
  v_keep int;
begin
  if not exists (select 1 from public.children x where x.id = p_child and x.rolled_date is distinct from v_today) then
    return;
  end if;
  select * into c from public.children where id = p_child for update;
  if c.id is null or c.rolled_date is not distinct from v_today then
    return;
  end if;
  v_keep := case when c.settings ? 'carryOverMaxMinutes' then (c.settings ->> 'carryOverMaxMinutes')::int * 60 end;
  if v_keep is not null and c.balance_seconds > v_keep then
    update public.children set balance_seconds = v_keep, rolled_date = v_today where id = p_child;
    if round((c.balance_seconds - v_keep) / 60.0) >= 1 then
      perform public.log_activity(p_child, 'adjust', 'system', null, jsonb_build_object(
        'minutes', -round((c.balance_seconds - v_keep) / 60.0)::int, 'reason', 'carry_over'));
    end if;
  else
    update public.children set rolled_date = v_today where id = p_child;
  end if;
end
$$;

-- Lazy expiry with the grown-up's standing answer (settings.autoAnswer). A pending request whose time ran out is
-- resolved at the moment it expired: given (up to upTo minutes, if "only after a passed set" holds), denied, or,
-- with no rule, just expired. Cancelled, approved and denied requests are never touched.
create function public.resolve_expired_requests(p_child uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare
  r public.time_requests;
  v_auto jsonb;
  v_tz text;
  v_day date;
  v_passed boolean;
  v_grant int;
  v_old int;
  v_new int;
begin
  if not exists (select 1 from public.time_requests t
                  where t.child_id = p_child and t.status = 'pending' and t.expires_at <= now()) then
    return;
  end if;
  -- Same lock order as the kid RPCs and decide_request: the child row first.
  perform 1 from public.children c where c.id = p_child for update;
  select c.settings -> 'autoAnswer' into v_auto from public.children c where c.id = p_child;
  v_tz := public.family_tz(p_child);
  for r in
    select * from public.time_requests t
    where t.child_id = p_child and t.status = 'pending' and t.expires_at <= now()
    order by t.created_at for update
  loop
    if v_auto is null or not public.valid_auto_answer(v_auto) then
      update public.time_requests set status = 'expired' where id = r.id;
    else
      v_passed := false;
      if v_auto ->> 'mode' = 'give' then
        if not (v_auto ->> 'ifPassedToday')::boolean then
          v_passed := true;
        else
          v_day := (r.expires_at at time zone v_tz)::date;
          select exists (
            select 1 from public.quest_log q
            where q.child_id = p_child and q.passed is true
              and q.created_at >= public.local_day_start(v_tz, v_day) and q.created_at <= r.expires_at) into v_passed;
        end if;
      end if;
      if v_passed then
        v_grant := least(r.minutes, (v_auto ->> 'upTo')::int);
        select balance_seconds into v_old from public.children where id = p_child;
        update public.children set balance_seconds = least(86400, balance_seconds + v_grant * 60)
          where id = p_child returning balance_seconds into v_new;
        update public.time_requests
          set status = 'approved', granted_minutes = v_grant, decided_at = r.expires_at, decided_by = null
          where id = r.id;
        perform public.log_activity(p_child, 'decision', 'system', null, jsonb_build_object(
          'request_id', r.id, 'approved', true, 'minutes_requested', r.minutes,
          'minutes_granted', round((v_new - v_old) / 60.0)::int, 'auto', true), r.expires_at);
      else
        update public.time_requests
          set status = 'denied', granted_minutes = null, decided_at = r.expires_at, decided_by = null
          where id = r.id;
        perform public.log_activity(p_child, 'decision', 'system', null, jsonb_build_object(
          'request_id', r.id, 'approved', false, 'minutes_requested', r.minutes,
          'minutes_granted', 0, 'auto', true), r.expires_at);
      end if;
    end if;
  end loop;
  -- After the grants: a request that lapsed yesterday and is settled today is trimmed with the day change.
  perform public.roll_day(p_child);
end
$$;

-- The two entry points every existing call site already uses now apply the rule.
create or replace function public.expire_requests(p_child uuid) returns void
language sql security definer set search_path = public
as $$ select public.resolve_expired_requests(p_child) $$;

create or replace function public.expire_my_requests(p_owner uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_child uuid;
begin
  for v_child in
    select t.child_id from public.time_requests t
    where t.status = 'pending' and t.expires_at <= now()
      and t.child_id in (select public.visible_child_ids(p_owner))
    group by t.child_id
    order by t.child_id
  loop
    perform public.resolve_expired_requests(v_child);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- 9. Kid-side RPCs: kid_state (features, day rollover), award_quest (duration), spend_time (late play, play cap)
-- ---------------------------------------------------------------------------

-- kid_state_core: the rate-limited kid_state wrapper of hardening2 calls this. Adds `features`, rolls the day over,
-- and (through request_json) shows the grown-up's note on last_request.
create or replace function public.kid_state_core() returns json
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
  perform public.roll_day(cid);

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
    'features', public.feature_list(),
    'server_now', public.iso_ts(now()));
end
$$;

-- award_quest: also stores how long the set took (now minus the token start, seconds) and rolls the day over first.
create or replace function public.award_quest(p_quest uuid, p_correct int, p_detail jsonb default null) returns json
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
  v_duration int;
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

  perform public.roll_day(cid);
  v_today := public.family_day(cid);
  select * into c from public.children where id = cid;
  v_duration := least(86400, greatest(0, round(extract(epoch from (now() - t.started_at)))::int));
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

  insert into public.quest_log (child_id, lesson_id, subject, correct, total, seconds_awarded, passed, detail, duration_s)
    values (cid, t.lesson_id, t.subject, p_correct, t.expected_total, award, passed,
            case when v_has_detail then p_detail else null end, v_duration)
    returning id into v_log_id;

  select left(l.title, 60) into v_lesson_title from public.lessons l where l.id = t.lesson_id;
  perform public.log_activity(cid, 'practice', 'child', null, jsonb_strip_nulls(jsonb_build_object(
    'subject', t.subject, 'lesson_id', t.lesson_id, 'lesson_title', v_lesson_title,
    'correct', p_correct, 'total', t.expected_total, 'passed', passed,
    'seconds_awarded', award, 'capped', passed and award < full_award, 'quest_log_id', v_log_id,
    'duration_s', v_duration)));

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

-- spend_time gains p_at, the real end of the batch (clamped to the last 10 minutes), so a batch that is flushed late is
-- judged by the moment the time was actually spent. The time is always taken from the jar. When the play state at that
-- moment was not ok/empty (a block was already in force), the play event is marked data.late = true: it is kept apart
-- from ordinary sessions, never extended, and never makes the child look like it is "playing" on the parent's Today.
-- Every second also counts toward the daily play cap (children.played_*).
drop function public.spend_time(int, uuid, text, text);
drop function public.spend_time_core(int, uuid, text, text);

create function public.spend_time_core(
  p_seconds int, p_batch uuid, p_kind text default null, p_ref text default null, p_at timestamptz default null
) returns int
language plpgsql security definer set search_path = public
as $$
declare
  cid uuid := public.device_child(true);
  spent int := least(greatest(coalesce(p_seconds, 0), 0), 120);
  v_end timestamptz := case when p_at is null then now()
                            else least(greatest(p_at, now() - interval '10 minutes'), now()) end;
  new_balance int;
  inserted uuid;
  v_title text;
  v_ref_ok boolean := false;
  v_event bigint;
  v_today date;
  v_late boolean := false;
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
  perform public.roll_day(cid);
  v_today := public.family_day(cid);
  -- Judged before this batch is counted, so the batch that reaches the play cap is not itself "late". A pause is
  -- read as it stands now (the database does not keep when it began), a known small inexactness.
  v_late := public.play_state_at(cid, v_end) ->> 'block' not in ('ok', 'empty');
  update public.children set
      balance_seconds = greatest(0, balance_seconds - spent),
      played_seconds = case when played_date = v_today then played_seconds else 0 end + spent,
      played_date = v_today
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
          and (coalesce(e.data ->> 'late', 'false') = 'true') = v_late
          and e.ended_at > v_end - interval '120 seconds'
        order by e.ended_at desc limit 1 for update;
      if v_event is not null then
        update public.activity_events
          set ended_at = greatest(ended_at, v_end),
              data = jsonb_set(data, '{seconds}', to_jsonb((data ->> 'seconds')::int + spent))
          where id = v_event;
      else
        perform public.log_activity(cid, 'play', 'child', null,
          jsonb_build_object('type', p_kind, 'ref', p_ref, 'title', v_title, 'seconds', spent)
            || case when v_late then '{"late":true}'::jsonb else '{}'::jsonb end,
          v_end - spent * interval '1 second', v_end);
      end if;
    end if;
  end if;
  return new_balance;
end
$$;

create function public.spend_time(
  p_seconds int, p_batch uuid, p_kind text default null, p_ref text default null, p_at timestamptz default null
) returns int
language plpgsql security definer set search_path = public
as $$
begin
  perform public.device_child();
  perform public.device_hit('spend_time', 120, interval '1 minute');
  return public.spend_time_core(p_seconds, p_batch, p_kind, p_ref, p_at);
end
$$;

-- ---------------------------------------------------------------------------
-- 10. Grown-up write RPCs: access by role, notes, take-back
-- ---------------------------------------------------------------------------

-- decide_request(+ p_note): a fixed-list reason the child sees ("Alex says: do a set first"). Owner and members of
-- either role may answer. A request that auto-answered while the grown-up was away reads not_pending (detail
-- approved or denied).
drop function public.decide_request(uuid, boolean, int);

create function public.decide_request(p_id uuid, p_approve boolean, p_minutes int default null, p_note text default null)
returns json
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
  if p_approve is null or (p_note is not null and p_note not in ('do_a_set', 'dinner', 'homework', 'bedtime_soon')) then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  select t.* into r from public.time_requests t where t.id = p_id;
  if r.id is null or not public.child_access_ok(uid, r.child_id, 'requests') then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  -- Same lock order as the kid RPCs (child row first) so spending and approving cannot interleave badly.
  perform 1 from public.children c where c.id = r.child_id for update;
  perform public.resolve_expired_requests(r.child_id);
  perform public.roll_day(r.child_id);
  select c.balance_seconds into v_old from public.children c where c.id = r.child_id;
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
      set status = 'approved', granted_minutes = v_granted, decided_at = now(), decided_by = uid, note = p_note
      where id = p_id;
  else
    v_granted := null;
    v_balance := v_old;
    update public.time_requests
      set status = 'denied', granted_minutes = null, decided_at = now(), decided_by = uid, note = p_note
      where id = p_id;
  end if;

  perform public.log_activity(r.child_id, 'decision', 'parent', uid, jsonb_strip_nulls(jsonb_build_object(
    'request_id', r.id, 'approved', p_approve, 'minutes_requested', r.minutes,
    'minutes_granted', v_actual, 'note', p_note)));
  return json_build_object(
    'status', case when p_approve then 'approved' else 'denied' end,
    'granted_minutes', v_granted, 'balance_seconds', v_balance);
end
$$;

create or replace function public.list_requests(p_days int default 30) returns setof json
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
    where c.id in (select public.visible_child_ids(uid)) and t.created_at > now() - v_days * interval '1 day'
    order by t.created_at desc
    limit 500;
end
$$;

create or replace function public.set_pause(p_child uuid, p_mode text) returns json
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
  perform public.assert_child_access(uid, p_child, 'requests');
  select * into c from public.children x where x.id = p_child for update;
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

create or replace function public.add_bonus(p_child uuid, p_minutes int) returns int
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  old_balance int;
  new_balance int;
begin
  perform public.assert_child_access(uid, p_child, 'requests');
  if p_minutes is null or p_minutes < 1 or p_minutes > 120 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform 1 from public.children where id = p_child for update;
  perform public.roll_day(p_child);
  select balance_seconds into old_balance from public.children where id = p_child;
  update public.children set balance_seconds = least(86400, balance_seconds + p_minutes * 60)
    where id = p_child returning balance_seconds into new_balance;
  perform public.log_activity(p_child, 'bonus', 'parent', uid,
    jsonb_build_object('minutes', round((new_balance - old_balance) / 60.0)::int));
  return new_balance;
end
$$;

-- adjust_jar: take minutes back ("ten minutes off for hitting your brother") or undo a mistaken Give. Floors the jar
-- at 0, logs the minutes really taken (negative), never touches earned_seconds (the daily earning cap is unaffected).
create function public.adjust_jar(p_child uuid, p_minutes int, p_reason text default null) returns int
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  old_balance int;
  new_balance int;
begin
  perform public.assert_child_access(uid, p_child, 'full');
  if p_minutes is null or p_minutes < -120 or p_minutes > -1
     or (p_reason is not null and p_reason not in ('undo', 'consequence', 'mistake')) then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform 1 from public.children where id = p_child for update;
  perform public.roll_day(p_child);
  select balance_seconds into old_balance from public.children where id = p_child;
  update public.children set balance_seconds = greatest(0, balance_seconds + p_minutes * 60)
    where id = p_child returning balance_seconds into new_balance;
  if round((old_balance - new_balance) / 60.0) >= 1 then
    perform public.log_activity(p_child, 'adjust', 'parent', uid, jsonb_strip_nulls(jsonb_build_object(
      'minutes', -round((old_balance - new_balance) / 60.0)::int, 'reason', p_reason)));
  end if;
  return new_balance;
end
$$;

-- Pairing codes: owner and full members.
create or replace function public.create_pairing_code(p_child uuid) returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  new_code text;
  expiry timestamptz;
begin
  perform public.assert_child_access(uid, p_child, 'full');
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

-- rename_device: devices are not directly updatable, so the label changes here (owner and full members).
create function public.rename_device(p_user uuid, p_label text) returns void
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  v_child uuid;
  v_label text := left(btrim(coalesce(p_label, '')), 40);
begin
  if v_label = '' then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  select d.child_id into v_child from public.devices d where d.user_id = p_user;
  if v_child is null or not public.child_access_ok(uid, v_child, 'full') then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  update public.devices set label = v_label where user_id = p_user;
end
$$;

-- ---------------------------------------------------------------------------
-- 11. Read models for the grown-up app
-- ---------------------------------------------------------------------------

-- child_today: "playing" requires the play state to be ok right now.
create or replace function public.child_today(p_child uuid) returns jsonb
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
  v_state jsonb;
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
  -- "Playing" needs play right now: a late batch (data.late) or a play state that is not ok never counts.
  v_state := public.play_state_at(p_child, now());
  select e.data ->> 'title' into v_title from public.activity_events e
    where e.child_id = p_child and e.kind = 'play' and e.ended_at > now() - interval '90 seconds'
      and coalesce(e.data ->> 'late', 'false') <> 'true'
    order by e.ended_at desc limit 1;
  select t.subject into v_subject from public.quest_tokens t
    where t.child_id = p_child and t.result is null
      and t.started_at > now() - interval '15 minutes' and t.expires_at > now()
    order by t.started_at desc limit 1;

  if v_title is not null and v_state ->> 'block' = 'ok' then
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
    'play_state', v_state,
    'pending_request', v_pending,
    'streak_days', public.streak_days_at(p_child, v_today),
    'recent', v_recent);
end
$$;

-- today_overview: every child the grown-up may see (own and invited-to), each row with `role` (owner | full |
-- requests, so the app can hide what a requests-only member may not do) and `features` (what this server supports).
create or replace function public.today_overview() returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  v_child uuid;
  v_result jsonb;
begin
  perform public.expire_my_requests(uid);
  -- Always in id order, so two grown-ups of one family locking children cannot deadlock.
  for v_child in select x from public.visible_child_ids(uid) x order by 1 loop
    perform public.finish_expired_pause(v_child);
    perform public.roll_day(v_child);
  end loop;
  select coalesce(jsonb_agg(public.child_today(c.id)
           || jsonb_build_object('role', public.child_role(uid, c.id), 'features', public.feature_list())
           order by c.created_at, c.id), '[]'::jsonb) into v_result
    from public.children c where c.id in (select public.visible_child_ids(uid));
  return v_result::json;
end
$$;

-- activity_feed: one family-local day. With a child, the day is that child's family's (so a member in another time
-- zone sees the same day the family does); across all children it is the caller's own time zone.
create or replace function public.activity_feed(p_child uuid default null, p_day date default null) returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  v_tz text;
  v_day date;
  v_result jsonb;
begin
  if p_child is not null then
    perform public.assert_child_access(uid, p_child, 'requests');
    v_tz := public.family_tz(p_child);
  else
    select coalesce(p.timezone, 'UTC') into v_tz from public.profiles p where p.id = uid;
  end if;
  v_day := coalesce(p_day, (now() at time zone v_tz)::date);
  perform public.expire_my_requests(uid);
  if v_day not between date '2000-01-01' and date '2100-12-31' then
    return '[]'::json;
  end if;
  select coalesce(jsonb_agg(x.j order by x.at desc, x.id desc), '[]'::jsonb) into v_result
    from (
      select public.activity_json(e, c.nickname) as j, e.at as at, e.id as id
      from public.activity_events e join public.children c on c.id = e.child_id
      where c.id in (select public.visible_child_ids(uid)) and (p_child is null or c.id = p_child)
        and e.at >= public.local_day_start(v_tz, v_day) and e.at < public.local_day_start(v_tz, v_day + 1)
      order by e.at desc, e.id desc
      limit 300
    ) x;
  return v_result::json;
end
$$;

-- weekly_summary and child_insights: full-access grown-ups only (a requests-only member reads Today and Activity).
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
  perform public.assert_child_access(uid, p_child, 'full');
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

create or replace function public.child_insights(p_child uuid) returns json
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
  perform public.assert_child_access(uid, p_child, 'full');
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
-- 12. A second grown-up: invites, members
-- ---------------------------------------------------------------------------

-- create_invite: an 8-character code (24 hours, single use). Only a family's owner can invite; at most 5 live codes.
create function public.create_invite(p_role text default 'full') returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  v_code text;
  v_expires timestamptz;
begin
  if p_role is null or p_role not in ('full', 'requests') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('cap:invites:' || uid::text, 0));
  delete from public.invite_codes where owner_id = uid and expires_at < now();
  if (select count(*) from public.invite_codes where owner_id = uid) >= 5 then
    raise exception 'too_many_invites' using errcode = 'P0001';
  end if;
  for i in 1..5 loop
    v_code := public.gen_code();
    begin
      insert into public.invite_codes (code, owner_id, role) values (v_code, uid, p_role)
        returning expires_at into v_expires;
      return json_build_object('code', v_code, 'role', p_role, 'expires_at', public.iso_ts(v_expires));
    exception when unique_violation then
      null;
    end;
  end loop;
  raise exception 'try_again' using errcode = 'P0001';
end
$$;

-- accept_invite: a bad or expired code returns null (and counts toward the 10-failures-an-hour limit, like pairing
-- codes). Only grown-ups can accept: devices and anonymous users are refused by require_grownup().
create function public.accept_invite(p_code text) returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  v_code text := upper(btrim(coalesce(p_code, '')));
  inv public.invite_codes;
  v_name text;
begin
  perform public.assert_not_rate_limited(uid);
  select * into inv from public.invite_codes i where i.code = v_code and i.expires_at > now() for update;
  if inv.code is null then
    perform public.record_pair_failure(uid);
    return null;
  end if;
  if inv.owner_id = uid then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('cap:memberof:' || uid::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('cap:members:' || inv.owner_id::text, 0));
  if not exists (select 1 from public.family_members m where m.owner_id = inv.owner_id and m.member_id = uid) then
    if (select count(*) from public.family_members m where m.owner_id = inv.owner_id) >= 5 then
      raise exception 'too_many_members' using errcode = 'P0001';
    end if;
    if (select count(*) from public.family_members m where m.member_id = uid) >= 3 then
      raise exception 'too_many_families' using errcode = 'P0001';
    end if;
  end if;
  delete from public.invite_codes where code = v_code;
  insert into public.family_members (owner_id, member_id, role) values (inv.owner_id, uid, inv.role)
    on conflict (owner_id, member_id) do update set role = excluded.role;
  select coalesce(nullif(btrim(p.display_name), ''), 'Grown-up') into v_name from public.profiles p where p.id = inv.owner_id;
  return json_build_object('owner_id', inv.owner_id, 'owner_name', v_name, 'role', inv.role);
end
$$;

-- list_family: who is in my family (with my live invite codes) and which families I belong to.
create function public.list_family() returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
begin
  return json_build_object(
    'members', coalesce((
      select json_agg(json_build_object('member_id', m.member_id,
               'display_name', coalesce(nullif(btrim(p.display_name), ''), 'Grown-up'),
               'role', m.role, 'created_at', public.iso_ts(m.created_at)) order by m.created_at, m.member_id)
      from public.family_members m join public.profiles p on p.id = m.member_id
      where m.owner_id = uid), '[]'::json),
    'invites', coalesce((
      select json_agg(json_build_object('code', i.code, 'role', i.role, 'expires_at', public.iso_ts(i.expires_at))
               order by i.created_at, i.code)
      from public.invite_codes i where i.owner_id = uid and i.expires_at > now()), '[]'::json),
    'member_of', coalesce((
      select json_agg(json_build_object('owner_id', m.owner_id,
               'owner_name', coalesce(nullif(btrim(p.display_name), ''), 'Grown-up'),
               'role', m.role, 'created_at', public.iso_ts(m.created_at)) order by m.created_at, m.owner_id)
      from public.family_members m join public.profiles p on p.id = m.owner_id
      where m.member_id = uid), '[]'::json));
end
$$;

-- remove_member: the owner removes a member. leave_family: a member leaves. revoke_invite: the owner cancels a code.
create function public.remove_member(p_member uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  n int;
begin
  delete from public.family_members where owner_id = uid and member_id = p_member;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
end
$$;

create function public.leave_family(p_owner uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  n int;
begin
  delete from public.family_members where owner_id = p_owner and member_id = uid;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
end
$$;

create function public.revoke_invite(p_code text) returns void
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  n int;
begin
  delete from public.invite_codes where code = upper(btrim(coalesce(p_code, ''))) and owner_id = uid;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 13. Data export: one JSON document with everything the family's owner can read, bounded and rate limited
-- ---------------------------------------------------------------------------

create function public.export_family() returns json
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := public.require_grownup();
  v_logs int;
  v_events int;
  v_requests int;
begin
  perform pg_advisory_xact_lock(hashtextextended('export:' || uid::text, 0));
  if (select count(*) from public.rate_events r
       where r.user_id = uid and r.bucket = 'export_family' and r.at > now() - interval '1 minute') >= 3 then
    raise exception 'rate_limited' using errcode = 'P0001';
  end if;
  insert into public.rate_events (user_id, bucket) values (uid, 'export_family');

  select count(*)::int into v_logs from (select 1 from public.quest_log q join public.children c on c.id = q.child_id
    where c.owner_id = uid limit 5001) x;
  select count(*)::int into v_events from (select 1 from public.activity_events e join public.children c on c.id = e.child_id
    where c.owner_id = uid limit 10001) x;
  select count(*)::int into v_requests from (select 1 from public.time_requests t join public.children c on c.id = t.child_id
    where c.owner_id = uid limit 2001) x;

  return json_build_object(
    'format', 'minute-jar-export', 'version', 1, 'exported_at', public.iso_ts(now()),
    'truncated', json_build_object('quest_log', v_logs > 5000, 'activity', v_events > 10000, 'requests', v_requests > 2000),
    'profile', (select json_build_object('display_name', p.display_name, 'timezone', p.timezone,
                          'created_at', public.iso_ts(p.created_at)) from public.profiles p where p.id = uid),
    'children', coalesce((
      select json_agg(json_build_object('id', c.id, 'nickname', c.nickname, 'avatar', c.avatar, 'settings', c.settings,
               'schedule', c.schedule, 'word_list', c.word_list, 'videos', c.videos,
               'balance_seconds', c.balance_seconds, 'stars', c.stars, 'quests_done', c.quests_done,
               'created_at', public.iso_ts(c.created_at)) order by c.created_at, c.id)
      from public.children c where c.owner_id = uid), '[]'::json),
    'devices', coalesce((
      select json_agg(json_build_object('child_id', d.child_id, 'label', d.label,
               'paired_at', public.iso_ts(d.paired_at), 'last_seen', public.iso_ts(d.last_seen)) order by d.paired_at, d.label)
      from public.devices d join public.children c on c.id = d.child_id where c.owner_id = uid), '[]'::json),
    'quest_log', coalesce((
      select json_agg(x.j order by x.at desc, x.id desc) from (
        select json_build_object('child_id', q.child_id, 'subject', q.subject, 'correct', q.correct, 'total', q.total,
                 'passed', q.passed, 'seconds_awarded', q.seconds_awarded, 'duration_s', q.duration_s,
                 'at', public.iso_ts(q.created_at), 'detail', q.detail) as j, q.created_at as at, q.id as id
        from public.quest_log q join public.children c on c.id = q.child_id where c.owner_id = uid
        order by q.created_at desc, q.id desc limit 5000) x), '[]'::json),
    'requests', coalesce((
      select json_agg(x.j order by x.at desc, x.id desc) from (
        select (public.request_json(t) || jsonb_build_object('decided_by_you', t.decided_by = uid))::json as j,
               t.created_at as at, t.id as id
        from public.time_requests t join public.children c on c.id = t.child_id where c.owner_id = uid
        order by t.created_at desc, t.id desc limit 2000) x), '[]'::json),
    'activity', coalesce((
      select json_agg(x.j order by x.at desc, x.id desc) from (
        select json_build_object('child_id', e.child_id, 'at', public.iso_ts(e.at), 'ended_at', public.iso_ts(e.ended_at),
                 'kind', e.kind, 'actor', e.actor, 'data', e.data) as j, e.at as at, e.id as id
        from public.activity_events e join public.children c on c.id = e.child_id where c.owner_id = uid
        order by e.at desc, e.id desc limit 10000) x), '[]'::json),
    'members', coalesce((
      select json_agg(json_build_object('display_name', p.display_name, 'role', m.role,
               'created_at', public.iso_ts(m.created_at)) order by m.created_at, m.member_id)
      from public.family_members m join public.profiles p on p.id = m.member_id where m.owner_id = uid), '[]'::json));
end
$$;

-- ---------------------------------------------------------------------------
-- 14. Retention sweep: expired invite codes go too
-- ---------------------------------------------------------------------------

create or replace function public.purge_expired() returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.quest_tokens where expires_at < now() - interval '1 day';
  delete from public.pair_attempts where at < now() - interval '1 day';
  delete from public.rate_events where at < now() - interval '1 day';
  delete from public.spend_batches where created_at < now() - interval '2 days';
  delete from public.pairing_codes where expires_at < now();
  delete from public.invite_codes where expires_at < now();
  delete from public.device_rate where window_start < now() - interval '1 day';
  delete from public.activity_events where at < now() - interval '120 days';
  update public.quest_log set detail = null where detail is not null and created_at < now() - interval '120 days';
end
$$;

-- ---------------------------------------------------------------------------
-- 14b. device_child(): "no session" is not "not linked"
-- ---------------------------------------------------------------------------
-- A request that reaches the database with no signed-in user (auth.uid() is null: the token is missing or carries no
-- subject) now raises `auth`, so a client can tell "my session is missing, refresh it" from "this device has no
-- devices row (any more)", which stays `not_paired` and is the only reason a kid app may forget its pairing.
-- Grown-up RPCs keep `not_owner` for the same case (require_grownup is unchanged).
create or replace function public.device_child(p_lock boolean default false) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  found_child uuid;
begin
  if auth.uid() is null then
    raise exception 'auth' using errcode = 'P0001';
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

create or replace function public.unpair_self() returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'auth' using errcode = 'P0001';
  end if;
  delete from public.devices where user_id = auth.uid();
end
$$;

-- ---------------------------------------------------------------------------
-- 15. Privileges: new functions default to executable by everyone, so close each one explicitly
-- ---------------------------------------------------------------------------

do $$
declare
  fn text;
begin
  -- Callable by signed-in clients (grown-ups; the kid device for the first two).
  foreach fn in array array[
    'public.server_features()',
    'public.spend_time(int, uuid, text, text, timestamptz)',
    'public.decide_request(uuid, boolean, int, text)',
    'public.adjust_jar(uuid, int, text)',
    'public.rename_device(uuid, text)',
    'public.create_invite(text)',
    'public.accept_invite(text)',
    'public.list_family()',
    'public.remove_member(uuid)',
    'public.leave_family(uuid)',
    'public.revoke_invite(text)',
    'public.export_family()',
    'public.can_see_child(uuid)',
    'public.can_manage_child(uuid, text)',
    'public.valid_auto_answer(jsonb)',
    'public.valid_overrides(jsonb)',
    'public.schedule_overridden(jsonb, date)',
    'public.feature_list()'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated, service_role', fn);
  end loop;
  -- Internal: only other security definer functions and triggers call these.
  foreach fn in array array[
    'public.spend_time_core(int, uuid, text, text, timestamptz)',
    'public.roll_day(uuid)',
    'public.resolve_expired_requests(uuid)',
    'public.child_role(uuid, uuid)',
    'public.child_access_ok(uuid, uuid, text)',
    'public.assert_child_access(uuid, uuid, text)',
    'public.visible_child_ids(uuid)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to service_role', fn);
  end loop;
end
$$;
