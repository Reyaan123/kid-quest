# Backend changes the parent app needs (round 1 → round 2)

Written by the parent-app track on 2026-12-03 while fixing `docs/overhaul/critique/round-1/parent.md`.
Each item says what the database (or kid app) must do, the exact contract the parent app already
codes against, and how the parent app detects support.

**Status (2026-12-03, backend track): items 1, 2, 3 (database half), 4 (database half), 5, 7, 8 and the extra item 9 are DONE**
in `supabase/migrations/20261205000000_family2.sql` (pgTAP `09_family2.sql`, demo parity in `src/shared/demo/*` with
`family2.test.ts`; contract in `docs/overhaul/API.md` section 14). Item 6 (Web Push) is still design only. What is left for the
app engineers is listed under "Client duties" at the end of this file.

**Feature detection.** The parent UI for items 1 and 2 is built and hidden behind a capability
list. Add one key to every `today_overview()` row:

```json
"features": ["auto_answer", "jar_adjust"]
```

`src/parent/lib/mappers.ts` maps it to `ChildToday.features` (missing = `[]`). The demo adapter
(`src/shared/demo/readModels.ts`) must return the same list once it implements the same behaviour.

---

## 1. "If I don't answer in 10 minutes" (critique B2, top-5 #3) — HIGH

**DONE.** `valid_settings` accepts `autoAnswer` (strict keys); `expire_requests` / `expire_my_requests` (so every entry point in the
list below) now settle a lapsed request through `resolve_expired_requests`, as of `expires_at`. Deviation: `ifPassedToday` looks at the
family-local day *of the expiry* and at sets passed at or before it (a set passed after the request lapsed, or yesterday, does not
count) so the answer never depends on when the lazy evaluation happens to run. `decide_request` on a request that auto-answered
raises `not_pending` with `details` = `approved` or `denied`. pgTAP: give, deny, ifPassedToday with and without a pass, clamp at 24 h,
cancelled and unexpired untouched, each entry point, `not_pending` detail.

**Why.** The parent app is closed most of the day, so requests expire unseen and the child learns
asking is pointless.

**Data.** An optional `settings.autoAnswer` key on `children.settings` (the parent app writes it
from Rules → "When you don't answer"):

```json
"autoAnswer": { "mode": "deny" | "give", "upTo": 5 | 10 | 15, "ifPassedToday": true | false }
```

Absent = today's behaviour (the request just expires).

**Database.**
1. `valid_settings`: accept `autoAnswer` (object, `mode in ('deny','give')`, `upTo in (5,10,15)`,
   `ifPassedToday` boolean), reject anything else inside it.
2. Wherever lazy expiry flips `pending → expired` (`request_time`, `decide_request`, `list_requests`,
   `kid_state`, `today_overview`, `activity_feed`), apply the rule first:
   - `mode = 'give'` and (`ifPassedToday` is false or the child passed a set today, family-local):
     status `approved`, `granted_minutes = least(minutes, upTo)`, jar += that (24 h cap as usual),
     `decided_at = expires_at`, `decided_by = null`; log a `decision` event with `actor = 'system'`
     and `data.auto = true`.
   - otherwise (`deny`, or `give` without a passed set): status `denied`, same event with
     `approved = false, auto = true`.
3. The kid device already polls `kid_state` every 60 s, so the rule fires at most a minute late.
4. Activity copy the parent app will render: "Answered for you: gave 10 minutes" (`auto = true`).
5. pgTAP: give / deny / ifPassedToday without a pass / clamp at 24 h / not applied to cancelled.

## 2. Take minutes back, and Undo after "Give" (critique M3, top-5 #5) — HIGH

**DONE** as specified (`adjust_jar`, owner and full members, event kind `adjust`). Notes: nothing is logged when nothing was taken
(empty jar); a `requests`-only member gets `not_owner` (Undo after their own Give needs `full`: hide it when `role = 'requests'`);
"given today" totals are not reduced by a take-back.

**Why.** "Ten minutes off for hitting your brother" can't be expressed, and a mis-tapped
"Give 15 min" can't be undone. (The parent app already delays "No" and "+10 min" by 5 s behind
an Undo toast, which needs no backend; "Give" is sent at once because the child is waiting.)

**RPC.** `adjust_jar(p_child uuid, p_minutes int, p_reason text default null) -> int`
- grown-up owner only (`not_owner` otherwise), `p_minutes` in −120..−1 (`invalid_input`),
  floors the jar at 0, returns the new balance in seconds.
- `p_reason` one of `null, 'undo', 'consequence', 'mistake'`.
- logs `adjust` (`actor parent`, `data {minutes: -10, reason}`, minutes = what was really taken).
- does not touch `earned_seconds` (the daily earning cap is unaffected).

The parent app shows "Take time back" on the child page and Undo on "Gave Maya 10 minutes" when
`features` contains `jar_adjust`.

## 3. Play is logged inside blocked hours (critique M2) — HIGH (kid app + database)

**Database DONE; kid app change still needed (src/kid is not touched by the backend track).** `spend_time(..., p_at)` exists
(clamped to the last 10 minutes); a batch whose moment was not `ok`/`empty` is stored as its own play event with `data.late = true`
(chosen over dropping the event, so the parent still sees the time that was charged); the time is always taken from the jar.
`today_overview.status = 'playing'` now needs `play_state.block = 'ok'` and a non-late play event.

**Exact kid change (`src/kid/funShell.ts` and the spend queue in `src/kid/syncCore.ts`):**
1. In the shell's tick, when the latest `play_state.block` (server `kid_state` or the offline mirror in `src/logic/schedule.ts`)
   is not `ok`, stop the spend clock **at that tick**, close the running game/video session, and call the queue's flush
   immediately; never start a new batch while `block !== 'ok'`.
2. Give every queued batch the instant its seconds actually ended: store `endedAt` (ISO) when the batch is closed and send it as
   `p_at` (`rpc('spend_time', { p_seconds, p_batch, p_kind, p_ref, p_at: endedAt })`). Batches replayed after being offline longer than
   10 minutes are clamped by the server; that is fine.
3. Treat the new block value `play_cap` like any other closed state (`can_play false`, `can_practice true`; copy such as "That's
   all the play for today", with `until` = tomorrow). It also arrives in `kid_state.play_state.block`; unknown values must fail
   closed, not open.

**Observed.** "Maya played Pairs · 7:26 am · 1 min" while play hours closed play until 3 pm; the
game stayed open behind the block sheet and its batch was charged later.

- **Kid app** (`src/kid/funShell.ts`): stop the spend clock the moment `play_state.block` stops
  being `ok`, flush the batch immediately, never start a batch while blocked.
- **Database** (`spend_time_core`): accept an optional `p_at timestamptz` (the batch's real end,
  clamped to `now() - 10 min .. now()`), and when `play_state` at `p_at` is not `ok`/`empty`, take
  the time from the jar but do **not** create or extend a `play` event (or log it as
  `data.late = true` so the parent can see "played 1 min before the block took effect").
- **Status.** `today_overview.status = 'playing'` should require `play_state.block = 'ok'`. The
  parent app already refuses to print "Playing" while blocked ("Paused · was on Pairs").

## 4. Word lists keep capitals and two-word items (critique M7) — MEDIUM

**Database DONE** (regex as specified, plus: at most one space, no space next to punctuation, distinct ignoring case; every
list the old rule accepted still validates). Kid-side: compare answers case-insensitively and show the word as typed
(`src/kid`, not changed here). Parent-side: flip `MULTIWORD_SUPPORTED` / `CASE_SUPPORTED` in `src/parent/lib/words.ts` when
`features` contains `word_case` and `word_multiword` (both are in the list now).

`children.word_list` only allows `^[a-z][a-z'-]{1,19}$`, so "Wednesday" is saved as "wednesday"
(and then taught that way) and "ice cream" can't be saved at all.

- Change the check to `^[A-Za-z][A-Za-z' -]{0,28}[A-Za-z]$` (1-2 words, 2..30 chars), distinct
  case-insensitively.
- Kid app: compare spellings case-insensitively, show the word as typed.
- The parent parser (`src/parent/lib/words.ts`) already strips numbering and headers, keeps the
  typed capitals in its preview and lists two-word items as "not added yet"; flip
  `MULTIWORD_SUPPORTED` / `CASE_SUPPORTED` there when this ships.

## 5. Answer a request "with intent" (critique M11) — MEDIUM

**DONE** as specified (`p_note` on approve and deny; `note` in every request JSON and in the `decision` event data).
Kid-side: show "{parent_name} says: do a set first." (+ a Practice button) from `kid_state.last_request.note` with
`do_a_set`; `dinner`, `homework`, `bedtime_soon` need their own short copy. Parent-side: add the "Do a set first" answer.

`decide_request(p_id, p_approve, p_minutes, p_note text default null)`, `p_note in
('do_a_set', 'dinner', 'homework', 'bedtime_soon')`, stored on `time_requests.note`, returned in
`kid_state.last_request.note` and the `decision` event. Kid copy: "Alex says: do a set first."
(with a "Practice" button). The parent card would gain a "Do a set first" answer.

## 6. Web Push for requests (critique B2 #1) — DESIGN ONLY, do not build yet

1. **Keys.** Generate a VAPID key pair; public key in `VITE_VAPID_PUBLIC_KEY`, private key as an
   edge-function secret `VAPID_PRIVATE_KEY` (+ `VAPID_SUBJECT=mailto:…`).
2. **Table.** `push_subscriptions(id uuid pk, user_id uuid references profiles on delete cascade,
   endpoint text unique, p256dh text, auth text, created_at, last_ok_at)`; RLS: owner can insert,
   select and delete their own rows; at most 10 per user.
3. **Client.** Parent Settings → "Notifications" switch (only in the installed Home Screen app on
   iOS 16.4+, any modern Android/desktop browser): `Notification.requestPermission()` after a tap,
   `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`, insert the
   row. The parent service worker (`public/sw.js`, already registered by `public/sw-register.js`)
   handles `push` (show "Maya asks for 10 more minutes", body = reason, tag = request id,
   `actions: [{action:'give', title:'Give 10 min'}, {action:'no', title:'No'}]`) and
   `notificationclick` (open or focus `/parent/#today?answer=<id>&give=<n>`; the page performs the
   decision with the signed-in session, so the worker never holds a token).
4. **Edge function `notify-request`**, called by a database webhook on `time_requests` INSERT:
   look up the owner's subscriptions, send with `web-push` (VAPID), delete subscriptions that
   answer 404/410, rate-limit 5 per child per day (matches the request limit).
5. **Privacy copy** (Settings → Privacy): "Notifications go through Apple's or Google's push
   service. They carry your child's nickname and the minutes asked for."
6. Until this ships the parent app shows "While you were away: Maya asked twice and both ran
   out" on Today (built, from `list_requests`).

## 7. A second grown-up (critique M4) — MEDIUM

**DONE**, with a smaller surface than sketched: `family_members` + `invite_codes` (RPC-only), RPCs `create_invite`, `accept_invite`,
`list_family`, `remove_member`, `leave_family`, `revoke_invite`; RLS reads for members, edits for owner and `full` members.
Role matrix and limits are in API.md 14.7. Deviations: a `requests` member reads Today, Activity and requests but **not** raw
`quest_log` rows, `weekly_summary` or `child_insights` (security review: those carry the child's answers); `actor_name` is on every
activity item (and Today's `recent`); every `today_overview` row has `role` so the app can hide what a member may not do.
Security note: a `requests` member can add up to 120 minutes per `add_bonus` and lift a pause, as the spec allows; if that is too
loose, require `full` for `add_bonus` (one line in the migration).

`family_members(owner_id, member_id, role in ('full','requests'), created_at)` +
`invite_codes(code, owner_id, role, expires_at)`; `create_invite(p_role)`, `accept_invite(p_code)`;
every grown-up RPC and RLS policy checks "owner or member" (role `requests` may only
`decide_request`, `set_pause`, `add_bonus`, read Today/Activity). Activity already distinguishes
"You" from "Another grown-up" by `actor_id`; return the actor's display name in `activity_feed`
so it can say "Grandma gave 10 minutes".

## 8. Smaller items

All DONE on the database side unless the last column says otherwise (details in API.md 14.6).

| Item | Change |
|---|---|
| Onboarding defaults logged as "You changed the rules · Play hours off → on" (minor 11) | In the `rules` trigger, log `kind 'rules'` with `data.setup = true` when the child is under 1 h old and no rules event exists yet; the parent app will say "You set up Maya's rules". |
| Device names (minor 4) | `rename_device(p_user uuid, p_label text)` for the owner (devices are not directly updatable); the kid app should ask "Name this device" on link. |
| Time taken per set (minor 9, rushing) | `award_quest` stores `duration_s` (now − token start) in `quest_log` and the `practice` event; the parent log will show "4 of 5 right · 2 min 10 s". |
| Daily play cap and carry-over (minor 14) | `settings.dailyPlayMaxMinutes` (15..300) and `settings.carryOverMaxMinutes` (0..120); `play_state` adds a `play_cap` block; the jar is trimmed to the carry-over at the family-local day change. |
| Holidays (minor 10) | `schedule.overrides: [{from: 'YYYY-MM-DD', to: 'YYYY-MM-DD', type: 'free'}]` (max 10), honoured by `play_state` and the kid app's offline copy. |
| Separate bedtime switch (minor 10) | Done client-side without a schema change: "bedtime only" is stored as `enabled: true` with play windows from wake to bedtime. A real `schedule.playHours` boolean would be cleaner. |
| Child device notices removal (M15) | Kid app: on realtime `children` DELETE (or `not_paired` from `kid_state`) show "This device isn't linked any more. Ask a grown-up for a new code." **Only `not_paired` means unlinked now; a request with no session is `auth` (item 9).** Nothing for the backend. |
| Data export (M8) | **DONE**: `export_family()` returns one JSON document (owner only, three calls a minute, bounded at 5000 sets / 10000 events / 2000 requests with `truncated` flags). The client-side export can be replaced by it. |
| Demo-only builds (B1) | When the site has no backend, `/parent/#signup` should start an empty demo family (it does: `signUp` in `src/shared/demo/auth.ts` creates one) and `/kid/` without `?demo=1` should show "Link this device", not Maya (kid app). |

---

## 9. No session is not "unlinked" (extra item from the child-app engineer) — DONE (database)

`device_child()` and `unpair_self()` now raise **`auth`** (P0001, message `auth`) when `auth.uid()` is null, and keep `not_paired`
for "signed in, but no `devices` row". `src/shared/backend.ts` maps the exact message `auth` to `{ ok: false, code: 'auth' }`
(friendly copy "Your session ended. Reconnecting…"; never a substring match, so `author`/`authenticated` are not mistaken for it).
pgTAP (`09_family2.sql` section 15) and the demo (`deviceChild`) cover it. Grown-up RPCs keep `not_owner`.

**Why a fresh WebKit device can be bounced to "This device was unlinked" (investigation).** Not reproduced: 8 consecutive pairings
under Playwright WebKit (iPhone 15 profile, one run with 3 workers in parallel) each made exactly one `signup`, one `pair_device`
and one `kid_state`, all with the user's JWT, all 200; and a whole a11y tour run (10 of 15 tests green after the `children` policy fix; the one failure,
"kid quiz and results", is a 360 s test timeout while the results screen was already showing; the four tests after it were skipped; not investigated further, it is not a pairing failure). From reading the code the bounce
text ("This device was unlinked. Ask your grown-up for a new code.") comes only from `core.fail()` receiving code `not_paired`
(`src/kid/syncCore.ts` line ~197), and the database can only say `not_paired` for a **signed-in user without a `devices` row**.
A request with no token at all reaches PostgREST as role `anon`, which cannot execute these functions (`42501`, which the kid app
already treats as `auth`), so "no JWT" cannot produce `not_paired`. The realistic causes are therefore:
(a) the session belongs to a *different anonymous user* than the one that paired: a second `signInAnonymously()` replaced the
session (only `src/kid/link.ts` calls it; `hasSession()` then `signInAnonymously()` is not atomic, so two overlapping link
submits, or a link submit racing a boot that also signs in, would do it); (b) the anonymous user vanished server-side
(`supabase db reset` or a database restore while a run is in flight: the old JWT still verifies, its user has no `devices` row,
the answer is `not_paired`); (c) a parent action in the same run removed the device row (unlink, or re-pairing the same kid
context with another child's code).

**Exact kid-side fix (not applied; src/kid belongs to the child-app engineer):**
1. Store the paired user id with the pairing (`DEVICE_KEY` payload gets `userId = (await db.auth.getSession()).data.session?.user.id`
   right after `pair_device` succeeds).
2. In `core.fail()`, on `not_paired` do **not** call `onUnpaired` at once. First compare the current session's `user.id` with the
   stored `userId`: if they differ (cause a), or there is no session, go through `recoverSession()`/relink, not "unlinked".
   If they are equal, re-ask `kid_state` once after about 1.5 s and only then (second consecutive `not_paired`) treat the device as
   unlinked. This makes a transient or stray `not_paired` harmless.
3. Make `link.ts` single-flight: keep a module-level `pairing` promise so two overlapping `pairDevice()` calls share one
   `signInAnonymously()`, and never call `signInAnonymously()` when `getSession()` already returns a session.
4. For (b): when running e2e, do not reset the database mid-run.

**Local anonymous sign-in limit.** `supabase/config.jsonc` now has `anonymous_users = 1000` (was 100) for local development only,
with a comment saying never to `supabase config push` that file to the hosted project (our deploy is `supabase db push`
only, which does not read it; the hosted project keeps its own limit). It takes effect after `supabase stop && supabase start`.

---

## Client duties (what the app engineers still do)

- **Kid app:** item 3 (stop the spend clock and flush when blocked, send `p_at`, handle `play_cap`), item 4 (case-insensitive
  compare), item 5 (note copy), item 9 (`auth` vs `not_paired`, fixes above), device naming on link (`rename_device` is for the
  grown-up app; the kid app only passes the label to `pair_device` as today).
- **Parent app:** read `features`/`role` from `today_overview`; wire `adjust_jar` (Take time back, Undo), the "Do a set first" note,
  `list_family`/`create_invite`/`accept_invite` UI, `rename_device`, `export_family`; show `actor_name`; render `adjust` events
  ("You took 10 minutes back", "Carried over: 40 minutes left the jar" for `reason: 'carry_over'`), `decision` events with
  `auto: true` ("Answered for you"), `play` events with `late: true`, `rules` events with `setup: true`, and
  `duration_s` on practice events; flip `MULTIWORD_SUPPORTED` / `CASE_SUPPORTED`. New settings keys to expose when wanted:
  `dailyPlayMaxMinutes`, `carryOverMaxMinutes`, `schedule.overrides`.
- **Offline copy of the schedule (`src/logic/schedule.ts`):** mirror holidays (`schedule.overrides` days use the `free` window and are
  not school days) and the `play_cap` block (needs the day's played seconds, which only the server has; show it from `kid_state`).
- **Types:** `PlayBlock` gains `play_cap`; request JSON gains `note`; activity items gain `actor_name`.
