# Minute Jar architecture (contract)

(The product was called "Kid Quest"; code, folders, storage keys and URLs keep that name. See `docs/overhaul/PRODUCT.md` for the product and `docs/overhaul/API.md` for the exact client contract of everything below.)

Two apps, one Supabase backend, one shared logic layer.

| Piece | Path | Who uses it |
|---|---|---|
| **Kid app** | `kid/index.html` → `src/kid/**` | The child's tablet/phone. Locked-down launcher: practice, lessons, videos, games, "ask for more time". |
| **Grown-ups app** | `parent/index.html` → `src/parent/**` | Parents (and optionally teachers) on their own phone/computer. Sign in by email. |
| Landing page | `index.html` → `src/landing.ts` | Chooses Kid app or Grown-ups app. |
| Shared pure logic | `src/logic/**` | Both apps + unit tests. No DOM. |
| Shared UI kit | `src/shared/**` | Both apps. |
| Backend | `supabase/**` (migrations, edge functions, SQL tests) | Supabase project (local via Docker for dev). |

## Principles

1. **Offline first.** The kid app always renders from its localStorage cache; the backend syncs it. With no Supabase configured (`VITE_SUPABASE_URL` unset) both apps run the **demo adapter** (a sample family in localStorage that implements the same rules as the SQL; PRODUCT.md section 9). The old standalone mode is removed in the overhaul.
2. **Server is the authority for time.** Time enters the jar only through a server-issued quest token (`start_quest` → `award_quest`) or through a grown-up (`add_bonus`, an approved time request). The device can only *spend* time (`spend_time`, idempotent per batch id). Grown-ups cannot write the jar, stars, ledger or pause columns directly either (column grants); they use RPCs.
3. **The family's time zone defines the day.** The daily earning cap, "today", activity days, weeks, streaks and the request limit use `profiles.timezone` of the child's owner, never UTC.
4. **Schedule and bedtime are enforced twice.** The database computes `play_state` (never callable by clients; returned inside `kid_state` / `today_overview`); `start_quest` refuses at bedtime. The device mirrors the same algorithm offline (`src/logic/schedule.ts`) and blocks play; `spend_time` itself never refuses (time actually used must be recorded).
5. **Kids have no accounts and no PII.** A kid device signs in with Supabase **anonymous auth** and is paired to a child profile by the parent. Child rows hold a nickname, a colour and a grade band only. Request reasons are a fixed list.
6. **Free by default.** Embeddings use Supabase's built-in `gte-small` (384 dims, free). Question writing uses the free offline generator unless the owner turns on Claude. AI output is always a *draft* a grown-up reviews. (The AI and materials UI is hidden in the overhaul; tables and functions stay.)
7. **RLS on every table.** No `security definer` function may skip an ownership check, and every one pins `search_path`. Vector search runs as **security invoker** so RLS applies. All tables added by the family layer are written only by RPCs and triggers.

## Data model (`supabase/migrations/*`)

```
profiles(id uuid pk → auth.users, display_name text(≤60), created_at,
         timezone text default 'America/New_York'  -- IANA, validated by trigger (invalid_timezone)
         teaching boolean, onboarded boolean)
children(id uuid pk, owner_id → profiles, nickname text(≤20), avatar text  -- colour name
         settings jsonb   -- Rules: minutesPerQuest, dailyMaxMinutes, questionsPerQuest, passMark, difficulty, subjects?
         schedule jsonb   -- {v:1, enabled, schoolDays[], school{playFrom,playUntil,bedtime}, free{...}, wake}; valid_schedule()
         word_list jsonb  -- ≤30 lowercase words; valid_word_list()
         videos jsonb     -- Video[] (default [])
         balance_seconds int 0..86400, earned_date date  -- family-local day, earned_seconds int,
         stars int, quests_done int, locked boolean, locked_until timestamptz, created_at, updated_at)
devices(user_id uuid pk → auth.users (anonymous), child_id → children on delete cascade, label, paired_at, last_seen)
pairing_codes(code pk (8 chars, ABCDEFGHJKLMNPQRSTUVWXYZ23456789), child_id, created_by, expires_at (+15 min))
pair_attempts(user_id, at)  -- rate limit: 10 failures / hour / user
classes, class_members, materials, material_chunks, lessons, assignments   -- teaching layer, unchanged
quest_tokens(id, child_id, subject, lesson_id, expected_total, started_at, expires_at, result jsonb)  -- RPC only
quest_log(id bigserial, child_id, lesson_id, subject, correct, total, seconds_awarded, created_at,
          passed boolean, detail jsonb  -- [{s, ok, q, a, c}], cleared after 120 days)
spend_batches, rate_events, ai_usage, ai_global_usage                        -- RPC only
time_requests(id uuid, child_id, minutes in (5,10,15), reason (5 fixed values),
              status pending|approved|denied|expired|cancelled, granted_minutes, created_at,
              expires_at (+10 min), decided_at, decided_by)  -- one pending per child (partial unique index)
activity_events(id bigserial, child_id, at, ended_at, kind, actor child|parent|system, actor_id, data jsonb ≤1500 bytes)
              -- kinds: practice play bonus request decision pause resume pause_ended rules words device_linked device_unlinked
```

### RLS summary

| Table | Grown-up (owner/author/teacher) | Kid device (anonymous) |
|---|---|---|
| profiles | read own row; update only `display_name, timezone, teaching, onboarded` | — |
| children | select/delete own; insert `id, owner_id, nickname, avatar, settings, schedule, word_list, videos`; update `nickname, avatar, settings, schedule, word_list, videos`. The jar, stars, ledger, pause and `created_at` are RPC-only | **select** own child (via `devices`) |
| devices | select/delete for own children | select own row |
| classes | teacher select/insert(`name`)/update(`name`)/delete own; parents read classes their children are in | — |
| class_members | teacher of class select/delete; child owner select/delete | — |
| materials, material_chunks | author only | — |
| lessons | author CRUD; child owner may **select** lessons assigned to their child or child's classes | via `kid_state()` only |
| assignments | assigned_by insert/select/delete (no update); teacher of class; child owner select | via `kid_state()` only |
| quest_log | child owner select | via `award_quest()` only |
| time_requests | child owner **select** | **select** own child's rows; writes only via `request_time` / `cancel_request` |
| activity_events | child owner **select** | **nothing** (restrictive no-device policy) |
| pairing_codes, pair_attempts, ai_usage, ai_global_usage, quest_tokens, spend_batches, rate_events | none (RPC only) | none |

Anonymous users (`auth.jwt()->>'is_anonymous' = 'true'`) must never be able to create children, classes, materials or lessons. This is enforced twice: permissive policies, plus RESTRICTIVE `*_no_device_*` policies (`not is_anon() and not is_device()`) on children, classes, materials, material_chunks, lessons and assignments (and a restrictive select policy on `activity_events`). A device account (anyone with a `devices` row) can never become a grown-up: the `block_device_upgrade` trigger on `auth.users` raises `device_accounts_cannot_upgrade`, `pair_device` refuses profile holders, and `require_grownup()` rejects device users. `authenticated` has no TRUNCATE/TRIGGER/REFERENCES on public tables; `anon` has no privileges on any table or function. Internal helpers (`play_state`, `play_state_at`, `family_tz`, `family_day`, `log_activity`, `streak_days_at`, `child_today`, ...) have EXECUTE revoked from clients.

JSON/text is validated by CHECK constraints: `lessons.questions` (`valid_questions`), `lessons.text` ≤5000, `children.videos` (`valid_videos`: ≤60 items `{id ^[A-Za-z0-9_-]{11}$, title ≤100}`), `children.settings` (`valid_settings`, ≤2000 bytes, optional `subjects` 1..4 of math/spelling/reading/patterns), `children.schedule` (`valid_schedule`: strict keys, 5-minute times, `playFrom < playUntil ≤ bedtime`, bedtime 18:00–23:30, wake 05:00–09:30, ≤600 bytes), `children.word_list` (`valid_word_list`), `quest_log.detail` (`valid_quest_detail`: ≤20 entries `{s, ok, q≤140, a≤80, c≤80}`, no `<` `>`, ≤8 KB), `activity_events.data` ≤1500 bytes, `profiles.display_name` ≤60 without `<` `>`.

## RPCs (all `security definer set search_path = public`, check `auth.uid()`)

Full argument/return/error detail with examples is in **`docs/overhaul/API.md`**; this is the map.

| RPC | Caller | Does |
|---|---|---|
| `create_pairing_code(p_child) → {code, expires_at}` | child owner | new 8-char code, 15 min |
| `pair_device(p_code, p_label) → uuid \| null` | any signed-in anonymous user | consumes code, upserts `devices`, logs `device_linked`. Rate limited (`rate_limited`); wrong code returns null |
| `join_class(p_code, p_child) → {class_id, name} \| null` | child owner | adds child to class |
| `kid_state() → json` | kid device | child (incl. schedule, word list, `locked_until`), published lessons, `family {timezone, parent_name}`, `play_state`, `streak_days`, `earned_today_seconds`, `pending_request`, `last_request`, `requests_today`, `server_now`. Ends an expired pause and expires stale requests first |
| `start_quest(p_subject, p_lesson) → {quest_id, total}` | kid device | token (3 h). Refuses at bedtime (`bedtime`) and for switched-off subjects (`subject_off`), plus the old `invalid_input` / `not_assigned` / `rate_limited` |
| `award_quest(p_quest, p_correct, p_detail default null) → {passed, stars, seconds_awarded, capped, balance_seconds, streak_days, earned_today_seconds}` | kid device | idempotent per token; `too_fast` under 3 s/question; cap on the **family-local day**; stores `passed` and per-question `detail`; logs a `practice` event |
| `spend_time(p_seconds, p_batch, p_kind default null, p_ref default null) → int` | kid device | idempotent per batch; ≤120 s per call; logs/merges `play` sessions (120 s gap rule); never refuses |
| `request_time(p_minutes, p_reason) → request json` | kid device | one pending at a time; `not_now` unless play state is ok/empty and jar < 5 min; 5/family-local day (`daily_limit`) |
| `cancel_request(p_id) → void` | kid device | own pending request → cancelled (`not_found`) |
| `decide_request(p_id, p_approve, p_minutes) → {status, granted_minutes, balance_seconds}` | child owner | approve (1..60 min, default asked) or deny; `not_pending` (detail = current status), `not_found`, `invalid_input`; logs `decision` |
| `list_requests(p_days default 30) → setof json` | grown-up | requests of own children with nickname, newest first |
| `set_pause(p_child, p_mode) → child row json` | child owner | `hour` / `tomorrow` / `indefinite` / `off`; logs `pause` / `resume`. A pause that ran out is cleared and logged `pause_ended` lazily |
| `add_bonus(p_child, p_minutes) → int` | child owner | +minutes (1..120), logs `bonus`, returns balance |
| `today_overview() → json[]` | grown-up | one entry per child: jar, today's counts (family-local), status, play state, pending request, streak, last 3 events |
| `activity_feed(p_child, p_day) → json[]` | grown-up | one family-local day of events (≤300), practice events with question detail |
| `weekly_summary(p_child, p_week_start) → json` | child owner | Monday-based week: totals vs previous, per-day, subjects, weakest skills (≥4 answers), top 3 videos, requests, streak |
| `child_insights(p_child) → json` | child owner | 4-week accuracy per subject, skills over 28 days |
| `unpair_self() → void` | kid device | removes own device row |
| `class_roster(p_class)` | class teacher | nicknames of members |
| `consume_ai_call`, `consume_rate`, `replace_material_chunks`, `match_material_chunks` | as before | unchanged |

Triggers: `children_audit` (rules / words / direct pause changes → `activity_events`), `devices_after_delete` (`device_unlinked`), `profiles_validate_tz`, `children_updated_at`, `block_device_upgrade`.

Realtime publication `supabase_realtime`: `children`, `time_requests`, `activity_events`, `devices`. The parent app subscribes to all four (devices: INSERT and DELETE only); the kid app subscribes to its `children` row and its `time_requests`. Both re-pull their read model on change, on focus and every 60 s. Subscriptions are signals only (DELETE payloads carry just the key; expiry is lazy and never pushed).

## Edge functions (`supabase/functions/*`, Deno)

* `ingest-material`, `search-materials`, `generate-lesson` — unchanged (teaching tools, dormant UI in the overhaul).
* `delete-account` — `POST` with the caller's JWT. Refuses anonymous and device users (`403 not_owner`), 3 calls/hour/user (`429 rate_limited`), then deletes the auth user with the service-role client (`SUPABASE_SERVICE_ROLE_KEY`, provided to edge functions by default); everything the user owns cascades. Returns `{ok: true}`.

(Details of the AI functions: `ingest-material` chunks and embeds with `gte-small`, 20 calls/hour/user; `search-materials` 120 calls/hour/user; `generate-lesson` is RAG + optional Claude behind `AI_ENABLED`, per-author and global daily budgets via `consume_ai_call`, returns a draft only.)

## Client backend module (`src/shared/backend.ts`, `src/shared/api/*`)

One small typed wrapper around `@supabase/supabase-js` used by both apps; UI code receives a `ParentApi` / `KidApi` (live or demo) and never imports supabase-js. `isConfigured()` is false when env vars are missing. Errors are returned as `{ ok: false, error: string, code }` with friendly text; never thrown into UI code.

## Env and deployment

`.env.local` (not committed): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Edge function secrets: `AI_ENABLED`, `ANTHROPIC_API_KEY`, `AI_DAILY_LIMIT`, `AI_GLOBAL_DAILY_LIMIT`, `ALLOWED_ORIGINS` (comma list; default `http://localhost:5179,http://127.0.0.1:5179`; the request origin is echoed only when listed, never `*`). **In production `ALLOWED_ORIGINS` must include the GitHub Pages origin** (the origin only, no path: `https://reyaan123.github.io`), or `delete-account` and the other functions fail CORS from the deployed apps. Add the Pages URLs to the Supabase Auth redirect list.

Local development: `supabase/config.jsonc` raises the local-only auth rate limits (`anonymous_users` and `sign_in_sign_ups` to 300) so repeated end-to-end runs do not hit them; it does not affect the hosted project. `npx supabase db reset && npx supabase test db` must stay green (pgTAP files `01`–`07`; `07_family.sql` covers the family layer).
