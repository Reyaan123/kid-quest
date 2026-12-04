-- Minute Jar: round 2 (docs/overhaul/ROUND2-PLAN.md contract items 1-8, docs/overhaul/API.md section 15).
-- Applies on top of init, hardening, family, hardening2 and family2. Every function defined here is closed to the
-- signed-out role and runs with an empty search_path (every reference is schema-qualified).
--
-- New error codes (P0001, message = code): bonus_limit, not_allowed, already_member, quest_replaced.
-- New RPCs: set_member_role, save_push_subscription, delete_push_subscription.
-- Changed: server_features (now an object), create_invite (p_role required), accept_invite (already_member),
--   remove_member / leave_family (events, code revocation), set_pause (pause owner), add_bonus (requests cap),
--   start_quest / award_quest (one open set), spend_time (72 h late play), kid_state (jar_events),
--   request JSON (answered_by_name), activity read models (no detail for requests-only members).

-- ---------------------------------------------------------------------------
-- 1. Columns and tables
-- ---------------------------------------------------------------------------

-- Who set the pause in force and when (cleared when it ends); seconds the last carry-over trim removed.
alter table public.children
  add column locked_by uuid references public.profiles (id) on delete set null,
  add column locked_at timestamptz,
  add column rolled_trim_seconds int not null default 0 check (rolled_trim_seconds between 0 and 86400);
create index children_locked_by_idx on public.children (locked_by) where locked_by is not null;

-- Existing pauses: we do not know who set them or when; treat them as set long ago by someone else.
update public.children set locked_at = '-infinity'::timestamptz where locked and locked_at is null;

-- When the device last sent play (server time). Offline play is replayed with its own time (p_at), but never from
-- before the device's previous report, so a device that is online cannot backdate play (late flag, play cap, carry-over).
alter table public.devices add column last_spend_at timestamptz;

-- A newer start_quest of the same child voids this token (two tabs cannot both earn from one set).
alter table public.quest_tokens add column voided_at timestamptz;

-- The push for a request is sent once.
alter table public.time_requests add column push_sent_at timestamptz;

alter table public.activity_events drop constraint activity_events_kind_check;
alter table public.activity_events add constraint activity_events_kind_check
  check (kind in ('practice', 'play', 'bonus', 'request', 'decision', 'pause', 'resume', 'pause_ended', 'rules',
                  'words', 'device_linked', 'device_unlinked', 'adjust',
                  'member_joined', 'member_left', 'member_removed', 'role_changed'));

-- Play seconds per family-local day (the daily play cap is judged on the day the play happened). RPC-only.
create table public.play_days (
  child_id uuid not null references public.children (id) on delete cascade,
  day date not null,
  seconds int not null default 0 check (seconds between 0 and 864000),
  primary key (child_id, day)
);
alter table public.play_days enable row level security;
revoke all on public.play_days from authenticated, anon;
insert into public.play_days (child_id, day, seconds)
  select c.id, c.played_date, c.played_seconds from public.children c
  where c.played_date is not null and c.played_seconds > 0
  on conflict do nothing;

-- Server settings that are not secret but differ per environment (push URL) or rotate (VAPID public key). RPC-only.
create table public.app_config (
  key text primary key check (key ~ '^[a-z_]{1,40}$'),
  value text not null check (char_length(value) <= 2000)
);
alter table public.app_config enable row level security;
revoke all on public.app_config from authenticated, anon;
insert into public.app_config (key, value) values
  ('vapid_public_key', 'BLbXdE6p4qKBwFKHhCXgtEpr8lqOnKLgf0UccbQ3_57ORPxqa7MTm_OB8GOeON1peji1qj8JReya4_04dlajmgU'),
  ('push_open_url', '/kid-quest/parent/#today')
on conflict (key) do nothing;

-- Web Push subscriptions of grown-ups. Clients read and delete their own rows; writes go through the RPCs.
create table public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (char_length(endpoint) <= 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}={0,2}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,32}={0,2}$'),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id, created_at);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from authenticated, anon;
revoke all on sequence public.push_subscriptions_id_seq from authenticated, anon;
grant select, delete on public.push_subscriptions to authenticated;
create policy push_subscriptions_select on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy push_subscriptions_delete on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 2. Feature list
-- ---------------------------------------------------------------------------

create or replace function public.feature_list() returns jsonb
language sql immutable set search_path = ''
as $$
  select '["auto_answer","jar_adjust","late_play","word_case","word_multiword","request_note","family_members",
           "rename_device","practice_duration","play_cap","carry_over","holidays","export_family","setup_event",
           "detail_by_role","requests_limits","member_roles","one_open_quest","late_play_v2","jar_events","push"]'::jsonb
$$;

-- An object since round 2: the flags plus the public Web Push key.
create or replace function public.server_features() returns json
language sql stable security definer set search_path = ''
as $$
  select json_build_object(
    'features', public.feature_list(),
    'vapid_public_key', (select nullif(a.value, '') from public.app_config a where a.key = 'vapid_public_key'))
$$;

-- ---------------------------------------------------------------------------
-- 3. Shared helpers
-- ---------------------------------------------------------------------------

-- 60 grown-up writes per minute (add_bonus, decide_request, adjust_jar, set_pause), on the hardening2 counter.
create function public.grownup_write_hit() returns void
language sql security definer set search_path = ''
as $$ select public.device_hit('grownup_write', 60, interval '1 minute') $$;

create function public.display_name_of(p_user uuid) returns text
language sql stable security definer set search_path = ''
as $$ select nullif(btrim(p.display_name), '') from public.profiles p where p.id = p_user $$;

-- Request JSON gains answered_by_name (null while pending, for the automatic answer, expired and cancelled).
create or replace function public.request_json(r public.time_requests) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', r.id, 'child_id', r.child_id, 'minutes', r.minutes, 'reason', r.reason, 'status', r.status,
    'granted_minutes', r.granted_minutes, 'note', r.note, 'created_at', public.iso_ts(r.created_at),
    'expires_at', public.iso_ts(r.expires_at), 'decided_at', public.iso_ts(r.decided_at),
    'answered_by_name', case when r.status in ('approved', 'denied') and r.decided_by is not null
                             then public.display_name_of(r.decided_by) end)
$$;

-- Activity JSON; p_with_detail = false leaves the per-question detail out of practice items (requests-only members).
create function public.activity_json(e public.activity_events, p_nickname text, p_with_detail boolean) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', e.id, 'child_id', e.child_id, 'nickname', p_nickname,
    'at', public.iso_ts(e.at), 'ended_at', public.iso_ts(e.ended_at),
    'kind', e.kind, 'actor', e.actor, 'actor_id', e.actor_id,
    'actor_name', case when e.actor = 'parent' then public.display_name_of(e.actor_id) end,
    'data', case
      when e.kind = 'practice' and p_with_detail then
        (e.data - 'detail') || jsonb_build_object('detail',
          (select q.detail from public.quest_log q where q.id = (e.data ->> 'quest_log_id')::bigint))
      when e.kind = 'practice' then e.data - 'detail'
      when e.kind = 'request' then
        e.data || coalesce(
          (select jsonb_build_object('status', r.status, 'granted_minutes', r.granted_minutes)
             from public.time_requests r where r.id = (e.data ->> 'request_id')::uuid),
          '{}'::jsonb)
      else e.data
    end)
$$;

-- ---------------------------------------------------------------------------
-- 4. Play state: a pause counts from when it was set; the play cap is that day's counter
-- ---------------------------------------------------------------------------

create or replace function public.play_state_at(p_child uuid, p_at timestamptz) returns jsonb
language plpgsql stable security definer set search_path = ''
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
  v_played int;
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

  if v_block = 'ok' and c.locked and (c.locked_until is null or c.locked_until > p_at)
     and (c.locked_at is null or c.locked_at <= p_at) then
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

  -- Daily play cap: the seconds counted for the family-local day of p_at.
  if v_block = 'ok' and c.settings ? 'dailyPlayMaxMinutes' then
    v_cap := (c.settings ->> 'dailyPlayMaxMinutes')::int;
    select coalesce(sum(d.seconds), 0)::int into v_played from public.play_days d
      where d.child_id = p_child and d.day = v_date;
    if v_played >= v_cap * 60 then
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

-- A pause that ran out is cleaned up (and logged) lazily; its owner goes with it.
create or replace function public.finish_expired_pause(p_child uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  n int;
begin
  perform set_config('mj.via_rpc', '1', true);
  update public.children set locked = false, locked_until = null, locked_by = null, locked_at = null
    where id = p_child and locked and locked_until is not null and locked_until <= now();
  get diagnostics n = row_count;
  perform set_config('mj.via_rpc', '0', true);
  if n > 0 then
    perform public.log_activity(p_child, 'pause_ended', 'system', null, '{}'::jsonb);
  end if;
end
$$;

-- Day rollover: also remembers how many seconds the trim removed, so play from before the trim can be paid from them.
create or replace function public.roll_day(p_child uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_today date := public.family_day(p_child);
  c public.children;
  v_keep int;
  v_seen timestamptz;
  v_absorbable int;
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
    -- Only play that can really have happened offline before the new day may later be paid from the trimmed seconds:
    -- at most the time between the devices' last play report and the start of today.
    select max(d.last_spend_at) into v_seen from public.devices d where d.child_id = p_child;
    v_absorbable := case when v_seen is null then 0 else least(86400, greatest(0,
      floor(extract(epoch from (public.local_day_start(public.family_tz(p_child), v_today) - v_seen)))))::int end;
    update public.children
      set balance_seconds = v_keep, rolled_date = v_today,
          rolled_trim_seconds = least(c.balance_seconds - v_keep, v_absorbable)
      where id = p_child;
    if round((c.balance_seconds - v_keep) / 60.0) >= 1 then
      perform public.log_activity(p_child, 'adjust', 'system', null, jsonb_build_object(
        'minutes', -round((c.balance_seconds - v_keep) / 60.0)::int, 'reason', 'carry_over'));
    end if;
  else
    update public.children set rolled_date = v_today, rolled_trim_seconds = 0 where id = p_child;
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 5. "If I don't answer": granted_minutes records what really fitted
-- ---------------------------------------------------------------------------

create or replace function public.resolve_expired_requests(p_child uuid) returns void
language plpgsql security definer set search_path = ''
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
  v_fit int;
begin
  if not exists (select 1 from public.time_requests t
                  where t.child_id = p_child and t.status = 'pending' and t.expires_at <= now()) then
    return;
  end if;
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
        v_fit := round((v_new - v_old) / 60.0)::int;
        update public.time_requests
          set status = 'approved', granted_minutes = case when v_fit >= 1 then v_fit else v_grant end,
              decided_at = r.expires_at, decided_by = null
          where id = r.id;
        perform public.log_activity(p_child, 'decision', 'system', null, jsonb_build_object(
          'request_id', r.id, 'approved', true, 'minutes_requested', r.minutes,
          'minutes_granted', v_fit, 'auto', true), r.expires_at);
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
  perform public.roll_day(p_child);
end
$$;

-- ---------------------------------------------------------------------------
-- 6. Kid side: jar_events, one open set, late play judged when it happened
-- ---------------------------------------------------------------------------

-- The child's last 20 jar changes by grown-ups or rules in the last 7 days (gifts, answers, take-backs, undo).
create function public.jar_events_json(p_child uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(x.j order by x.at desc, x.id desc), '[]'::jsonb)
  from (
    select jsonb_build_object(
        'id', e.id,
        'kind', case
          when e.kind = 'bonus' then 'gift'
          when e.kind = 'adjust' and e.data ->> 'reason' = 'undo' then 'undo'
          when e.kind = 'adjust' then 'take_back'
          when coalesce((e.data ->> 'auto')::boolean, false) then 'auto_answer'
          else 'answer' end,
        'minutes', case when e.kind = 'decision' then (e.data ->> 'minutes_granted')::int
                        else (e.data ->> 'minutes')::int end,
        'actor_name', case when e.actor = 'parent' then public.display_name_of(e.actor_id) end,
        'reason', case when e.kind = 'adjust' then e.data ->> 'reason' end,
        'note', case when e.kind = 'decision' then e.data ->> 'note' end,
        'at', public.iso_ts(e.at)) as j,
      e.at as at, e.id as id
    from public.activity_events e
    where e.child_id = p_child and e.at > now() - interval '7 days'
      and (e.kind in ('bonus', 'adjust')
           or (e.kind = 'decision' and coalesce((e.data ->> 'approved')::boolean, false)
               and coalesce((e.data ->> 'minutes_granted')::int, 0) > 0))
    order by e.at desc, e.id desc
    limit 20
  ) x
$$;

create or replace function public.kid_state_core() returns json
language plpgsql security definer set search_path = ''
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
    'jar_events', public.jar_events_json(cid),
    'features', public.feature_list(),
    'server_now', public.iso_ts(now()));
end
$$;

-- start_quest: opening a set voids the child's other open sets.
create or replace function public.start_quest(p_subject text, p_lesson uuid default null) returns json
language plpgsql security definer set search_path = ''
as $$
declare
  cid uuid := public.device_child(true);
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

  update public.quest_tokens set voided_at = now()
    where child_id = cid and result is null and voided_at is null and expires_at > now();
  insert into public.quest_tokens (child_id, subject, lesson_id, expected_total)
    values (cid, p_subject, lesson_ref, total) returning id into token;
  return json_build_object('quest_id', token, 'total', total);
end
$$;

-- award_quest: a voided token is quest_replaced (after the replay of a stored result, before quest_expired).
create or replace function public.award_quest(p_quest uuid, p_correct int, p_detail jsonb default null) returns json
language plpgsql security definer set search_path = ''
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
  if t.voided_at is not null then
    raise exception 'quest_replaced' using errcode = 'P0001';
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

-- spend_time_core: p_at up to 72 h back (never before pairing, never in the future); rules judged at p_at; the play cap
-- counted on p_at's family day; play from before the last carry-over trim is paid from the trimmed seconds first.
create or replace function public.spend_time_core(
  p_seconds int, p_batch uuid, p_kind text default null, p_ref text default null, p_at timestamptz default null
) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  cid uuid := public.device_child(true);
  spent int := least(greatest(coalesce(p_seconds, 0), 0), 120);
  v_now timestamptz := now();
  v_end timestamptz;
  v_floor timestamptz;
  v_clamped boolean := false;
  v_paired timestamptz;
  v_last_spend timestamptz;
  c public.children;
  v_tz text;
  v_day date;
  v_today date;
  v_absorb int := 0;
  new_balance int;
  inserted uuid;
  v_title text;
  v_ref_ok boolean := false;
  v_event bigint;
  v_late boolean := false;
begin
  if p_batch is null then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  insert into public.spend_batches (batch_id, child_id) values (p_batch, cid)
    on conflict (batch_id) do nothing returning batch_id into inserted;
  if inserted is null then
    select balance_seconds into new_balance from public.children where id = cid;
    return new_balance;
  end if;

  select d.paired_at, d.last_spend_at into v_paired, v_last_spend from public.devices d where d.user_id = auth.uid();
  v_end := least(coalesce(p_at, v_now), v_now);
  v_floor := greatest(v_now - interval '72 hours', coalesce(v_paired, v_now - interval '72 hours'));
  if v_end < v_floor then
    v_end := v_floor;
    v_clamped := true;
  end if;
  -- Not before the previous report (2 minutes of slack for batches in flight); judged normally at that time.
  if v_last_spend is not null and v_end < v_last_spend - interval '2 minutes' then
    v_end := least(v_now, v_last_spend - interval '2 minutes');
    v_clamped := false;
  end if;

  perform public.roll_day(cid);
  v_tz := public.family_tz(cid);
  v_today := (v_now at time zone v_tz)::date;
  v_day := (v_end at time zone v_tz)::date;
  -- Judged before this batch is counted, at the moment the play happened.
  if not v_clamped then
    v_late := public.play_state_at(cid, v_end) ->> 'block' not in ('ok', 'empty');
  end if;

  select * into c from public.children where id = cid;
  if spent > 0 and c.rolled_trim_seconds > 0 and c.rolled_date is not null
     and v_end < public.local_day_start(v_tz, c.rolled_date) then
    v_absorb := least(spent, c.rolled_trim_seconds);
  end if;
  update public.children set
      balance_seconds = greatest(0, balance_seconds - (spent - v_absorb)),
      rolled_trim_seconds = rolled_trim_seconds - v_absorb,
      played_seconds = case when v_day <> v_today then played_seconds
                            when played_date = v_today then played_seconds + spent else spent end,
      played_date = case when v_day = v_today then v_today else played_date end
    where id = cid returning balance_seconds into new_balance;
  if spent > 0 then
    insert into public.play_days as p (child_id, day, seconds) values (cid, v_day, spent)
      on conflict (child_id, day) do update set seconds = least(864000, p.seconds + excluded.seconds);
  end if;
  update public.devices set last_seen = v_now, last_spend_at = v_now where user_id = auth.uid();

  if spent > 0 and p_kind is not null and p_ref is not null then
    if p_kind = 'video' and p_ref ~ '^[A-Za-z0-9_-]{11}$' then
      select left(v ->> 'title', 100) into v_title
        from public.children x, jsonb_array_elements(x.videos) v
        where x.id = cid and v ->> 'id' = p_ref limit 1;
      v_ref_ok := v_title is not null;
    elsif p_kind = 'game' and p_ref in ('pairs', 'toggle') then
      v_title := case p_ref when 'pairs' then 'Pairs' else 'Toggle' end;
      v_ref_ok := true;
    end if;
    if v_ref_ok then
      select e.id into v_event from public.activity_events e
        where e.child_id = cid and e.kind = 'play' and e.data ->> 'ref' = p_ref
          and (coalesce(e.data ->> 'late', 'false') = 'true') = v_late
          and e.at <= v_end and e.ended_at > v_end - interval '120 seconds'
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

-- ---------------------------------------------------------------------------
-- 7. Grown-up writes: rate limit, requests-only gift cap, pauses with an owner, granted = what fitted
-- ---------------------------------------------------------------------------

create or replace function public.decide_request(p_id uuid, p_approve boolean, p_minutes int default null, p_note text default null)
returns json
language plpgsql security definer set search_path = ''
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
  perform public.grownup_write_hit();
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
    -- A requests-only member may say yes, but not turn a 10-minute request into an hour (that would bypass bonus_limit).
    if v_granted > r.minutes and public.child_role(uid, r.child_id) = 'requests' then
      raise exception 'bonus_limit' using errcode = 'P0001';
    end if;
    update public.children set balance_seconds = least(86400, balance_seconds + v_granted * 60)
      where id = r.child_id returning balance_seconds into v_balance;
    v_actual := round((v_balance - v_old) / 60.0)::int;
    if v_actual >= 1 then
      v_granted := v_actual;
    end if;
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

-- set_pause: records the pause's owner. A requests-only member cannot lift or shorten a pause someone else set.
create or replace function public.set_pause(p_child uuid, p_mode text) returns json
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := public.require_grownup();
  c public.children;
  v_role text;
  v_tz text;
  v_local timestamp;
  v_wake time;
  v_cand timestamp;
  v_until timestamptz := null;
  v_lock boolean := true;
  v_active boolean;
  v_by uuid := uid;
  v_at timestamptz := now();
begin
  perform public.assert_child_access(uid, p_child, 'requests');
  if p_mode is null or p_mode not in ('hour', 'tomorrow', 'indefinite', 'off') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform public.grownup_write_hit();
  select * into c from public.children x where x.id = p_child for update;
  v_role := public.child_role(uid, p_child);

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

  v_active := c.locked and (c.locked_until is null or c.locked_until > now());
  if v_role = 'requests' and v_active and c.locked_by is distinct from uid then
    -- Someone else's pause: never lift it, never end it earlier; a longer one keeps the original owner.
    if not v_lock or (c.locked_until is null and v_until is not null)
       or (c.locked_until is not null and v_until is not null and v_until < c.locked_until) then
      raise exception 'not_allowed' using errcode = 'P0001';
    end if;
    v_by := c.locked_by;
    v_at := c.locked_at;
  end if;

  perform set_config('mj.via_rpc', '1', true);
  update public.children
    set locked = v_lock, locked_until = v_until,
        locked_by = case when v_lock then v_by end,
        locked_at = case when v_lock then v_at end
    where id = p_child returning * into c;
  perform set_config('mj.via_rpc', '0', true);

  if v_lock then
    perform public.log_activity(p_child, 'pause', 'parent', uid,
      jsonb_build_object('until', public.iso_ts(v_until), 'mode', p_mode));
  else
    perform public.log_activity(p_child, 'resume', 'parent', uid, '{}'::jsonb);
  end if;
  -- The pause owner and the trim counter are internal.
  return (to_jsonb(c) - 'locked_by' - 'locked_at' - 'rolled_trim_seconds')::json;
end
$$;

-- add_bonus: a requests-only member may give at most 30 minutes per child per family-local day.
create or replace function public.add_bonus(p_child uuid, p_minutes int) returns int
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := public.require_grownup();
  old_balance int;
  new_balance int;
  v_tz text;
  v_day date;
  v_given int;
begin
  perform public.assert_child_access(uid, p_child, 'requests');
  if p_minutes is null or p_minutes < 1 or p_minutes > 120 then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform public.grownup_write_hit();
  perform 1 from public.children where id = p_child for update;
  if public.child_role(uid, p_child) = 'requests' then
    v_tz := public.family_tz(p_child);
    v_day := (now() at time zone v_tz)::date;
    select coalesce(sum((e.data ->> 'minutes')::int), 0)::int into v_given
      from public.activity_events e
      where e.child_id = p_child and e.kind = 'bonus' and e.actor_id = uid
        and e.at >= public.local_day_start(v_tz, v_day) and e.at < public.local_day_start(v_tz, v_day + 1);
    if v_given + p_minutes > 30 then
      raise exception 'bonus_limit' using errcode = 'P0001';
    end if;
  end if;
  perform public.roll_day(p_child);
  select balance_seconds into old_balance from public.children where id = p_child;
  update public.children set balance_seconds = least(86400, balance_seconds + p_minutes * 60)
    where id = p_child returning balance_seconds into new_balance;
  perform public.log_activity(p_child, 'bonus', 'parent', uid,
    jsonb_build_object('minutes', round((new_balance - old_balance) / 60.0)::int));
  return new_balance;
end
$$;

create or replace function public.adjust_jar(p_child uuid, p_minutes int, p_reason text default null) returns int
language plpgsql security definer set search_path = ''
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
  perform public.grownup_write_hit();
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

-- ---------------------------------------------------------------------------
-- 8. Read models: no practice detail for requests-only members; undone gifts are not "given"
-- ---------------------------------------------------------------------------

drop function public.child_today(uuid);

create function public.child_today(p_child uuid, p_uid uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  c public.children;
  v_tz text := public.family_tz(p_child);
  v_today date := (now() at time zone public.family_tz(p_child))::date;
  v_a timestamptz := public.local_day_start(public.family_tz(p_child), v_today);
  v_b timestamptz := public.local_day_start(public.family_tz(p_child), v_today + 1);
  v_detail_ok boolean := public.child_access_ok(p_uid, p_child, 'full');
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
         greatest(0, coalesce(sum((e.data ->> 'minutes')::int) filter (where e.kind = 'bonus'), 0)
          + coalesce(sum((e.data ->> 'minutes_granted')::int) filter (where e.kind = 'decision'), 0)
          + coalesce(sum((e.data ->> 'minutes')::int) filter (where e.kind = 'adjust' and e.data ->> 'reason' = 'undo'), 0))
          * 60
    into v_played, v_given
    from public.activity_events e where e.child_id = p_child and e.at >= v_a and e.at < v_b;

  select max(d.last_seen) into v_last_seen from public.devices d where d.child_id = p_child;
  v_state := public.play_state_at(p_child, now());
  select e.data ->> 'title' into v_title from public.activity_events e
    where e.child_id = p_child and e.kind = 'play' and e.ended_at > now() - interval '90 seconds'
      and coalesce(e.data ->> 'late', 'false') <> 'true'
    order by e.ended_at desc limit 1;
  select t.subject into v_subject from public.quest_tokens t
    where t.child_id = p_child and t.result is null and t.voided_at is null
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
      select public.activity_json(e, c.nickname, v_detail_ok) as j, e.at as at, e.id as id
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

create or replace function public.today_overview() returns json
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := public.require_grownup();
  v_child uuid;
  v_result jsonb;
begin
  perform public.expire_my_requests(uid);
  for v_child in select x from public.visible_child_ids(uid) x order by 1 loop
    perform public.finish_expired_pause(v_child);
    perform public.roll_day(v_child);
  end loop;
  select coalesce(jsonb_agg(public.child_today(c.id, uid)
           || jsonb_build_object('role', public.child_role(uid, c.id), 'features', public.feature_list())
           order by c.created_at, c.id), '[]'::jsonb) into v_result
    from public.children c where c.id in (select public.visible_child_ids(uid));
  return v_result::json;
end
$$;

create or replace function public.activity_feed(p_child uuid default null, p_day date default null) returns json
language plpgsql security definer set search_path = ''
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
      select public.activity_json(e, c.nickname, public.child_access_ok(uid, c.id, 'full')) as j, e.at as at, e.id as id
      from public.activity_events e join public.children c on c.id = e.child_id
      where c.id in (select public.visible_child_ids(uid)) and (p_child is null or c.id = p_child)
        and e.at >= public.local_day_start(v_tz, v_day) and e.at < public.local_day_start(v_tz, v_day + 1)
      order by e.at desc, e.id desc
      limit 300
    ) x;
  return v_result::json;
end
$$;

drop function public.activity_json(public.activity_events, text);

create or replace function public.week_totals(p_child uuid, p_tz text, p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = ''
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
           (greatest(0, coalesce(sum((data ->> 'minutes')::int) filter (where kind = 'bonus'), 0)
             + coalesce(sum((data ->> 'minutes_granted')::int) filter (where kind = 'decision'), 0)
             + coalesce(sum((data ->> 'minutes')::int) filter (where kind = 'adjust' and data ->> 'reason' = 'undo'), 0))
             * 60)::int as given
    from public.activity_events
    where child_id = p_child and at >= public.local_day_start(p_tz, p_from)
      and at < public.local_day_start(p_tz, p_to)
  ) e
$$;

-- ---------------------------------------------------------------------------
-- 9. Members: explicit roles, no silent role changes, a trail for joins, leaves, removals and role changes
-- ---------------------------------------------------------------------------

-- Logs one member event on every child of the owner's family.
create function public.log_member_event(p_owner uuid, p_kind text, p_actor uuid, p_data jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_child uuid;
begin
  for v_child in select c.id from public.children c where c.owner_id = p_owner order by c.id loop
    perform public.log_activity(v_child, p_kind, 'parent', p_actor, p_data);
  end loop;
end
$$;

-- A member who leaves, is removed or loses full access keeps no live pairing codes for the family's children.
create function public.revoke_member_codes(p_owner uuid, p_member uuid) returns void
language sql security definer set search_path = ''
as $$
  delete from public.pairing_codes pc
  where pc.created_by = p_member and pc.child_id in (select c.id from public.children c where c.owner_id = p_owner)
$$;

drop function public.create_invite(text);

create function public.create_invite(p_role text) returns json
language plpgsql security definer set search_path = ''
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

-- accept_invite: an existing member is told already_member; the role never changes and the code stays usable.
create or replace function public.accept_invite(p_code text) returns json
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := public.require_grownup();
  v_code text := upper(btrim(coalesce(p_code, '')));
  inv public.invite_codes;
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
  if exists (select 1 from public.family_members m where m.owner_id = inv.owner_id and m.member_id = uid) then
    raise exception 'already_member' using errcode = 'P0001';
  end if;
  if (select count(*) from public.family_members m where m.owner_id = inv.owner_id) >= 5 then
    raise exception 'too_many_members' using errcode = 'P0001';
  end if;
  if (select count(*) from public.family_members m where m.member_id = uid) >= 3 then
    raise exception 'too_many_families' using errcode = 'P0001';
  end if;
  delete from public.invite_codes where code = v_code;
  insert into public.family_members (owner_id, member_id, role) values (inv.owner_id, uid, inv.role);
  perform public.log_member_event(inv.owner_id, 'member_joined', uid, jsonb_build_object(
    'member_id', uid, 'name', coalesce(public.display_name_of(uid), 'Grown-up'), 'role', inv.role));
  return json_build_object('owner_id', inv.owner_id,
    'owner_name', coalesce(public.display_name_of(inv.owner_id), 'Grown-up'), 'role', inv.role);
end
$$;

-- set_member_role: the owner changes a member's role (p_family is the owner's own user id).
create function public.set_member_role(p_family uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := public.require_grownup();
  v_old text;
begin
  if p_family is null or p_family <> uid then
    raise exception 'not_owner' using errcode = 'P0001';
  end if;
  if p_role is null or p_role not in ('full', 'requests') then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  select m.role into v_old from public.family_members m where m.owner_id = uid and m.member_id = p_user for update;
  if v_old is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  if v_old = p_role then
    return;
  end if;
  update public.family_members set role = p_role where owner_id = uid and member_id = p_user;
  if p_role = 'requests' then
    perform public.revoke_member_codes(uid, p_user);
  end if;
  perform public.log_member_event(uid, 'role_changed', uid, jsonb_build_object(
    'member_id', p_user, 'name', coalesce(public.display_name_of(p_user), 'Grown-up'), 'role', p_role, 'from', v_old));
end
$$;

create or replace function public.remove_member(p_member uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := public.require_grownup();
  v_role text;
begin
  delete from public.family_members where owner_id = uid and member_id = p_member returning role into v_role;
  if v_role is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  perform public.revoke_member_codes(uid, p_member);
  perform public.log_member_event(uid, 'member_removed', uid, jsonb_build_object(
    'member_id', p_member, 'name', coalesce(public.display_name_of(p_member), 'Grown-up'), 'role', v_role));
end
$$;

create or replace function public.leave_family(p_owner uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := public.require_grownup();
  v_role text;
begin
  delete from public.family_members where owner_id = p_owner and member_id = uid returning role into v_role;
  if v_role is null then
    raise exception 'not_found' using errcode = 'P0001';
  end if;
  perform public.revoke_member_codes(p_owner, uid);
  perform public.log_member_event(p_owner, 'member_left', uid, jsonb_build_object(
    'member_id', uid, 'name', coalesce(public.display_name_of(uid), 'Grown-up'), 'role', v_role));
end
$$;

-- ---------------------------------------------------------------------------
-- 10. Web Push
-- ---------------------------------------------------------------------------

-- Only real push services: the edge function posts to these URLs, so anything else would be a request forgery path.
create function public.valid_push_endpoint(p_endpoint text) returns boolean
language plpgsql immutable set search_path = ''
as $$
declare
  v_host text;
begin
  if p_endpoint is null or char_length(p_endpoint) > 1000 or p_endpoint !~ '^https://[A-Za-z0-9.-]+/[!-~]*$' then
    return false;
  end if;
  v_host := lower(substring(p_endpoint from '^https://([A-Za-z0-9.-]+)/'));
  return v_host = 'fcm.googleapis.com'
      or v_host ~ '^([a-z0-9-]+\.)*push\.apple\.com$'
      or v_host ~ '^([a-z0-9-]+\.)*push\.services\.mozilla\.com$'
      or v_host ~ '^([a-z0-9-]+\.)*notify\.windows\.com$';
end
$$;

create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := public.require_grownup();
begin
  if not public.valid_push_endpoint(p_endpoint)
     or p_p256dh is null or p_p256dh !~ '^[A-Za-z0-9_-]{80,100}={0,2}$'
     or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{16,32}={0,2}$' then
    raise exception 'invalid_input' using errcode = 'P0001';
  end if;
  perform public.device_hit('push_subscribe', 20, interval '1 minute');
  perform pg_advisory_xact_lock(hashtextextended('push:' || uid::text, 0));
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (uid, p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update
      set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  delete from public.push_subscriptions where id in (
    select s.id from public.push_subscriptions s where s.user_id = uid
    order by s.created_at desc, s.id desc offset 10);
end
$$;

create function public.delete_push_subscription(p_endpoint text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := public.require_grownup();
begin
  delete from public.push_subscriptions where user_id = uid and endpoint = p_endpoint;
end
$$;

-- Called by the send-push edge function (service role): claims the request once, while it is pending and fresh, and
-- returns the message plus every subscription of the family's grown-ups (the owner and all members).
create function public.claim_push(p_request uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  r public.time_requests;
  v_owner uuid;
  v_nick text;
  v_subs jsonb;
begin
  update public.time_requests set push_sent_at = now()
    where id = p_request and push_sent_at is null and status = 'pending' and created_at > now() - interval '2 minutes'
    returning * into r;
  if r.id is null then
    return null;
  end if;
  select c.owner_id, c.nickname into v_owner, v_nick from public.children c where c.id = r.child_id;
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)
                            order by s.id), '[]'::jsonb) into v_subs
    from public.push_subscriptions s
    where s.user_id = v_owner
       or s.user_id in (select m.member_id from public.family_members m where m.owner_id = v_owner);
  return jsonb_build_object(
    'title', 'Minute Jar',
    'body', v_nick || ' asks for ' || r.minutes || ' more minutes',
    'url', coalesce((select a.value from public.app_config a where a.key = 'push_open_url'), '/kid-quest/parent/#today'),
    'tag', 'mj-request-' || r.id,
    'request_id', r.id,
    'subscriptions', v_subs);
end
$$;

-- The edge function drops subscriptions the push service reports gone (404/410).
create function public.drop_push_endpoint(p_endpoint text) returns void
language sql security definer set search_path = ''
as $$ delete from public.push_subscriptions where endpoint = p_endpoint $$;

-- pg_net is optional: without it (or without a configured URL) requests are created exactly as before.
do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
exception when others then
  raise notice 'pg_net not available: %', sqlerrm;
end
$$;

-- After a request is created, queue a POST to send-push (pg_net sends it after commit). Never fails the insert.
create function public.time_request_push() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select a.value into v_url from public.app_config a where a.key = 'push_function_url';
  if v_url is null or v_url = '' then
    return null;
  end if;
  select a.value into v_secret from public.app_config a where a.key = 'push_hook_secret';
  begin
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 5000)'
      using v_url, jsonb_build_object('request_id', new.id),
            jsonb_strip_nulls(jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret));
  exception when others then
    raise warning 'push not queued: %', sqlerrm;
  end;
  return null;
end
$$;

create trigger time_requests_push after insert on public.time_requests
  for each row execute function public.time_request_push();

-- ---------------------------------------------------------------------------
-- 11. Retention: batch ids 14 days (a replay after a long weekend is still ignored), per-day play 60 days,
--     anonymous accounts that never paired (or were unlinked) after 7 days
-- ---------------------------------------------------------------------------

create or replace function public.purge_expired() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.quest_tokens where expires_at < now() - interval '1 day';
  delete from public.pair_attempts where at < now() - interval '1 day';
  delete from public.rate_events where at < now() - interval '1 day';
  delete from public.spend_batches where created_at < now() - interval '14 days';
  delete from public.pairing_codes where expires_at < now();
  delete from public.invite_codes where expires_at < now();
  delete from public.device_rate where window_start < now() - interval '1 day';
  delete from public.play_days where day < (now() at time zone 'UTC')::date - 60;
  delete from public.activity_events where at < now() - interval '120 days';
  update public.quest_log set detail = null where detail is not null and created_at < now() - interval '120 days';
end
$$;

create function public.purge_anonymous_users() returns int
language plpgsql security definer set search_path = ''
as $$
declare
  n int;
begin
  delete from auth.users u where u.id in (
    select x.id from auth.users x
    where x.is_anonymous
      and greatest(x.created_at, coalesce(x.last_sign_in_at, x.created_at), coalesce(x.updated_at, x.created_at)) < now() - interval '7 days'
      and not exists (select 1 from public.devices d where d.user_id = x.id)
    order by x.created_at
    limit 5000);
  get diagnostics n = row_count;
  return n;
end
$$;

do $$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    perform cron.schedule('minutejar-purge-anon', '23 3 * * *', 'select public.purge_anonymous_users()');
  end if;
exception when others then
  raise warning 'pg_cron job minutejar-purge-anon not scheduled: %', sqlerrm;
end
$$;

-- ---------------------------------------------------------------------------
-- 12. Privileges
-- ---------------------------------------------------------------------------

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.server_features()',
    'public.create_invite(text)',
    'public.set_member_role(uuid, uuid, text)',
    'public.save_push_subscription(text, text, text)',
    'public.delete_push_subscription(text)'
  ] loop
    execute format('revoke all on function %s from public, anon', fn);
    execute format('grant execute on function %s to authenticated, service_role', fn);
  end loop;
  foreach fn in array array[
    'public.grownup_write_hit()',
    'public.display_name_of(uuid)',
    'public.activity_json(public.activity_events, text, boolean)',
    'public.child_today(uuid, uuid)',
    'public.jar_events_json(uuid)',
    'public.log_member_event(uuid, text, uuid, jsonb)',
    'public.revoke_member_codes(uuid, uuid)',
    'public.valid_push_endpoint(text)',
    'public.claim_push(uuid)',
    'public.drop_push_endpoint(text)',
    'public.time_request_push()',
    'public.purge_anonymous_users()',
    'public.request_json(public.time_requests)',
    'public.play_state_at(uuid, timestamptz)',
    'public.finish_expired_pause(uuid)',
    'public.roll_day(uuid)',
    'public.resolve_expired_requests(uuid)',
    'public.week_totals(uuid, text, date, date)',
    'public.spend_time_core(int, uuid, text, text, timestamptz)',
    'public.kid_state_core()',
    'public.purge_expired()'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to service_role', fn);
  end loop;
end
$$;
