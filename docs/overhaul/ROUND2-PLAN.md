# Round 2 fix plan and shared contract

Inputs: `critique/round-2/{engineering,parent,child,visual}.md` (scores 6.2 / 5.5 / 6.5 / 6.4).
Five builders work in parallel. Each owns a set of paths and touches nothing else.
New server behaviour is announced in `server_features()` so each app works before and after the migration.

## Ownership

| Builder | Owns | Must not touch |
|---|---|---|
| Backend | `supabase/**`, `src/shared/demo/**` (demo parity), `docs/overhaul/API.md` (add section 15) | `src/kid`, `src/parent`, `src/logic` |
| Kid | `src/kid/**` (TS + CSS) | other `src/*` |
| Content | `src/logic/**` (question banks, schedule.ts, shared fixtures) | `src/kid`, `src/parent` |
| Parent | `src/parent/**`, `src/shared/ui/**`, `src/landing*`, `index.html`, `public/privacy*` if present | `src/kid`, `src/logic`, `supabase` |
| Infra | `.github/**`, `vitest.config.*`, `playwright*.config.ts`, `tests/e2e/**` helpers and configs, `scripts/**`, `package.json` scripts | app source |

Shared files outside a builder's area: change only with a one-line note in the final report.
Dev servers: Backend 5201, Kid 5202, Content none, Parent 5203, Infra 5204. Stop your server when done.
Do not run the full e2e suite in parallel with others; run only your own specs. The lead runs the full gates at the end.

## Contract (feature flag in `server_features()` → behaviour)

1. `detail_by_role` — `activity_feed`, `today_overview` and any activity JSON omit per-question practice detail
   (`detail` field absent) for a `requests` member. No client change needed.
2. `requests_limits` — a `requests` member: `add_bonus` total ≤ 30 min per child per family day across all their calls
   (error code `bonus_limit`); `set_pause('off')` cannot lift a pause set by the owner (error code `not_allowed`).
3. `member_roles` — `create_invite(p_family, p_role)` requires a role (no default). Joining when already a member
   never changes the role (error `already_member`). New `set_member_role(p_family uuid, p_user uuid, p_role text)`
   (owner only). Removing a member logs an activity event `member_removed` (actor = owner, name of removed member)
   and revokes their open pairing codes.
4. `one_open_quest` — `start_quest` for a child voids any other open quest token of that child.
   `award_quest` on a voided token raises `quest_replaced`. (Fixes the two-tab answer key.)
5. `late_play_v2` — `spend_time(p_at)` accepts `p_at` up to 72 h back (still never in the future, never before the
   device was paired, batches idempotent). Rules (bedtime, play hours, play cap, carry-over) are judged at `p_at`
   in the family time zone, not at replay time; carry-over trim does not charge play that happened before the trim.
6. `jar_events` — `kid_state` returns `jar_events`: the last 20 jar changes made by grown-ups or rules since
   7 days ago: `{ id, kind: 'gift'|'undo'|'take_back'|'auto_answer'|'answer', minutes, actor_name, reason, note, at }`.
   `actor_name` is the grown-up's display name or `null` for rules. Requests also carry `answered_by_name`.
   Undo after Give is recorded as kind `undo` (child is told "Alex changed their mind: 10 minutes back").
7. `push` — Web Push for parents. Table `push_subscriptions` (user, endpoint, p256dh, auth, created_at; RLS own rows).
   RPCs `save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)` and `delete_push_subscription(p_endpoint text)`.
   Edge function `send-push` sends to every grown-up of the family (owner + members with answer rights) when a
   `time_request` is created; triggered from the database (pg_net) or called by the request RPC. VAPID private key is a
   function secret (never committed); public key is returned by `server_features()` as `vapid_public_key` and also
   set as repo variable `VITE_VAPID_PUBLIC_KEY`. Notification text: "Maya asks for 10 more minutes". Tapping opens
   `/kid-quest/parent/#today`. The service worker handles `push` and `notificationclick` (Infra owns sw build,
   Parent owns the opt-in UI).
8. Anonymous sign-ins: cloud rate limit lowered (≤ 30/hour/IP) and a daily cleanup of anonymous users never paired
   for 7 days (pg_cron if available on free tier; else document it).

Demo mode (`src/shared/demo/**`) implements 1–7 so the live `?demo=1` site shows the same behaviour (push: no-op
that reports `push` unsupported in demo).

## Kid-side duties (Kid builder)
- Handle `quest_replaced`: "This set was opened on another screen. Start a new one." Also a BroadcastChannel/
  localStorage lock so a second tab does not deal the same set.
- Show `jar_events` the child hasn't seen yet as a calm sheet/toast with the right name ("Grandma gave you 10 minutes",
  "Alex took 10 minutes back · Consequence"). Use `answered_by_name` on request results.
- Everything in `critique/round-2/child.md` and the child parts of `visual.md` that lives in `src/kid/**`.
- Lighthouse NO_FCP: no `input.focus()` on mount (engineering finding 2).

## Parent-side duties (Parent builder)
- Push opt-in (Settings + after first request + onboarding), Add to Home Screen guide, auto-answer step in onboarding
  with 5/10/15/No options, role change, QR code for linking, Today showing decisions/auto-answers while away,
  take-back with undo, privacy page rewrite, honest "about N minutes" setup claim, and everything in `parent.md` and the
  parent/landing/iPad parts of `visual.md`.

## Content duties (Content builder)
- Every content finding and all 30 quoted bad questions in `child.md` (N3, N5, N6, N7 and the list), plus
  `schedule.ts` holiday mirror (tomorrow-is-a-holiday, streak dots) with shared fixtures for holidays and play cap.
- Add regression tests that would have caught each class of bad question (longest-choice bias, constant answer,
  impossible distractors, doubled-letter misspellings, real-word misspellings, "1 tens" grammar).

## Infra duties (Infra builder)
- Vitest: hook/test timeouts that survive load; no flaky `backend.test.ts` `beforeAll`.
- E2E runs against the production build (`vite preview`) in CI; WebKit service-worker coverage.
- CI: integration job blocks deploy (or Pages waits for it); add Lighthouse and coverage jobs with realistic gates.
- SW: `push` and `notificationclick` handlers in the sw build.
- Coverage gate extended to `src/parent/lib/**` and `src/kid` pure modules (target ≥ 80 % there).
