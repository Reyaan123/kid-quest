# Backend changes the parent app needs (round 1 → round 2)

Written by the parent-app track on 2026-12-03 while fixing `docs/overhaul/critique/round-1/parent.md`.
Each item says what the database (or kid app) must do, the exact contract the parent app already
codes against, and how the parent app detects support. Nothing here was changed in `supabase/**`.

**Feature detection.** The parent UI for items 1 and 2 is built and hidden behind a capability
list. Add one key to every `today_overview()` row:

```json
"features": ["auto_answer", "jar_adjust"]
```

`src/parent/lib/mappers.ts` maps it to `ChildToday.features` (missing = `[]`). The demo adapter
(`src/shared/demo/readModels.ts`) must return the same list once it implements the same behaviour.

---

## 1. "If I don't answer in 10 minutes" (critique B2, top-5 #3) — HIGH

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

`children.word_list` only allows `^[a-z][a-z'-]{1,19}$`, so "Wednesday" is saved as "wednesday"
(and then taught that way) and "ice cream" can't be saved at all.

- Change the check to `^[A-Za-z][A-Za-z' -]{0,28}[A-Za-z]$` (1-2 words, 2..30 chars), distinct
  case-insensitively.
- Kid app: compare spellings case-insensitively, show the word as typed.
- The parent parser (`src/parent/lib/words.ts`) already strips numbering and headers, keeps the
  typed capitals in its preview and lists two-word items as "not added yet"; flip
  `MULTIWORD_SUPPORTED` / `CASE_SUPPORTED` there when this ships.

## 5. Answer a request "with intent" (critique M11) — MEDIUM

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

`family_members(owner_id, member_id, role in ('full','requests'), created_at)` +
`invite_codes(code, owner_id, role, expires_at)`; `create_invite(p_role)`, `accept_invite(p_code)`;
every grown-up RPC and RLS policy checks "owner or member" (role `requests` may only
`decide_request`, `set_pause`, `add_bonus`, read Today/Activity). Activity already distinguishes
"You" from "Another grown-up" by `actor_id`; return the actor's display name in `activity_feed`
so it can say "Grandma gave 10 minutes".

## 8. Smaller items

| Item | Change |
|---|---|
| Onboarding defaults logged as "You changed the rules · Play hours off → on" (minor 11) | In the `rules` trigger, log `kind 'rules'` with `data.setup = true` when the child is under 1 h old and no rules event exists yet; the parent app will say "You set up Maya's rules". |
| Device names (minor 4) | `rename_device(p_user uuid, p_label text)` for the owner (devices are not directly updatable); the kid app should ask "Name this device" on link. |
| Time taken per set (minor 9, rushing) | `award_quest` stores `duration_s` (now − token start) in `quest_log` and the `practice` event; the parent log will show "4 of 5 right · 2 min 10 s". |
| Daily play cap and carry-over (minor 14) | `settings.dailyPlayMaxMinutes` (15..300) and `settings.carryOverMaxMinutes` (0..120); `play_state` adds a `play_cap` block; the jar is trimmed to the carry-over at the family-local day change. |
| Holidays (minor 10) | `schedule.overrides: [{from: 'YYYY-MM-DD', to: 'YYYY-MM-DD', type: 'free'}]` (max 10), honoured by `play_state` and the kid app's offline copy. |
| Separate bedtime switch (minor 10) | Done client-side without a schema change: "bedtime only" is stored as `enabled: true` with play windows from wake to bedtime. A real `schedule.playHours` boolean would be cleaner. |
| Child device notices removal (M15) | Kid app: on realtime `children` DELETE (or `not_paired` from `kid_state`) show "This device isn't linked any more. Ask a grown-up for a new code." |
| Data export (M8) | Built client-side (Settings → "Download my data" reads the owner's rows). An `export_family()` RPC returning one JSON document would be faster and complete (activity older than the page size). |
| Demo-only builds (B1) | When the site has no backend, `/parent/#signup` should start an empty demo family (it does: `signUp` in `src/shared/demo/auth.ts` creates one) and `/kid/` without `?demo=1` should show "Link this device", not Maya (kid app). |
