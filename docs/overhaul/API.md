# Minute Jar: backend API contract

The exact client contract for `src/shared/api/parentApi.ts`, `src/shared/api/kidApi.ts` and the demo adapter (`src/shared/demo/*`). Everything here is implemented by `supabase/migrations/20261203000000_family.sql` (on top of the init and hardening migrations) and proven by `supabase/tests/07_family.sql`. Behaviour comes from `docs/overhaul/PRODUCT.md` section 12; where this document and PRODUCT.md differ, this document is what the database actually does (differences are listed in section 11).

Contents: 1 conventions, 2 who can do what, 3 tables the client reads, 4 kid RPCs, 5 parent RPCs, 6 realtime, 7 play state and day rules, 8 data shapes, 9 error codes, 10 edge function, 11 deviations and client duties, 12 demo adapter checklist, 13 local development, **14 family layer 2** (`supabase/migrations/20261205000000_family2.sql`, pgTAP `09_family2.sql`: auto-answer, take time back, late play, request notes, a second grown-up, device names, play cap, carry-over, holidays, export, feature list). Section 14 supersedes the older sections where they differ (`decide_request` and `spend_time` gained a parameter, `play_state.block` gained `play_cap`, grown-up RPCs accept invited members).

---

## 1. Conventions

- **Transport**: `supabase.rpc(name, args)` for RPCs, `supabase.from(table)` for the few direct reads and writes below. Args are the SQL parameter names (`p_child`, `p_minutes`, ...). A parameter with a default can be left out.
- **Casing**: every JSON key the database produces is `snake_case`. The TypeScript contracts in PRODUCT.md section 13.2 are camelCase, so the Supabase adapters map keys (suggested: one `camelize()` for object keys, nothing smarter). Values inside `settings`, `schedule` and `settings.subjects` are already camelCase on purpose (they are the `Rules` / `Schedule` types) and must **not** be re-mapped. Activity `data` payloads are snake_case in storage; the adapter maps them to the camelCase `ActivityItem` shapes (table in 8.4).
- **Timestamps**: every timestamp inside RPC JSON is an ISO-8601 UTC string with milliseconds and a `Z`, e.g. `"2026-12-03T15:00:00.000Z"`. Direct table reads through PostgREST return Postgres' own format (`"2026-12-02T07:27:10.432+00:00"`); both parse with `new Date(...)`. Dates (`week_start`, `days[].date`, `earned_date`) are `YYYY-MM-DD` strings with no time zone.
- **Ids**: uuids are strings. `activity_events.id` is a bigint that arrives as a JSON **number** (`548`); the contract type says `string`, so adapters do `String(id)`.
- **Errors**: a database error reaches supabase-js as `error = { code: 'P0001', message: '<our code>', details, hint }`. For our own failures `message` is exactly the lowercase code from section 9 (`'not_now'`, `'daily_limit'`, ...), so `Result.code = error.message` when `error.code === 'P0001'`. `details` carries extra data only for `not_pending` (the request's current status). Permission problems are `code '42501'` (`permission denied for ...`); check-constraint failures are `code '23514'`. The existing `friendlyError()` in `src/shared/backend.ts` already turns known codes into plain sentences; add the new ones from section 9.
- **Who is calling**: a *grown-up* is a signed-in non-anonymous user with a `profiles` row. A *device* is an anonymous user with a `devices` row (made by `pair_device`). The signed-out role (`anon`) can call nothing and read nothing. Section 2 has the full matrix.
- **The jar is `children.balance_seconds`** (0..86400). Seconds, not minutes, everywhere in the database.
- **Idempotency**: `award_quest` replays the stored result for a token; `spend_time` ignores a repeated batch id; `request_time` returns the existing pending request. Clients may safely retry all three.

---

## 2. Who can do what

| Capability | Grown-up (owner of the child) | Other grown-up | Device paired to the child | Other device / unpaired anonymous | Signed out |
|---|---|---|---|---|---|
| Read the child row | yes | no | yes (own child only) | no | no |
| Edit name, avatar, settings, schedule, word list, videos (direct update) | yes | no | no | no | no |
| Change the jar, stars, ledger, pause (direct update) | **no** (RPC only) | no | no | no | no |
| `add_bonus`, `set_pause`, `decide_request`, `list_requests`, `today_overview`, `activity_feed`, `weekly_summary`, `child_insights` | yes | `not_owner` / empty | `not_owner` | `not_owner` | permission denied |
| `kid_state`, `start_quest`, `award_quest`, `spend_time`, `request_time`, `cancel_request`, `unpair_self` | `not_paired` | `not_paired` | yes | `not_paired` | permission denied |
| Read `time_requests` rows | yes | no rows | yes (own child's) | no rows | permission denied |
| Read `activity_events`, `quest_log` | yes | no rows | **no rows** | no rows | permission denied |
| Write `time_requests`, `activity_events`, `quest_log`, `quest_tokens`, `spend_batches` | never directly (RPCs and triggers only) | | | | |

Internal helpers (`play_state`, `family_tz`, `family_day`, `log_activity`, `streak_days_at`, ...) exist in the database but are **not callable by clients** (execute revoked). There is no client RPC called `play_state`; the state arrives inside `kid_state` and `today_overview`.

---

## 3. Tables the client reads or writes directly

Row-level security is on for every table. Reads go through `supabase.from(...).select(...)`.

### 3.1 `profiles` (own row: read, and update four columns)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | = `auth.users.id` |
| `display_name` | text | 0..60 chars, no `<` or `>`. Shown to the kids as "Send to {name}". Updatable. |
| `timezone` | text | IANA name, default `America/New_York`. Updatable. Anything not in Postgres' `pg_timezone_names` raises `invalid_timezone`. |
| `teaching` | boolean | default false. Updatable. The Classes tab switch. |
| `onboarded` | boolean | default false. Updatable. Set true when onboarding step 3 is left. |
| `created_at` | timestamptz | read only |

`update profiles set ... where id = <me>` may only set `display_name, timezone, teaching, onboarded`. Anything else is `42501`. A profile row is created by a trigger when a (non-anonymous) user signs up; the display name comes from `options.data.display_name` in `signUp` (fallback: the email's local part).

### 3.2 `children` (owner: select, insert, update, delete; device: select own)

| Column | Type | Direct write? | Notes |
|---|---|---|---|
| `id` | uuid | insert only (default `gen_random_uuid()`) | |
| `owner_id` | uuid | insert only, must equal the caller | |
| `nickname` | text | yes | 1..20 chars after trim |
| `avatar` | text | yes | `blue purple teal green gold red` |
| `settings` | jsonb | yes | `Rules` (8.1), validated by `valid_settings` |
| `schedule` | jsonb | yes | `Schedule` (8.2), validated by `valid_schedule`; default is the PRODUCT default with `enabled: false` |
| `word_list` | jsonb | yes | array of up to 30 distinct lowercase words (8.3) |
| `videos` | jsonb | yes | up to 60 `{id, title}`; **default is now `[]`**, the client adds defaults when it creates a child |
| `balance_seconds` | int | **no** | the jar, 0..86400 |
| `earned_date` | date | **no** | the family-local day of `earned_seconds` |
| `earned_seconds` | int | **no** | seconds earned on `earned_date` (counts against the daily cap) |
| `stars` | int | **no** | kept, unused by the UI |
| `quests_done` | int | **no** | passed sets, lifetime |
| `locked` | boolean | **no** (use `set_pause`) | |
| `locked_until` | timestamptz | **no** (use `set_pause`) | null with `locked = true` means "until I turn it back on" |
| `created_at` | timestamptz | no | new column; order children by it (oldest first) |
| `updated_at` | timestamptz | no | |

Insert and update are restricted by column grants to `id, owner_id, nickname, avatar, settings, schedule, word_list, videos` (insert) and `nickname, avatar, settings, schedule, word_list, videos` (update). Writing any other column fails with `42501`. A device can only `select` its own child row.

Side effects of direct updates (database triggers, no client action needed):
- Changing `settings` or `schedule` logs **one** `rules` activity event listing what changed (8.4). A save that changes nothing logs nothing.
- Changing `word_list` logs a `words` event with the new count.
- Changing only `nickname`, `avatar` or `videos` logs nothing.

### 3.3 `devices` (owner: select, delete; device: select own)

`user_id uuid`, `child_id uuid`, `label text (<= 40)`, `paired_at`, `last_seen`. Deleting a row (owner) unlinks the device and logs `device_unlinked`. Devices are created only by `pair_device`.

### 3.4 `quest_log` (owner: select)

`id bigint`, `child_id`, `lesson_id uuid|null`, `subject text`, `correct int`, `total int`, `seconds_awarded int`, `created_at`, `passed boolean|null`, `detail jsonb|null` (array of `{s, ok, q, a, c}`, 8.5). `passed` is null only on rows from before the migration that could not be classified (they are backfilled with `correct >= min(4, total)`). `detail` is cleared after 120 days; the row stays for totals. Prefer `activity_feed` and `weekly_summary` over reading this table.

### 3.5 `time_requests` (owner: select; device: select its child's)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `child_id` | uuid | |
| `minutes` | int | 5, 10 or 15 asked for |
| `reason` | text | `finish_video finish_game weekend with_friend something_else` |
| `status` | text | `pending approved denied expired cancelled` |
| `granted_minutes` | int|null | 1..60, set when approved |
| `created_at`, `expires_at` | timestamptz | `expires_at = created_at + 10 min` |
| `decided_at` | timestamptz|null | |
| `decided_by` | uuid|null | the deciding parent's profile id (parents only; devices cannot read it meaningfully) |

**Expiry is lazy.** Nothing flips `pending` to `expired` on a timer. Any of `request_time`, `decide_request`, `list_requests`, `kid_state`, `today_overview`, `activity_feed` does it first. A client reading the table (or holding a cached row) must treat `status = 'pending' and expires_at <= now` as expired (the kid app should use `server_now` from `kid_state` to avoid clock skew). Pending rows are unique per child.

### 3.6 `activity_events` (owner: select; devices get nothing)

Columns: `id bigint`, `child_id`, `at`, `ended_at|null` (play sessions only), `kind`, `actor` (`child parent system`), `actor_id uuid|null`, `data jsonb`. Normally read through `activity_feed`, which returns the same rows joined with the nickname and (for practice and request events) extra data. Subscribe to it for realtime (section 6). Retention: events older than 120 days are deleted a few at a time whenever that child finishes a set.

### 3.7 Existing tables (unchanged)

`devices`, `classes`, `class_members`, `lessons`, `assignments`, `materials`, `material_chunks`: see `docs/ARCHITECTURE.md`.

---

## 4. Kid-device RPCs

All require a paired device (`not_paired` otherwise).

### 4.1 `kid_state() -> json`

Call on app start, on focus, on every realtime change, and every 60 s. As a side effect it touches `devices.last_seen`, ends a pause that has run out (logging `pause_ended`) and expires stale requests.

**Rate limit (hardening 2):** at most 120 calls per device per minute (fixed window). The 121st raises `rate_limited` until the minute is up. The app's own pulls (focus, realtime signal, 60 s tick) stay far below this; treat `rate_limited` here like a transport failure (keep the cache, retry on the next tick), never as "not paired" and never as "offline for good".

```json
{
  "child": {
    "id": "b4b38ee4-8420-42f2-b4bf-fa03b83d1ccc", "nickname": "Maya", "avatar": "teal",
    "settings": {"minutesPerQuest": 10, "dailyMaxMinutes": 60, "questionsPerQuest": 5, "passMark": 4, "difficulty": 2},
    "videos": [{"id": "dQw4w9WgXcQ", "title": "Test video"}],
    "balance_seconds": 600, "earned_date": "2026-12-01", "earned_seconds": 600, "stars": 1, "quests_done": 1,
    "locked": false, "locked_until": null,
    "schedule": {"v": 1, "enabled": false, "schoolDays": [1,2,3,4,5],
                 "school": {"playFrom": "15:00", "playUntil": "19:30", "bedtime": "20:00"},
                 "free": {"playFrom": "08:00", "playUntil": "19:30", "bedtime": "20:30"}, "wake": "07:00"},
    "word_list": ["cat", "dog"]
  },
  "lessons": [{"id": "...", "title": "Frogs", "text": "...", "questions": [...], "teacher": "Mr. Okafor"}],
  "family": {"timezone": "America/Los_Angeles", "parent_name": "Alex"},
  "play_state": {"can_play": false, "can_practice": true, "block": "paused", "until": "2026-12-02T08:27:11.994Z"},
  "streak_days": 3,
  "earned_today_seconds": 600,
  "pending_request": null,
  "last_request": {"id": "...", "child_id": "...", "minutes": 10, "reason": "finish_video", "status": "approved",
                   "granted_minutes": 10, "created_at": "...", "expires_at": "...", "decided_at": "..."},
  "requests_today": 1,
  "server_now": "2026-12-02T07:27:10.432Z"
}
```

- `settings.subjects` appears only when the parent restricted subjects; absent means all four.
- `family.parent_name` is the owner's display name, or the literal `"your grown-up"` when it is empty.
- `earned_today_seconds` is `earned_seconds` when `earned_date` is the family-local today, else 0. `earned_date` itself is the family-local date (it is not UTC).
- `pending_request` is the one pending request or `null` (K8.4: the waiting screen survives restarts).
- `last_request` is **an addition to the spec**: the child's most recent request created in the last 24 hours, in any status, or `null`. Use it when the app missed the realtime event: if the id you were waiting on shows `approved` / `denied` / `expired` / `cancelled` here, show that outcome. Treat a stale `pending` as expired (3.5).
- `server_now` is for clock-skew correction (`serverOffsetMs = Date.parse(server_now) - Date.now()` at receipt).
- `streak_days` is the same number `award_quest` returns (7.4).

### 4.2 `start_quest(p_subject text, p_lesson uuid default null) -> json`

`p_subject`: `math spelling reading patterns lesson`. Returns `{"quest_id": "<uuid>", "total": 5}`. The token expires in 3 hours; at most 60 starts per hour.
Errors: `invalid_input` (unknown subject, lesson without a lesson id), `bedtime` (new), `subject_off` (new: the subject is switched off in `settings.subjects`; `lesson` is never governed by the switches), `not_assigned` (lesson not published or not assigned to this child or its classes), `rate_limited`.

Practice is allowed in every block except bedtime (before/after window, paused and empty jar all allow it).

### 4.3 `award_quest(p_quest uuid, p_correct int, p_detail jsonb default null) -> json`

```json
{"passed": true, "stars": 3, "seconds_awarded": 600, "capped": false, "balance_seconds": 600,
 "streak_days": 1, "earned_today_seconds": 600}
```

- Old calls with two arguments still work (`p_detail` null).
- `p_detail` (8.5) is the per-question list. When present it must have exactly `total` entries and exactly `p_correct` entries with `ok: true`, and text fields must not contain `<` or `>`; otherwise **`invalid_input`**. A refused call does not use up the token: retry **without** `p_detail` so the child still earns the minutes (and log locally that detail was dropped). Send `null` or omit the argument for "no detail".
- Replaying a token returns the stored result unchanged (including `streak_days` and `earned_today_seconds` as they were).
- The daily cap is computed on the **family-local day** (7.2). `seconds_awarded` is clamped to what is left of the cap; `capped` is true when a passing set was cut or fully blocked by the cap.
- Side effects: `quest_log` row (with `passed`, `detail`), one `practice` activity event, retention clean-up.
- `streak_days` includes this set when it passed.
- Errors: `invalid_quest` (not this device's token), `quest_expired`, `too_fast` (finished faster than 3 s per question), `invalid_input`, `rate_limited` (30 sets/hour).

### 4.4 `spend_time(p_seconds int, p_batch uuid, p_kind text default null, p_ref text default null, p_at timestamptz default null) -> int`  (`p_at`: see 14.3)

Returns the new balance in seconds. Send a batch about every 30 s while a video plays or a game is active, and on pause/exit. `p_batch` is a client-generated uuid; a repeated one is ignored (the current balance comes back). At most 120 seconds are taken per call; the jar floors at 0. `p_batch` null is `invalid_input`.

**Rate limit (hardening 2):** at most 120 calls per device per minute. Past that the call raises **`rate_limited` and records nothing**, so the batch must be kept and retried later with the same `p_batch` id (a normal replay of a long offline queue is far below the limit; send the queue oldest first, at most a few batches per second). `rate_limited` from `spend_time` is therefore a *retryable* error, unlike `rate_limited` from `start_quest` / `award_quest`.

- `p_kind`: `video` or `game` (or null). `p_ref`: for `video` an 11-character video id that is currently in the child's `videos`; for `game` `pairs` or `toggle`. Any other combination is ignored: the time is **still spent**, it just does not appear in the activity feed.
- Spending is never refused. Blocking play (bedtime, pause, window) is the device's job using `play_state`.
- Play sessions: if the latest `play` event for the same `ref` ended less than 120 s ago, it is extended (`ended_at = now`, `data.seconds += spent`); otherwise a new event starts at `now - spent`. `p_seconds <= 0` creates nothing.

### 4.5 `request_time(p_minutes int, p_reason text) -> json`

`p_minutes` 5, 10 or 15; `p_reason` one of `finish_video finish_game weekend with_friend something_else`. Returns the request:

```json
{"id": "f87a70c5-0a92-4ec8-ada6-28384ac72246", "child_id": "b4b38ee4-...", "minutes": 10, "reason": "finish_video",
 "status": "pending", "granted_minutes": null, "created_at": "2026-12-02T07:27:10.432Z",
 "expires_at": "2026-12-02T07:37:10.432Z", "decided_at": null}
```

Order of checks: bad arguments (`invalid_input`) -> expire old requests -> **if one is already pending, return it unchanged** (even if the arguments differ) -> play state must be `ok` or `empty` **and** the jar under 300 s (`not_now`) -> fewer than 5 requests created today in the family-local day, cancelled and expired ones included (`daily_limit`). Logs a `request` activity event.

### 4.6 `cancel_request(p_id uuid) -> void`

Cancels the device's own **pending** request. Anything else (other child's, already decided, unknown id) is `not_found`.

### 4.7 `pair_device`, `unpair_self` (unchanged)

`pair_device(p_code text, p_label text default 'Tablet') -> uuid | null`: the child id on success, **`null`** for a wrong or expired code (not an error), `rate_limited` after 10 failures an hour. A successful pairing logs `device_linked`. A child can hold at most **6 devices**: pairing a 7th raises **`too_many_devices`** (the code is not consumed). Pairing a device that is already linked to a *different* family removes it from the old one first, so the old family gets a `device_unlinked` event. `unpair_self() -> void` removes the device (logs `device_unlinked`).

---

## 5. Grown-up RPCs

All require a grown-up and ownership of every child id passed. A device or anonymous session gets `not_owner`; a signed-out caller gets `42501 permission denied`; a child that is not yours is `not_owner` (except `decide_request`, which answers `not_found` for requests of other families).

### 5.1 `today_overview() -> json`

One round trip for the Today screen. Side effects: expires stale requests for all own children and ends pauses that ran out (logging `pause_ended`). Returns an **array**, children ordered by `created_at` then id (oldest first); `[]` when there are no children.

```json
[{
  "child": {"id": "b4b38ee4-...", "nickname": "Maya", "avatar": "teal",
            "settings": {...}, "schedule": {...},
            "balance_seconds": 0, "locked": false, "locked_until": null},
  "earned_today_seconds": 600, "sets_today": 1, "passed_today": 1, "correct_today": 2, "total_today": 3,
  "played_today_seconds": 140, "bonus_today_seconds": 900,
  "status": "playing", "status_detail": {"title": "Pairs"}, "last_seen": "2026-12-02T07:27:10.426Z",
  "play_state": {"can_play": false, "can_practice": true, "block": "empty", "until": null},
  "pending_request": {"id": "...", "child_id": "...", "minutes": 10, "reason": "finish_video", "status": "pending",
                      "granted_minutes": null, "created_at": "...", "expires_at": "...", "decided_at": null},
  "streak_days": 1,
  "recent": [ { activity item, see 5.3 }, ... up to 3, newest first ]
}]
```

- "Today" is the **family-local** day (`profiles.timezone`). Counts come from `quest_log` and `activity_events` rows whose time falls in that day.
- `bonus_today_seconds` is all time a parent gave today: `add_bonus` minutes plus approved-request minutes (the name is kept from the spec; it is "given", not just bonuses).
- `played_today_seconds` sums play sessions that **started** today.
- `status` (first match wins): `playing` (a play event ended in the last 90 s; `status_detail.title`), `practising` (an unfinished quest token started in the last 15 min; `status_detail.subject` is `math|spelling|reading|patterns|lesson`), `online` (a device was seen in the last 10 min), `offline` (a device exists, last seen earlier; show `last_seen`), `no_device`. `status_detail` is `{}` otherwise.
- `recent` always holds the child's last three events of any day (not only today), each with the full activity item shape including `data.detail` for practice events.

### 5.2 `list_requests(p_days int default 30) -> setof json`

Rows (one JSON object each, newest first, at most 500, `p_days` clamped to 1..120) from the owner's children, with the nickname: same keys as 4.5 plus `"nickname"`. Expires stale requests first. In supabase-js `data` is an array of these objects.

### 5.3 `activity_feed(p_child uuid default null, p_day date default null) -> json`

Returns a JSON **array** of events for one child (or all own children when `p_child` is null) on one family-local calendar day (default today), newest first, at most 300. A day outside 2000-01-01..2100-01-01 (including `-infinity` / `infinity`) returns `[]` immediately (hardening 2). Expires stale requests first. Item shape:

```json
{"id": 545, "child_id": "b4b38ee4-...", "nickname": "Maya",
 "at": "2026-12-02T07:27:10.354Z", "ended_at": null,
 "kind": "practice", "actor": "child", "actor_id": null,
 "data": {"subject": "math", "correct": 2, "total": 3, "passed": true, "seconds_awarded": 600, "capped": false,
          "quest_log_id": 445,
          "detail": [{"s": "math.add10", "ok": true, "q": "What is 1 + 1?", "a": "2", "c": "2"}, ...]}}
```

- `practice` items always carry `data.detail` (an array, or `null` for sets without detail, including all sets older than 120 days).
- `request` items carry two extra keys, `data.status` and `data.granted_minutes`, with the request's **current** outcome (an addition to the spec so the log can say "asked, you said no").
- `play` items use `at` as the start and `ended_at` as the end; `data.seconds` is the active time.
- All other kinds carry exactly the stored data (8.4).
- `p_child` not owned: `not_owner`. A day with no events returns `[]`.

### 5.4 `weekly_summary(p_child uuid, p_week_start date) -> json`

`p_week_start` must be a Monday between 2000-01-03 and 2100-01-01 (`invalid_input` otherwise, also when null, `-infinity`, `infinity` or an absurd year; hardening 2: `-infinity` used to pin a database connection for the whole statement timeout). The top-3 videos break ties by video id in binary (`C` collation) order, which equals JavaScript's default string comparison for ids. Weeks run Monday 00:00 to Monday 00:00 in the family time zone.

```json
{
  "week_start": "2026-11-23", "has_prev_data": true,
  "totals": {"sets": 4, "passed": 3, "correct": 16, "total": 20, "earned_s": 1800, "played_s": 2400, "given_s": 900},
  "prev_totals": {"sets": 1, "passed": 0, "correct": 3, "total": 5, "earned_s": 0, "played_s": 0, "given_s": 0},
  "days": [{"date": "2026-11-23", "sets": 2, "passed": 2, "earned_s": 1200, "played_s": 500}, ... 7 entries Monday..Sunday],
  "subjects": [{"subject": "math", "sets": 2, "correct": 7, "total": 10}],
  "skills": [{"skill": "math.sub100r", "correct": 2, "total": 5}],
  "videos": [{"id": "vid00000001", "title": "Cells", "seconds": 900}],
  "requests": {"asked": 3, "approved": 1, "denied": 1},
  "streak_days": 1
}
```

- `has_prev_data` is true when the previous week has at least one set (P8.3: show "+3 sets vs last week" only then).
- `subjects` lists only subjects with sets that week (`math spelling reading patterns lesson`), alphabetical; `lesson` is a teacher lesson.
- `skills` has every skill with at least 4 answers that week, **weakest first** (lowest correct/total, then most answers). The client shows up to 3 and applies P8.4 when the list is empty. Skill ids are the catalogue ids in PRODUCT 14.2. Detail only exists for 120 days, so older weeks have no skills.
- `videos` is the top 3 videos by active seconds, sessions of the same video summed; games are excluded.
- `given_s` = parent-given seconds (bonus + approved requests). `requests.asked` counts requests created in the week.
- `streak_days` is the streak as of the last day of the week (or today for the current week).
- An empty week is all zeros with seven `days` rows.

### 5.5 `child_insights(p_child uuid) -> json`

```json
{"subjects": [{"subject": "math", "weeks": [
    {"week_start": "2026-11-09", "correct": 0, "total": 0}, {"week_start": "2026-11-16", "correct": 3, "total": 5},
    {"week_start": "2026-11-23", "correct": 0, "total": 0}, {"week_start": "2026-11-30", "correct": 2, "total": 3}]},
  {"subject": "spelling", "weeks": [...]}, {"subject": "reading", "weeks": [...]}, {"subject": "patterns", "weeks": [...]}],
 "skills": [{"skill": "math.sub100r", "correct": 7, "total": 10}]}
```

`subjects` always lists the four subjects in the order `math, spelling, reading, patterns`, each with exactly four weeks, **oldest first, current week last** (family-local Monday starts). `skills`: skills with at least 4 answers in the last 28 family-local days (today and the 27 days before), weakest first.

### 5.6 `decide_request(p_id uuid, p_approve boolean, p_minutes int default null, p_note text default null) -> json`  (`p_note`: see 14.5)

Returns `{"status": "approved", "granted_minutes": 10, "balance_seconds": 600}` or `{"status": "denied", "granted_minutes": null, "balance_seconds": 100}`.

- `p_minutes` defaults to the requested minutes; allowed 1..60 (`invalid_input`). Ignored when denying. The jar is capped at 24 h.
- `p_approve` null: `invalid_input`.
- Unknown id **or a request of another family**: `not_found` (the two are deliberately indistinguishable).
- A request that is no longer pending (decided, cancelled, expired, including expired a moment ago): **`not_pending` with `error.details` = the current status** (`approved denied expired cancelled`). The UI shows "This request expired" (or "already answered" for approved/denied) and refreshes. Nothing is granted.
- Logs a `decision` event. Approved minutes do not count against the daily earning cap. When the jar clamps at 24 h, the event's `minutes_granted` is the number of minutes that really went in (rounded), not the number approved; the return value and `time_requests.granted_minutes` still show the approved amount (hardening 2).

### 5.7 `set_pause(p_child uuid, p_mode text) -> json`

`p_mode`: `hour` (until now + 1 h), `tomorrow` (the next time the schedule's `wake` occurs in the family zone, `07:00` if the schedule has none; after `wake` today it means tomorrow's, before it today's), `indefinite` (`locked_until` null), `off`. Anything else is `invalid_input`. Returns the updated `children` row as JSON (all columns in 3.2, `snake_case`, including `locked` and `locked_until`). Logs `pause` (with `until` and `mode`) or `resume`. A pause that runs out by itself is cleaned up lazily (7.3) and logged as `pause_ended`.

### 5.8 `add_bonus(p_child uuid, p_minutes int) -> int`

Unchanged except that it now logs a `bonus` event (actor parent). 1..120 minutes (`invalid_input`), returns the new balance in seconds. Bonus minutes do not count against the earning cap. The `bonus` event's `minutes` is what actually fitted when the jar clamps at 24 h (hardening 2).

### 5.9 Existing RPCs (unchanged)

`create_pairing_code(p_child) -> {"code", "expires_at"}`, `join_class(p_code, p_child) -> {class_id, name} | null`, `class_roster(p_class)`, `consume_rate`, `consume_ai_call`, `replace_material_chunks`, `match_material_chunks`: see ARCHITECTURE.md.

---

## 6. Realtime

Realtime delivers Postgres changes subject to row-level security, so a parent only receives their own family's rows and a device only its own child's. Use `postgres_changes` with `schema: 'public'`.

| Subscriber | Table | Events | Use | Filter |
|---|---|---|---|---|
| Parent | `time_requests` | INSERT, UPDATE | new request card; another parent device answered; child cancelled | none needed (RLS) |
| Parent | `children` | UPDATE | jar and play-state changes (a kid earning or spending updates it every ~30 s while playing) | none needed |
| Parent | `activity_events` | INSERT | log and "recent" refresh | none needed |
| Parent | `devices` | INSERT, DELETE (**subscribe to these two only**) | onboarding "Linked" confirmation; unlink | none |
| Kid | `children` | UPDATE | balance (approved request), rules, schedule, pause | `id=eq.<childId>` |
| Kid | `time_requests` | INSERT, UPDATE | approved / denied outcome | `child_id=eq.<childId>` |

Notes:
- Do not subscribe to `devices` UPDATE: `last_seen` changes on every kid sync and would flood the parent.
- DELETE events carry only the primary key (the row is gone), never the other columns. Treat any DELETE as "refetch".
- Devices **do not** receive `activity_events` (RLS), which is intended.
- Payloads are raw table rows in PostgREST format (not the RPC JSON). Do not render from them; use them as a signal, then call `today_overview` / `list_requests` / `kid_state` (debounce to about 250 ms). A request status of `expired` is never pushed (expiry is lazy, 3.5): run a local timer on `expires_at`.
- Fall back to refetch on focus/visibility change and every 60 s (S1.2). A subscription failure must not block the UI.

---

## 7. Play state, days, streak (the rules the demo adapter and `src/logic/schedule.ts` must mirror)

### 7.1 `play_state`

Computed in the database at call time and returned inside `kid_state` and `today_overview`:
`{"can_play": bool, "can_practice": bool, "block": "ok|bedtime|paused|before_window|after_window|empty", "until": iso|null}`.

Evaluate in this order using the family time zone `tz` and the local date/time at the instant:
1. **bedtime**: schedule enabled and (`local time >= today's bedtime` or `local time < wake`). `can_practice = false`. `until` = the next `wake` instant (today's wake if `local time < wake`, else tomorrow's), as an absolute time.
2. **paused**: `locked` and (`locked_until` is null or `locked_until > now`). `until = locked_until` (null for an indefinite pause).
3. **before_window**: schedule enabled and `local time < today's playFrom`. `until` = today's `playFrom`.
4. **after_window**: schedule enabled and `local time >= today's playUntil` (and not yet bedtime). `until` = **tomorrow's** `playFrom` (tomorrow's own day type decides which window).
5. **empty**: `balance_seconds = 0`. `until = null`.
6. **ok**. `until = null`.

`can_play` is true only for `ok`. `can_practice` is false only for `bedtime`. Day type: ISO weekday (Mon = 1 .. Sun = 7) is in `schoolDays` -> the `school` window, otherwise `free` (an empty `schoolDays` means every day is `free`). The wake time is shared by both. Times compare as `HH:MM` in the family zone; absolute instants are computed with that zone's own offset on that date (DST-correct).

Fixtures (pgTAP `07_family.sql`, schedule enabled, default windows, family `America/Los_Angeles`, jar 600 s, not paused unless noted). The TypeScript fixture file should contain at least these:

| Instant (UTC) | Local | `block` | `until` (UTC) |
|---|---|---|---|
| 2026-12-02T22:00Z | Wed 14:00 | before_window | 2026-12-02T23:00Z |
| 2026-12-03T00:00Z | Wed 16:00 | ok | null |
| 2026-12-03T03:45Z | Wed 19:45 | after_window | 2026-12-03T23:00Z |
| 2026-12-03T04:00Z | Wed 20:00 | bedtime | 2026-12-03T15:00Z |
| 2026-12-03T14:00Z | Thu 06:00 | bedtime | 2026-12-03T15:00Z |
| 2026-12-05T17:00Z | Sat 09:00 | ok | null |
| 2026-12-05T15:30Z | Sat 07:30 | before_window | 2026-12-05T16:00Z |
| 2026-12-05T03:45Z | Fri 19:45 | after_window | 2026-12-05T16:00Z |
| 2026-12-06T04:15Z | Sat 20:15 | after_window | 2026-12-06T16:00Z |
| 2026-12-06T04:30Z | Sat 20:30 | bedtime | 2026-12-06T15:00Z |
| 2026-12-03T00:00Z, `locked_until` 02:00Z | Wed 16:00 | paused | 2026-12-03T02:00Z |
| 2026-12-03T02:30Z, same pause | Wed 18:30 | ok (pause over) | null |
| 2026-12-03T04:30Z, same pause | Wed 20:30 | bedtime (wins over pause) | 2026-12-03T15:00Z |
| 2026-12-03T00:00Z, `locked` indefinite | Wed 16:00 | paused | null |
| 2026-12-03T00:00Z, jar 0 | Wed 16:00 | empty | null |
| `America/New_York` 2026-03-08T02:00Z | Sat 21:00 EST | bedtime | 2026-03-08T11:00Z (07:00 EDT) |
| `America/New_York` 2026-11-01T01:00Z | Sat 21:00 EDT | bedtime | 2026-11-01T12:00Z (07:00 EST) |

`can_practice` is true in every row except the `bedtime` rows; `can_play` is true only in the `ok` rows.

### 7.2 The family-local day

`profiles.timezone` of the child's owner defines the day for: the daily earning cap (`children.earned_date` / `earned_seconds`), "today" in `today_overview`, activity days in `activity_feed`, the 5-requests-per-day limit, weeks in `weekly_summary` / `child_insights`, and streaks. The cap resets at **local** midnight; leftover minutes carry over. This fixes the old UTC-midnight bug (pgTAP proves a family in `America/Los_Angeles` gets 23:30 and 00:30 as two different days, and that moving a family across a day boundary resets the cap). Changing the time zone mid-day can shift the current day (the cap can reset or not, depending on the direction); that is acceptable.

### 7.3 Pause lifecycle

`set_pause` writes `locked` / `locked_until`. When `locked_until` passes, `play_state` already stops reporting `paused` (it compares to now). The row itself is cleaned (`locked = false`, `locked_until = null`) and a `pause_ended` event (actor `system`) is written the next time `kid_state` or `today_overview` runs. Clients must not rely on `locked = true` alone; use `play_state.block`.

### 7.4 Streak

Consecutive **school days** with at least one passed set, ending today or yesterday. Day type from `schedule.schoolDays` (default Mon-Fri, **an empty set means every day counts as a school day**, regardless of `schedule.enabled`). Walk back from today: a day with a pass adds 1; a school day without a pass **ends** the walk, except that today without a pass yet is skipped; a non-school day without a pass is skipped. Day boundaries are family-local. A pass at 23:30 local counts for that local day. At most 400 days are examined. pgTAP covers weekends, a missed day, a failed set, the empty-school-days case and the tz bucketing.

---

## 8. Data shapes

### 8.1 `children.settings` (`Rules`)

`{"minutesPerQuest": 1..60, "dailyMaxMinutes": 5..300, "questionsPerQuest": 3..10, "passMark": 1..10, "difficulty": 1..3, "subjects"?: ["math","spelling","reading","patterns"] (1..4 distinct)}`, total under 2000 bytes. The database does **not** enforce `passMark <= questionsPerQuest` (award uses `min(passMark, total)`), so the parent UI must (P5.2). Unknown keys are allowed by the database but are not part of the contract.

### 8.2 `children.schedule` (`Schedule`)

```json
{"v": 1, "enabled": true, "schoolDays": [1,2,3,4,5],
 "school": {"playFrom": "15:00", "playUntil": "19:30", "bedtime": "20:00"},
 "free":   {"playFrom": "08:00", "playUntil": "19:30", "bedtime": "20:30"},
 "wake": "07:00"}
```

Strict: no other keys anywhere, under 600 bytes. All times match `HH:MM` in **5-minute steps** (`00 05 ... 55`). `playFrom < playUntil <= bedtime`; `bedtime` 18:00..23:30; `wake` 05:00..09:30. `schoolDays` is up to 7 distinct integers 1..7 (ISO, Mon = 1); `[]` is allowed. A violation is a `23514` check error on the update. The default schedule on new children has `enabled: false`; onboarding step 2 writes the chosen windows with `enabled: true`.

### 8.3 `children.word_list`

An array of up to 30 distinct strings matching `^[a-z][a-z'-]{1,19}$` (lowercase, 2..20 characters, letters, apostrophe, hyphen). The client lowercases, trims and de-duplicates before saving and lists the invalid ones (P10.1); the database rejects the whole update with `23514` if any word is invalid.

### 8.4 Activity event `data` (stored shapes, `snake_case`)

| `kind` | `actor` | `data` (stored) | Extra in feed/overview | Contract mapping (camelCase) |
|---|---|---|---|---|
| `practice` | child | `{subject, lesson_id?, lesson_title?, correct, total, passed, seconds_awarded, capped, quest_log_id}` (`subject` is `math spelling reading patterns lesson`; the two lesson keys exist only for lesson sets) | `detail` (array or null) | `lessonTitle`, `secondsAwarded`, `detail` |
| `play` | child | `{type: 'video'\|'game', ref, title, seconds}`; `at` start, `ended_at` end | | |
| `bonus` | parent | `{minutes}` | | |
| `request` | child | `{request_id, minutes, reason}` | `status`, `granted_minutes` | `requestId` |
| `decision` | parent | `{request_id, approved, minutes_requested, minutes_granted}` (0 granted when denied) | | `minutesRequested`, `minutesGranted` |
| `pause` | parent | `{until: iso\|null, mode: 'hour'\|'tomorrow'\|'indefinite'}` | | |
| `resume` | parent | `{}` | | |
| `pause_ended` | system | `{}` | | |
| `rules` | parent (system if made outside a user session) | `{changes: [{key, from, to}], truncated?: true}` | | |
| `words` | parent | `{count}` | | |
| `device_linked` / `device_unlinked` | system | `{label}` | | |

`rules.changes[].key` is a flattened path: settings keys as written (`minutesPerQuest`, `dailyMaxMinutes`, `questionsPerQuest`, `passMark`, `difficulty`, `subjects`) and schedule keys with a `schedule.` prefix (`schedule.enabled`, `schedule.schoolDays`, `schedule.school.playFrom`, `schedule.school.playUntil`, `schedule.school.bedtime`, `schedule.free.*`, `schedule.wake`). `from`/`to` are the JSON values (arrays stay arrays); an unset `subjects` is reported as the full four-subject array, so "Subjects: all four -> math" reads correctly. Changes are sorted by key. If a single save changed so much that the payload would exceed the size limit, only the first changes are kept and `truncated: true` is added (rare; the UI can say "and more").

`actor_id` is the grown-up's profile id for parent actions and `null` for child and system events.

### 8.5 Quest detail (`award_quest.p_detail`, `quest_log.detail`)

`[{"s": "math.sub100r", "ok": false, "q": "52 - 17 = ?", "a": "45", "c": "35"}, ...]`
`s` skill id (`^[a-z0-9_.]{1,40}$`, e.g. `math.add10`, `lesson`), `ok` boolean, `q` prompt text up to 140 characters, `a` the child's answer up to 80, `c` the correct answer up to 80. Exactly these five keys per entry, at most 20 entries, at most 8 KB. **No `<` or `>` anywhere** in `q`, `a`, `c` (replace comparison signs by words, "is less than"; truncate with an ellipsis rather than exceeding the limits). Visual-only prompts need a text stand-in for `q`.

### 8.6 Contract type mapping notes

- `ChildToday.rules` = `child.settings`; `ChildToday.schedule` = `child.schedule`; `playState.canPlay/canPractice/block/until` from `play_state`.
- `TimeRequest` = the request JSON in 4.5 (camelCase: `childId`, `grantedMinutes`, `createdAt`, `expiresAt`, `decidedAt`). `decidedBy` is not exposed.
- `ActivityItem.id` = `String(id)`; `endedAt` = `ended_at`.
- `Result<T>` failure: `error` = friendly sentence, `code` = the P0001 message or `null`.

---

## 9. Error codes

All are raised as `P0001` with `message = code` unless noted.

| Code | Raised by | Meaning / what to show |
|---|---|---|
| `not_owner` | every grown-up RPC (`set_pause`, `add_bonus`, `activity_feed`, `weekly_summary`, `child_insights`, `list_requests`, `today_overview`, `decide_request`) when the caller is a device or anonymous session, or the child is not yours | "You don't have access to that." (`decide_request` on someone else's request is `not_found` instead.) |
| `not_paired` | every device RPC | This device isn't linked: a signed-in user with **no `devices` row** (unlink handling: show the link screen). Also what a grown-up gets from a device RPC. A request with **no signed-in user at all** is now `auth` (below), so a lost session can never be mistaken for an unlinked device. |
| `auth` | `device_child()`, so `kid_state`, `start_quest`, `award_quest`, `spend_time`, `request_time`, `cancel_request`, `unpair_self` | The request reached the database with no user (`auth.uid()` is null). Refresh the session; relink only if the refresh is definitely rejected. (A request carrying only the anon key never gets this far: the `anon` role cannot execute these functions and PostgREST answers `42501`.) Grown-up RPCs keep `not_owner` for the same case. `backend.ts` maps the exact message `auth` to `code: 'auth'`. |
| `invalid_input` | most RPCs | Bad argument (minutes/reason not in the allowed set, week start not a Monday, bonus out of range, bad pause mode, award detail mismatch, ...) |
| `bedtime` | `start_quest` | The schedule says it is bedtime. Show the bedtime screen. |
| `subject_off` | `start_quest` | That subject is switched off by the parent. Refresh rules. |
| `not_now` | `request_time` | Not allowed right now: bedtime / paused / outside play hours, or the jar already holds 5 minutes or more. |
| `daily_limit` | `request_time` | Already asked 5 times today (K8.3 limit copy). |
| `not_found` | `decide_request`, `cancel_request` | No such request (or not yours / not pending for `cancel_request`). |
| `not_pending` | `decide_request` | The request was already answered, cancelled or expired. `error.details` = current status. |
| `invalid_timezone` | profile insert/update | Not an IANA zone Postgres knows. Since hardening 2 also the `posix/...` and `right/...` aliases and `Factory`, which Postgres accepts but `Intl.DateTimeFormat` rejects. |
| `invalid_quest`, `quest_expired`, `too_fast`, `not_assigned` | `award_quest`, `start_quest` | Unchanged. |
| `rate_limited` | `start_quest`, `award_quest`, `pair_device`, `join_class` | Unchanged. **New (hardening 2):** also `kid_state` and `spend_time` (120 calls per device per minute). From `spend_time` it means "nothing recorded, retry the same batch later". |
| `too_many_children` | insert into `children` | An owner may have 12 children. "You've reached the limit of 12 children." |
| `too_many_classes` | insert into `classes` | A teacher may have 20 classes. |
| `too_many_devices` | `pair_device`, device (re)assignment | A child may have 6 linked devices. "Unlink a device first." |
| `try_again` | `create_pairing_code`, `create_invite` | Unchanged. |
| `too_many_invites` | `create_invite` | An owner may have 5 live invite codes. |
| `too_many_members` | `accept_invite` | A family may have 5 invited grown-ups. |
| `too_many_families` | `accept_invite` | A grown-up may belong to 3 other families. |
| `device_accounts_cannot_upgrade` | auth sign-up on a device session | Unchanged. |

Non-`P0001` database errors you can meet: `42501` permission denied (a forbidden column write or a function a role may not call), `23514` check violation (invalid `schedule`, `word_list`, `settings`, `videos`), `23505` unique violation.

Edge function `delete-account` returns JSON `{error: code}`: `401 unauthorized`, `403 not_owner`, `405 method_not_allowed`, `429 rate_limited`, `500 server_misconfigured | lookup_failed | rate_check_failed | delete_failed`.

---

## 10. Edge function `delete-account`

`POST /functions/v1/delete-account` with the caller's JWT (`supabase.functions.invoke('delete-account')`). Body ignored. Deletes the caller's auth user; everything they own cascades (profile, children and their devices, activity, requests, quest log, classes, lessons, materials). Refuses anonymous and device sessions with `403 not_owner`; 3 calls per hour per user (`429 rate_limited`). Success: `200 {"ok": true}`; the client signs out and clears its storage. CORS follows `ALLOWED_ORIGINS` (must include the GitHub Pages origin in production, e.g. `https://reyaan123.github.io`).

---

## 11. Deviations from PRODUCT.md and client duties

Security and correctness decisions made while implementing the spec:

1. **Direct writes on `children` and `profiles` are restricted by column grants** (3.1, 3.2). PRODUCT.md only restricted `profiles`; a grown-up could previously write `balance_seconds`, `stars`, `locked` and the ledger straight through the REST API, which broke "quest tokens + spend batches + RPCs are the only way time changes". Now the parent app must use `set_pause` instead of `update locked`, and `add_bonus` / `decide_request` for time. `children.videos` default is now `[]`.
2. **`valid_schedule` is strict about keys** (no extra keys) and rejects bedtimes outside 18:00..23:30 and wake outside 05:00..09:30, exactly as specified; unknown keys are an addition.
3. **`passMark <= questionsPerQuest` is not a database rule** (an existing test and the existing `award_quest` rely on `min(passMark, total)`); the UI validates it.
4. **`kid_state.last_request`** and **`request` events carrying the outcome in the feed** are additions (needed so a kid that missed a realtime message, and the parent log, can show denied vs expired vs approved).
5. **Timestamps in RPC JSON are normalised** to `...Z` strings (3 above).
6. **`today_overview.recent` holds the last 3 events overall**, not only today's (the spec text is "last 3 activity events").
7. **`activity_feed` returns an array** (not `{events: [...]}`); it has no truncation flag (300 events is above anything a day produces).
8. **Lazy expiry** means `decide_request` on an expired request raises `not_pending` (detail `expired`) rather than returning a status; the database change that marks it expired is part of the failed statement and is rolled back, the next read (any RPC listed in 3.5) writes it.
9. **`sanitizeSettings` / `valid_settings`**: `settings.subjects` is optional, 1..4 distinct values from `math spelling reading patterns`, missing = all four. `src/logic/store.ts` `sanitizeSettings` must keep unknown/absent `subjects` as "all four" and drop invalid values. (Not edited by the backend track.)

10. **Hardening round 2** (`supabase/migrations/20261204000000_hardening2.sql`, tests `08_hardening2.sql`): date inputs of `weekly_summary`, `activity_feed` and `streak_days_at` are bounded; caps of 12 children per owner, 20 classes per teacher, 6 devices per child; `consume_rate` only accepts the buckets `delete-account`, `ingest-material`, `search-materials`, `generate-lesson` (anything else is `invalid_input`); per-device rate limit on `kid_state` and `spend_time` (120 per minute); event ledger records the minutes that actually fitted at the 24 h clamp; re-pairing to another family logs `device_unlinked` for the old one; `purge_expired()` (hourly via pg_cron when the extension exists) does the retention sweeps that used to run inside hot RPCs. Internals: `kid_state` and `spend_time` now delegate to `kid_state_core` / `spend_time_core` (not callable by clients; same signatures and results as before).

What the clients must do:

- **Parent app**: on sign-up, immediately `update profiles set timezone = <Intl zone>` (and again in onboarding step 2). Create a child with `videos` = 8 library videos for the band. Save rules + schedule + word list with plain `update children`. Use `set_pause`, `decide_request`, `add_bonus`; never try to write the jar.
- **Kid app**: send `p_detail` with every `award_quest` (strip `<` `>`; on `invalid_input` retry once without detail). Send `p_kind`/`p_ref` with every `spend_time` batch. Enforce `play_state` locally (the server never blocks spending). Enforce the schedule offline from the cached `schedule` + `family.timezone`. Treat `pending_request` / `last_request` with `expires_at <= server time` as expired.
- Both: refetch on realtime signals, focus, and every 60 s.
- **Kid app (hardening 2)**: treat `rate_limited` from `spend_time` as retryable (keep the batch, same id, retry later); treat it from `kid_state` as a transport failure. Today `PERMANENT_CODES` in `src/shared/backend.ts` lists `rate_limited` as permanent for every call, so a throttled `spend_time` would be dropped.
- **Parent app (hardening 2)**: friendly copy for `too_many_children`, `too_many_classes`, `too_many_devices` (add them to `PERMANENT_CODES` / `FRIENDLY`). `consume_rate` callers must use one of the four bucket names.
- **Demo adapter (hardening 2), to keep parity**: the same bounds (`weekly_summary` week range, `activity_feed` day range), the 12 / 20 / 6 caps, the `consume_rate` bucket allow-list, the `valid timezone` rejection of `posix/` / `right/` / `Factory`, ledger `minutes` / `minutes_granted` = what fitted, and the 120 per minute limit on `kid_state` / `spend_time` (optional in the demo).

---

## 12. Demo adapter checklist (`demoParentApi` / `demoKidApi`)

The demo must behave exactly like the database. Implement with `src/logic/**` pure functions, tested against the same fixtures as 7.1:

- `playState(input)` per 7.1 (including `until`), `streakDays`, `familyDay(now, tz)`.
- `award`: token from `start` (reject `too_fast` below 3 s per question; `invalid_quest` unknown token; replay returns the stored result), pass mark `min(passMark, total)`, award = `min(minutes*60, cap_remaining)` where the cap resets on the family-local day, jar max 86400, `capped = passed && award < full`, returns the seven keys of 4.3, logs a `practice` event with detail validated as in 8.5 (length = total, ok-count = correct).
- `startQuest`: `bedtime` and `subject_off` checks.
- `spend(seconds, batch, kind, ref)`: ignore repeated batch ids; 120 s per call; floor at 0; play-session merge with a 120 s gap rule; never blocks.
- `requestTime`: validation, one pending (return unchanged), `not_now` (block not `ok`/`empty`, or jar >= 300 s), `daily_limit` (5 per family-local day including cancelled/expired), 10 min expiry (lazy or timer, but a stale pending must never be decidable), `request` event. `cancelRequest`: only own pending, else `not_found`.
- `decide`: `not_found`, `not_pending` (+ current status), minutes 1..60 default requested, jar cap, `decision` event, no effect on the cap.
- `setPause(mode)`: `hour`, `tomorrow` (next wake in the family zone), `indefinite`, `off`; log `pause`/`resume`; auto-end with a `pause_ended` event (system) when `lockedUntil` passes.
- `saveRules`: diff old/new rules+schedule into `rules` change keys exactly as 8.4 (subjects normalised to the full array when unset; sorted by key); `saveWords`: `words` event with the count.
- Read models with the same arithmetic as 5.1-5.5 (family-local day, Monday weeks, skills >= 4 answers weakest first, top-3 videos, `given` = bonus + approved).
- Pairing: `device_linked` / `device_unlinked` events with the device label.

---

## 13. Local development and testing

- `npx supabase start` (Docker), `npx supabase db reset` (applies every migration), `npx supabase test db` (all pgTAP files; `07_family.sql` is this contract's test, 336 assertions; `08_hardening2.sql` covers the round-2 hardening, 67 assertions; `09_family2.sql` covers section 14, 266 assertions; 895 across all files). The local auth rate limits for anonymous sign-ins and sign-ups are raised in `supabase/config.jsonc` (anonymous sign-ins to 1000 per hour, sign-ups to 100 per 5 minutes; local only, applied on `supabase stop` / `start`; never `supabase config push` that file to the hosted project), so end-to-end runs that create one anonymous device per run do not hit the limit.
- Edge functions are served by the local stack at `http://127.0.0.1:54321/functions/v1/<name>`; a **new** function directory needs `supabase stop` then `start` before it is served.
- Manual poking: sign up a throwaway parent with `supabase.auth.signUp`, insert a child, call `create_pairing_code`, then sign a second client in with `signInAnonymously()` and `pair_device`. The same flow, as a script, is what the backend track used for the smoke test (parent + device + both realtime channels).
- Tests can steer local time without a fake clock: the schedule logic reads the family time zone, so a test sets `profiles.timezone` to a whole-hour `Etc/GMT±n` zone in which "now" is the wanted local hour, and `play_state_at(child, instant)` (an internal function for tests and tools, not callable by clients) evaluates fixed instants.

---

## 14. Family layer 2

Everything here is in `20261205000000_family2.sql` and `supabase/tests/09_family2.sql`; the demo adapter mirrors it (`src/shared/demo/lifecycle.ts`, `rpcFamily.ts`, ..., tests in `family2.test.ts`).

### 14.1 Feature detection

- `server_features() -> json` (any signed-in session, grown-up or device; the signed-out role is refused): `["auto_answer","jar_adjust","late_play","word_case","word_multiword","request_note","family_members","rename_device","practice_duration","play_cap","carry_over","holidays","export_family","setup_event"]`.
- The same array is `features` on **every `today_overview()` row** and on `kid_state()` (top level). A client checks `features.includes('jar_adjust')` etc.; an old server simply lacks the key.
- Every `today_overview()` row also has `role`: `owner | full | requests` (the caller's role for that child; see 14.7).

### 14.2 "If I don't answer" (`auto_answer`)

`children.settings.autoAnswer = {"mode": "deny"|"give", "upTo": 5|10|15, "ifPassedToday": boolean}` (all three keys, nothing else; `valid_settings` rejects anything else with `23514`). Off = the key is absent.

Lazy, at the moment any RPC touches the child (`kid_state`, `request_time`, `decide_request`, `list_requests`, `today_overview`, `activity_feed`), each pending request whose `expires_at` has passed is settled **as of `expires_at`**:

- no rule: `expired`, as before;
- `give` and (`ifPassedToday` is false, or a set was passed on the family-local day of `expires_at`, at or before `expires_at`): `approved`, `granted_minutes = least(asked, upTo)`, jar `+= that` (24 h cap; the event records the minutes that really fit), `decided_at = expires_at`, `decided_by = null`;
- otherwise (`deny`, or `give` without a pass): `denied`, `decided_at = expires_at`, `decided_by = null`.

A `decision` event is logged with `actor = 'system'`, `actor_id = null`, `at = expires_at` and `data = {request_id, approved, minutes_requested, minutes_granted, auto: true}`. Cancelled and unexpired requests are never touched. `decide_request` on a request that auto-answered is `not_pending` with `details` = `approved` or `denied`. The kid app's 60 s `kid_state` poll means the rule fires at most a minute late. Activity copy for the parent app: "Answered for you: gave 10 minutes" when `data.auto` is true.

### 14.3 Take minutes back, late play

`adjust_jar(p_child uuid, p_minutes int, p_reason text default null) -> int` (owner or full member; `not_owner` otherwise, including requests-only members and devices). `p_minutes` -120..-1 (`invalid_input`), `p_reason` in `null | 'undo' | 'consequence' | 'mistake'`. Floors the jar at 0, returns the new balance (seconds), logs an `adjust` event (`actor parent`, `data {minutes: -10, reason}`; `minutes` is what was really taken, `reason` omitted when null; nothing is logged when nothing was taken). `earned_seconds` is untouched, so the daily earning cap is unaffected. The "given today" totals are not reduced by a take-back.

`spend_time(..., p_at timestamptz default null)`: `p_at` is the real end of the batch, clamped to `now() - 10 min .. now()` (null = now). The time is **always** taken from the jar. When the play state at that moment (before this batch is counted) is not `ok`/`empty`, the play event is created with `data.late = true`: late batches merge only with other late batches, never extend an ordinary session, and never make Today say "playing". They still count in `played_today_seconds`. A pause is judged as it stands now (the database does not keep when it began). `today_overview().status` is `playing` only when `play_state.block = 'ok'` and a non-late play event ended within 90 s. Kid-side duty: see BACKEND-TODO item 3.

### 14.4 Word lists

`children.word_list`: up to 30 entries, each one or two words (one space at most) of letters with `'` and `-` inside, 2..30 characters, starting and ending with a letter, capitals kept, distinct ignoring case. Every list the old rule accepted is still valid.

### 14.5 Answering with intent

`decide_request(..., p_note text default null)`: `p_note` in `null | 'do_a_set' | 'dinner' | 'homework' | 'bedtime_soon'` (`invalid_input` otherwise), for approvals and denials. Stored on `time_requests.note`; `request_json` (so `kid_state.pending_request` / `last_request`, `today_overview.pending_request`, `list_requests`) has `note` (null until answered); the `decision` event has `data.note` when set. Owner and members of either role may answer.

### 14.6 Smaller items

- **Setup**: the first `rules` event of a child under one hour old has `data.setup = true`.
- **Device names**: `rename_device(p_user uuid, p_label text) -> void` (owner or full member; label trimmed to 40, empty is `invalid_input`; unknown device or not yours is `not_owner`).
- **Practice duration**: `quest_log.duration_s` and `data.duration_s` on the `practice` event: seconds from `start_quest` to `award_quest` (0..86400).
- **Daily play cap**: `settings.dailyPlayMaxMinutes` (15..300). Every `spend_time` second counts (`children.played_seconds` for `played_date`, family-local). At the cap `play_state.block = 'play_cap'` (`can_play false`, `can_practice true`, `until` = next family-local midnight); it ranks after the windows and before `empty`, and `request_time` answers `not_now`. Bonuses and grants do not lift it; the parent raises the cap.
- **Carry-over**: `settings.carryOverMaxMinutes` (0..120). On the first RPC of a new family-local day (`kid_state`, `spend_time`, `award_quest`, any grown-up jar change, `today_overview`) the jar is trimmed to it and an `adjust` event (`actor system`, `data {minutes: -40, reason: 'carry_over'}`) logs what fell away. A request that lapsed yesterday and is settled today is trimmed with the day change.
- **Holidays**: `schedule.overrides = [{from, to, type: 'free'}]` (up to 10, `YYYY-MM-DD`, `from <= to`, at most 121 days, 2020..2100). Those days use the `free` window and count as non-school days for `play_state` and for the streak. The schedule size cap is now 1200 bytes.
- **Export**: `export_family() -> json` (grown-up; the document covers the caller's own children only; a member gets an empty one). `{format: 'minute-jar-export', version: 1, exported_at, truncated: {quest_log, activity, requests}, profile, children, devices, quest_log (newest 5000, with detail), requests (2000), activity (10000), members}`. Three calls a minute (`rate_limited`). No invite codes, no pairing codes, no device user ids.

### 14.7 A second grown-up

Tables `family_members(owner_id, member_id, role, created_at)` and `invite_codes(code, owner_id, role, created_at, expires_at)` are RPC-only (no client privileges). Roles: **`full`** and **`requests`**.

| Capability | Owner | `full` member | `requests` member |
|---|---|---|---|
| Read children rows, Today, Activity, requests, devices | yes | yes | yes |
| Read `quest_log` rows, `weekly_summary`, `child_insights` | yes | yes | no (`not_owner`, 0 rows) |
| `decide_request`, `set_pause`, `add_bonus` | yes | yes | yes |
| `adjust_jar`, `create_pairing_code`, `rename_device`, edit rules / schedule / words / videos, unlink a device | yes | yes | no |
| Add or delete a child, `create_invite`, `remove_member`, `export_family` of the family, `join_class` | yes | no | no |

Notes: a requests-only member can add up to 120 minutes per `add_bonus` call and lift a pause; that is the stated design. Children created by a member are not possible (insert is owner-only), and `owner_id` cannot change. A grown-up who also owns children sees both sets in `today_overview` (each row says its `role`).

- `create_invite(p_role text default 'full') -> {code, role, expires_at}`: owners only; 8 characters, 24 hours, single use; at most 5 live codes (`too_many_invites`). `p_role` not `full`/`requests`: `invalid_input`.
- `accept_invite(p_code text) -> {owner_id, owner_name, role} | null`: any grown-up. Bad, expired or used code returns **null** and counts toward the 10-failures-an-hour limit shared with pairing codes (`rate_limited`). Your own code is `invalid_input`; devices and anonymous users get `not_owner`. At most 5 members per family (`too_many_members`) and 3 memberships per grown-up (`too_many_families`). Accepting again changes the role.
- `list_family() -> {members: [{member_id, display_name, role, created_at}], invites: [{code, role, expires_at}], member_of: [{owner_id, owner_name, role, created_at}]}`: `members` and `invites` are the caller's own family; `member_of` the families they belong to.
- `remove_member(p_member uuid)`: the owner removes a member. `leave_family(p_owner uuid)`: a member leaves. `revoke_invite(p_code text)`. All three: `not_found` when there is nothing to remove.
- **Activity names**: every activity item has `actor_name` (the grown-up's display name for parent events, else null) next to `actor_id`; Today's `recent` items too. Show "Grandma gave 10 minutes". A removed account's name is null ("Another grown-up").
- Time zone: with a child, `activity_feed` uses that child's family's zone (the owner's `profiles.timezone`), so every member sees the same day; across all children it uses the caller's own zone.
- Realtime: the four realtime tables are now readable by members through the same policies, so a member's app receives the same change signals.

### 14.8 Other behaviour notes

- `set_pause` returns the child row, which now also has `played_date`, `played_seconds`, `rolled_date` (internal counters; ignore them).
- `activity_feed` returns `[]` for a day outside 2000-01-01..2100-12-31.
- The `kind` list of activity events gained `adjust`.

---

## 15. Round 2: roles that hold, one open set, late play, jar events, push

Everything here is in `supabase/migrations/20261206000000_round2.sql` and `supabase/tests/10_round2.sql`; the demo adapter
mirrors 15.1-15.8 (`src/shared/demo/round2.ts` and the files it touches, tests in `src/shared/demo/round2.test.ts`).
Section 15 supersedes older sections where they differ.

### 15.1 Feature detection

- `server_features() -> json` now returns an **object**: `{"features": [...], "vapid_public_key": "<base64url>" | null}`.
  Nothing in the apps called it before; the `features` **array** on every `today_overview()` row and on `kid_state()` is
  unchanged and is still the way to test a flag.
- New flags: `detail_by_role`, `requests_limits`, `member_roles`, `one_open_quest`, `late_play_v2`, `jar_events`, `push`.
- `vapid_public_key` is the Web Push application server key (uncompressed P-256 point, base64url, 87 characters). It is
  public; the same value is the GitHub repo variable `VITE_VAPID_PUBLIC_KEY`. It is `null` when push is not set up.
  The demo always returns `null` and leaves `push` out of `features`.

### 15.2 `detail_by_role`: practice details stay with full access

`activity_feed` (with or without a child) and `today_overview().recent` leave the `detail` key **out** of a `practice`
item's `data` when the caller's role for that child is `requests`. Owner and `full` members get it as before. The other
keys (`correct`, `total`, `passed`, `seconds_awarded`, `quest_log_id`, ...) stay. `weekly_summary`, `child_insights` and
`quest_log` were already closed to `requests`.

### 15.3 `requests_limits`: what a "Requests only" grown-up may do

- **Gift cap**: a `requests` member's `add_bonus` calls for one child may add at most **30 minutes per family-local day**
  in total (counted from their own `bonus` events of that day, i.e. the minutes that really fitted). A call that would go
  over raises **`bonus_limit`** and adds nothing. Owner and `full` members are unchanged (1..120 per call, no daily cap).
  Approving a request does not count toward the cap, but a `requests` member may grant **at most the minutes the child
  asked for** (`decide_request` with a larger `p_minutes` raises **`bonus_limit`**; fewer is fine).
- **Pauses have an owner**: `set_pause` records who set the pause (`children.locked_by`, internal) and when
  (`children.locked_at`). A `requests` member:
  - may not lift (`'off'`) a pause that is in force and was set by someone else: **`not_allowed`**;
  - may not replace a pause that is in force and was set by someone else with one that ends earlier (`indefinite` counts
    as never ending): **`not_allowed`**. Replacing it with one that ends at the same time or later is allowed, and the
    pause keeps its original setter (so the member still cannot lift it afterwards);
  - may set, change and lift their own pauses, and may pause when nothing is in force.

  Owner and `full` members may do anything, as before. `locked_by` / `locked_at` are cleared when the pause ends.
- **Rate limit on grown-up writes**: `add_bonus`, `decide_request`, `adjust_jar` and `set_pause` together allow 60 calls
  per grown-up per minute; the 61st raises `rate_limited` (nothing changes; retry later).

### 15.4 `member_roles`

- `create_invite(p_role text) -> {code, role, expires_at}`: **`p_role` is required** (no default). Old calls without it
  get PostgREST `PGRST202`. `p_role` not `full`/`requests`: `invalid_input`.
- `accept_invite(p_code)`: when the caller is **already a member** of that family it raises **`already_member`**, never
  changes the role, and does **not** use up the code (it is not counted as a failure for the rate limit either). A new
  member is logged as `member_joined` on each of the family's children.
- `set_member_role(p_family uuid, p_user uuid, p_role text) -> void`: `p_family` is the owner's user id (the caller must
  be that owner, else `not_owner`; devices and anonymous users: `not_owner`). `p_role` not `full`/`requests`:
  `invalid_input`. `p_user` not a member: `not_found`. Same role: nothing happens. Otherwise logs `role_changed`; a change
  to `requests` also deletes the member's live pairing codes for the family's children.
- `remove_member(p_member)`: also logs `member_removed` (actor = the owner) on each of the family's children and deletes
  the removed member's live pairing codes for those children. `leave_family(p_owner)`: logs `member_left` (actor = the
  member) and deletes their codes the same way.
- New activity kinds: `member_joined`, `member_left`, `member_removed`, `role_changed`. `actor` is `parent`;
  `actor_id` is the member for joined/left and the owner for removed/role_changed (so `actor_name` names who did it).
  `data = {member_id, name, role}` (`name` is the member's display name at that moment, or `"Grown-up"`; `role` is the
  role they had, or the new one for joined/role_changed); `role_changed` also has `from`. Clients that do not know a kind
  skip it (the parent mapper already returns `null`).

### 15.5 `one_open_quest`

`start_quest` voids every other unfinished, unexpired quest token of the same child (`quest_tokens.voided_at`). Calling
`award_quest` on a voided token raises **`quest_replaced`** (checked after `invalid_quest` and after the replay of a stored
result, before `quest_expired`). A token that was already awarded still replays its stored result. Kid app copy: "This
set was opened on another screen. Start a new one." Today's "practising" status ignores voided tokens.

### 15.6 `late_play_v2`: offline play is judged when it happened

`spend_time(..., p_at)`:
- `p_at` (the real end of the batch) is accepted up to **72 hours** back. It is never later than now, and never earlier
  than the device's `paired_at` or now minus 72 h; a `p_at` outside that range is moved to the nearest bound, and a batch
  moved back to one of those bounds is never marked late. `null` = now. Batch ids are remembered for **14 days**, so a
  replay is still ignored.
- **No backdating while online**: `p_at` is also never earlier than **2 minutes before the device's previous
  `spend_time` call** (`devices.last_spend_at`, internal). A batch before that is moved to that time and judged there
  normally (so it can still be late). Offline play queued since the last report is unaffected; the kid app should send
  queued batches oldest first.
- The rules are judged **at `p_at` in the family time zone**: bedtime and play hours of that local day (holidays
  included), the daily play cap of **that** family-local day, and a pause only if it was set at or before `p_at`
  (`locked_at`; a pause lifted since then is not known). `data.late = true` only when that judgement says play was
  closed.
- Play seconds count toward the play cap of the family-local day of `p_at` (an internal per-day counter). Saturday's
  play replayed on Monday does not use Monday's cap.
- The `play` event is placed at `p_at` (so it lands on the right day in Activity, in `played_today_seconds` and in
  `weekly_summary`). It merges only with a session of the same ref and late flag that started at or before `p_at` and
  ended at most 120 s before it.
- **Carry-over**: when the batch ended before the start of the day the jar was last rolled over, and that rollover
  trimmed minutes away, the trimmed seconds pay for that play first (only the rest is taken from today's jar). This gives
  the jar the child would have had if the play had been synced in time. Only as many trimmed seconds are kept for this
  as the child's devices were silent before the new day began (from their last play report to local midnight), so a
  device that was online at midnight gets nothing back.
- The return value is unchanged (the new balance in seconds).

### 15.7 `jar_events` and who answered

- `kid_state()` has `jar_events`: the child's last 20 jar changes made by grown-ups or rules in the last 7 days, newest
  first:
  `{"id": 812, "kind": "gift"|"undo"|"take_back"|"auto_answer"|"answer", "minutes": 10, "actor_name": "Grandma"|null,
   "reason": "undo"|"consequence"|"mistake"|"carry_over"|null, "note": "do_a_set"|...|null, "at": "<iso>"}`
  - `gift` = `add_bonus`; `answer` = a grown-up approved a request; `auto_answer` = the "if I don't answer" rule approved
    one (only approvals that added at least one minute are listed; denials reach the child through `last_request`);
    `undo` = a take-back with reason `undo`; `take_back` = any other take-back, including the carry-over trim
    (`reason: "carry_over"`, `actor_name: null`).
  - `minutes` is **signed**: positive = added, negative = taken (what really fitted / was really taken).
  - `id` is the activity event id (a number), stable, so the kid app can remember what it has shown.
  - `actor_name` is the grown-up's display name, `null` for rules (auto-answer, carry-over) or a deleted account.
- Every request JSON (`kid_state.pending_request` / `last_request`, `today_overview().pending_request`, `list_requests`,
  `export_family`) has **`answered_by_name`**: the display name of the grown-up who decided it; `null` while pending, for
  the automatic answer, and for expired or cancelled requests.
- `granted_minutes` (requests) now stores the minutes that **really fitted** the jar (the 24 h cap); when nothing fits it
  keeps the minutes granted.
- "Given" totals no longer count undone gifts: `today_overview().bonus_today_seconds` and `weekly_summary` `given_s`
  subtract take-backs with reason `undo` (never below 0).

### 15.8 `push`: Web Push for grown-ups

- Table `push_subscriptions (id, user_id, endpoint unique, p256dh, auth, created_at)`: RLS; a grown-up can **select and
  delete only their own rows**; writes go through the RPCs.
- `save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) -> void` (grown-ups only; `not_owner` for devices
  and anonymous users). `p_endpoint` must be an `https://` URL of at most 1000 characters on a known push service host
  (`fcm.googleapis.com` (Chrome, Edge, Android), `*.push.apple.com` (Safari, iOS 16.4+ home-screen apps),
  `*.push.services.mozilla.com` (Firefox), `*.notify.windows.com`), no user info, no port; other Google API hosts are
  refused; `p_p256dh` 80..100 and `p_auth` 16..32 base64url
  characters; anything else is `invalid_input`. Saving an endpoint that exists moves it to the caller (one browser,
  another account). At most 10 per grown-up: the oldest is dropped.
- `delete_push_subscription(p_endpoint text) -> void`: removes the caller's row; idempotent (no error when missing).
- The demo accepts both calls and does nothing (`push` is not in its feature list).
- When a `time_request` is created, a database trigger posts `{request_id}` to the edge function **`send-push`** (pg_net,
  fire-and-forget; push problems never fail `request_time`). The function claims the request once (`push_sent_at`), only
  while it is pending and under 2 minutes old, and sends to every grown-up of the family (the owner and every member;
  both roles may answer). Dead subscriptions (404/410) are deleted.
- Message payload (UTF-8 JSON text, TTL 600 s, urgency high):
  `{"title": "Minute Jar", "body": "Maya asks for 10 more minutes", "url": "/kid-quest/parent/#today",
   "tag": "mj-request-<request id>", "request_id": "<uuid>"}`.
  The service worker shows `showNotification(title, {body, tag, data: {url}})` and opens `data.url` on
  `notificationclick`.
- The VAPID public key (for `pushManager.subscribe({applicationServerKey})`) comes from `server_features().vapid_public_key`
  or the build variable `VITE_VAPID_PUBLIC_KEY` (GitHub repo variable); both hold the same key.
- The VAPID private key exists only as the function secret `VAPID_KEYS_JWK` (JSON `{publicKey, privateKey}` JWKs; also
  in the git-ignored `.env.local` for local runs). `send-push` is deployed with `verify_jwt = false` (it is called by the
  database, not a browser) and refuses every call unless the header `x-push-secret` matches its secret
  `PUSH_HOOK_SECRET` (compared by SHA-256 digest); without that secret set it answers 500 `server_misconfigured`. Bodies
  over 1 KB are refused. Optional secret `VAPID_SUBJECT` (default: the site URL).
- Internal settings in `public.app_config` (no client access): `push_function_url` (where the trigger posts; when not
  set, nothing is sent), `push_hook_secret` (sent as `x-push-secret`), `push_open_url`, `vapid_public_key`.
- Local push: put `VAPID_KEYS_JWK` and `PUSH_HOOK_SECRET` in `supabase/.env.local` (git-ignored), run
  `npx supabase functions serve --env-file supabase/.env.local`, and set `push_function_url` to
  `http://supabase_kong_kid-quest:8000/functions/v1/send-push` plus `push_hook_secret` in `app_config`.

### 15.9 Anonymous accounts

- `purge_anonymous_users()` (internal; pg_cron daily at 03:23 UTC as `minutejar-purge-anon`): deletes anonymous auth users
  idle for over 7 days (created, last sign-in and last update all older than 7 days) that have no `devices` row (never
  paired, or unlinked), at most 5000 a run.
- Hosted project: anonymous sign-ins are limited to 30 per hour per IP address (auth config
  `rate_limit_anonymous_users`). The local `config.jsonc` keeps its high local value for e2e runs.

### 15.10 Error codes added in round 2

| Code | Raised by | Meaning |
|---|---|---|
| `bonus_limit` | `add_bonus`, `decide_request` | A requests-only grown-up already gave 30 minutes to this child today (or this gift would pass 30), or tried to approve more minutes than the child asked for. |
| `not_allowed` | `set_pause` | A requests-only grown-up tried to lift or shorten a pause someone else set. |
| `already_member` | `accept_invite` | You are already in this family; your role did not change and the code still works for someone else. |
| `quest_replaced` | `award_quest` | The set was opened again on another screen; this one no longer counts. Start a new one. |
| `rate_limited` | also `add_bonus`, `decide_request`, `adjust_jar`, `set_pause` | More than 60 grown-up writes in a minute. |
