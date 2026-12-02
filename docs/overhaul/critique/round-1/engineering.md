# Round 1: engineering and QA critique

Critic: staff engineer + adversarial QA. Scope: the whole repo at `5d14622` (clean tree), the deployed demo at https://reyaan123.github.io/kid-quest/, and the local Supabase stack. No app code was changed. Scratch scripts, traces and repro files live only in the session scratchpad.

**The tree moved while I was reviewing.** HEAD is now `1612598` ("production auth settings"), and another session has uncommitted edits (Inter fonts, `sw.js` cache `minutejar-v2`). Every finding below was measured on `5d14622`. Three things about the new state:
- `1612598` deletes `public/fonts/Atkinson*`, but `src/shared/ui/tokens.css:21,31,41` still loads them. The committed HTML preload and the SW precache did too. Those requests 404 and text falls back to system fonts. The SW `install` hides this because it skips missing files. The working-tree switch to Inter has not touched `tokens.css` yet.
- `supabase/config.jsonc` now requires 8-character passwords. The demo still accepts 6 (`src/shared/demo/auth.ts:134`), and the sign-up form has no length hint. A password the demo allows will be refused in production.
- New `site_url` / redirect URLs point at `https://reyaan123.github.io/...`. See finding 15 before putting real accounts on that origin.

**Verdict: 6 / 10.** The database layer is genuinely strong. Grants, RLS and SECURITY DEFINER hygiene held up, and so did every race I tried. HTML escaping is clean everywhere I attacked it. But two of the eight gates are red. Any signed-up user can pin a database connection with one request. A kid device can get stuck showing "Offline" forever. The headline approval flow shows a stale "jar empty" screen. The curated video library silently doesn't exist. And CI enforces none of the "hardest benchmarks". "No bugs" is not where this is.

---

## 1. Scoreboard

`node scripts/bench/run.mjs --keep-going` (full log in the scratchpad), plus the extra measurements I ran.

| Gate | Result | Numbers |
|---|---|---|
| build (tsc + vite) | PASS | 20.2 s, 2411 modules |
| unit tests | PASS | 579 tests / 29 files, 21.0 s |
| edge-function tests | PASS | 29 tests, 5.1 s |
| db tests (pgTAP) | PASS | 562 assertions / 7 files, 8.2 s |
| e2e flows | PASS | 8 / 8 (4 flows × iPhone WebKit + desktop Chromium), 77.8 s. WebKit core flow 55.0 s, desktop 30.2 s |
| accessibility (axe) | **FAIL** | desktop PASS (0 findings, 66 s). iPhone WebKit **timed out at 120 s** after 13 of 16 screens. The last 3 screens were never scanned and the blocking assertion never ran (finding 4) |
| Lighthouse (mobile, median of 3) | PASS | `/` 100/100/100/91, `/kid/` **95**/100/100/91 (performance exactly at the threshold), `/parent/` 100/100/100/91 (perf / a11y / best practices / SEO) |
| bundle budget (≤150 KB gz) | **FAIL** | `/kid/` **168.3 KB** (155.1 JS + 13.2 CSS), `/parent/` **157.2 KB** (143.5 + 13.7), `/` 23.0, `/styleguide/` 41.8 |
| **OVERALL** | **FAIL** | 2 of 8 gates red |

Not gated, but measured:

| Check | Result |
|---|---|
| Line coverage, all of `src` (question banks and tests excluded) | **47.9 %**: kid 25.5 %, parent 18.5 %, demo 92.0 %, ui 88.3 %, logic 99.4 %. The configured 80 % gate covers only `src/logic/**` + `backend.ts`, and the bench does not run it |
| Source files over 400 lines | 1 (`src/shared/demo/query.ts`, 421) |
| Functions over 50 lines | **39**. Largest: `mountChildVideos` 153, `mountFunShell` 135, `mountChildRules` 133, `createDemoAuth` 131, `mountAddLesson` 130, `runSet` 109, `mountStepTwo` 104, `createDemoStore` 101 |
| Secrets in tracked files and all 7 commits | none (only fake passwords in unit tests; `.env.local` is ignored) |
| XSS (hostile nickname, video title, lesson text, class name, activity titles) | 0 injected nodes, 0 handler executions across 13 parent routes, sheets and toasts, and the kid home, play hub, player and lesson |
| Listener and timer leaks | none: 66 parent route changes and 6 kid play cycles leave listener and interval counts flat |
| Double submits | guarded: approve ×3 gives 1 decision, pair ×3 gives 1 anonymous user and 1 device, ask ×3 gives 1 request |

---

## 2. Findings

Severity: **critical** = security hole or data loss; **high** = a bug users or operators will hit, or a red gate; **medium** = a real defect with a narrower trigger; **low** = hardening or code quality. Each item says whether I reproduced it. "DB sub-review" and "parity sub-review" mean a delegated reviewer ran the repro (psql or vitest, inside `BEGIN … ROLLBACK`) and I checked its report. I re-ran finding 1 myself.

No **critical** finding. There is no RLS bypass, no cross-family read, no escalation from device to grown-up, and no XSS.

### 1. HIGH · backend / DoS: one call pins a database connection for the full statement timeout
- **Repro (I ran it through the public REST API as a normal parent):** `supabase.rpc('weekly_summary', { p_child: <own child>, p_week_start: '-infinity' })` returned `57014 canceling statement due to statement timeout` after **8 230 ms**. A normal week returns in 157 ms. In psql with `statement_timeout=3s`, the context is `PL/pgSQL function streak_days_at(uuid,date) … at assignment`.
- **Observed vs expected:** expected `invalid_input` in about 1 ms. Instead each call burns a backend for 8 s (`authenticated` has `statement_timeout=8s`). Sign-up is free, so a handful of parallel calls can exhaust the PostgREST pool and take the app down for every family on the project.
- **Root cause:**
  - `supabase/migrations/20261203000000_family.sql:1306`: `extract(isodow from '-infinity')` is NULL, so `<> 1` is NULL and the guard passes.
  - `:458-486` `streak_days_at`: `v_d - 1` stays `-infinity` and the `exit when` test is NULL, so the loop never ends.
- **Fix (new migration):**
  ```sql
  -- weekly_summary
  if p_week_start is null or p_week_start not between date '2000-01-03' and date '2100-01-01'
     or extract(isodow from p_week_start) <> 1 then raise exception 'invalid_input' using errcode = 'P0001'; end if;
  -- streak_days_at, first line of the body (defence in depth)
  if p_day is null or p_day not between date '1900-01-01' and date '2200-01-01' then return 0; end if;
  ```
  Also bound `p_day` in `activity_feed` the same way.

### 2. HIGH · kid sync: a device whose session is gone shows "Offline" forever, and practice never adds minutes
- **Repro (production build via `vite preview`, paired device "Theo"):**
  1. Remove `kidquest.auth.kid` from localStorage. Real-world equivalents: the refresh token is revoked or expired, an anonymous-user cleanup runs, or supabase-js signs out after a failed refresh. In all of these the device record survives.
  2. Reload.
- **Observed:** the banner reads "Offline. Minutes can only be added when you're online." for good, on a working network. `POST /rest/v1/rpc/kid_state` returns **401**. Practice runs as "practice only", requests say "couldn't send", and nothing offers a re-link.
- **Expected:** detect the lost session, try a refresh, and otherwise show "This device needs to be linked again" with the link screen.
- **Root cause:**
  - `src/shared/backend.ts:271-276`: `failure()` throws away the HTTP status and PostgREST code, so a 401 / `42501` / `PGRST301` becomes an uncoded string.
  - `src/kid/syncCore.ts:36-43,162-170`: every uncoded error counts as a transport failure, so `fail()` sets `net.online = false`. The `not_paired` path never fires, because the server can't tell an anonymous caller which device it was.
- **Fix:**
  - In `attempt()`, keep `error.code` and the status. Map `42501`, `PGRST301`, `PGRST302`, 401 and the GoTrue `refresh_token_not_found` / `session_not_found` errors to `code: 'auth'`.
  - Add `'auth'` to `KID_CODES`.
  - In `createCore().fail()`: on `'auth'`, call `supabase().auth.refreshSession()` once. If that fails or there is no session, call `deps.onUnpaired?.()` with a "link again" notice. A kid RPC can only return 42501 when the caller is `anon`, so this mapping is safe.

### 3. HIGH · build / performance: the budget gate fails because both backends ship in every page
- **Repro:** `npm run build && npm run budget` → `/kid/` 168.3 KB, `/parent/` 157.2 KB. The shared chunk `assets/youtube-*.js` is 91.1 KB gz. It is misnamed and actually holds supabase-js plus the demo adapter. Measured on their own (esbuild + gzip -9): supabase-js **58.4 KB**, the demo adapter **19.7 KB**.
- **Observed vs expected:**
  - The GitHub Pages build (demo only) downloads and parses 58 KB of supabase-js it can never use.
  - A live build ships the 20 KB demo.
  - The kid boot also preloads `assets/lessons-*.js` (24.8 KB gz, the teacher question generator) so it can call one sanitizer.
- **Root cause:**
  - `src/shared/backend.ts:5,7` statically imports `createClient` and `./demo`.
  - `src/kid/state.ts:5` imports `sanitizeLessons` from `src/logic/lessons.ts`, which also holds the generator and the name lists.
- **Fix:**
  - Add `export async function initBackend()` that does `await import('./demo')` or `await import('@supabase/supabase-js')` once, and sets the module-level client. Await it in both `main.ts` boots before mounting, so `supabase()` stays synchronous.
  - Move `sanitizeLessons` (and `sanitizeQuestion`) into `src/logic/lessonSanitize.ts`.
  - Expected result: `/kid/` about 124 KB live / 85 KB demo, `/parent/` about 137 / 99, so both pass with headroom.

### 4. HIGH · test harness: the axe gate fails on time, not on accessibility, and a timeout hides real results
- **Repro:** the bench's a11y gate. In `trace.zip` the first navigation starts at 10.0 s and the pause click at 116.2 s. The kid shows "paused" 0.2 s later, so realtime is fine. The test then dies at 120.3 s inside `kidTab('Play')`. The screens "student play (paused)", "parent today (paused)" and "student list (with student)" are never scanned.
- **Why it's flaky:** the whole tour is one test with a 120 s budget (`playwright.config.ts:22`). The desktop run needs 66 s; WebKit on this machine needs about 120 s. That time comes from 16 scans with a fixed 700 ms settle each, five 3.2 s answer pauses, sign-up, pairing, the PIN pad, and `eventually()` waits that can add 15 s each. Two workers share the CPU, so it passes or fails on load.
- **Worse:** violations are asserted only after the `try/finally` (`tests/e2e/a11y.spec.ts:112-125`). A serious violation found before a timeout is reported as "Test timeout", never as an accessibility failure.
- **Fix:**
  - Split the tour into 3 tests (public and parent screens, kid screens, paused states), sharing one paired setup via `test.describe.configure({ mode: 'serial' })`.
  - Use `expect.soft()` per screen inside `scan()`.
  - Use `test.slow()` for `iphone-webkit`.
  - Replace the fixed `waitForTimeout(700)` with waiting for `document.getAnimations().length === 0`.

### 5. HIGH · kid app: after "Critic gave you 10 minutes" → "Keep playing", the Play hub still says "Your jar is empty"
- **Repro (local backend, both apps in the browser):**
  1. Kid with an empty jar → Play → Ask for more time → 10 min, "To finish my video" → Send.
  2. Parent → Give 10 min.
  3. The kid sheet shows "Critic said yes · 10 minutes" → tap "Keep playing".
- **Observed:** the hub still shows `0:00 · Your jar is empty · Ask for more time`, tiles locked, tab "Play · 0 min", for **14.1 s** in my run (up to 30 s). The cache already held `balance_seconds: 600`.
- **Expected:** the hub unlocks the moment the sheet closes (K8.3, P4.3 "within 3 s"). A child who taps "Ask" again in this state gets `not_now`.
- **Root cause:**
  - `src/kid/main.ts:125`: `rerender()` returns early while any `.sheet-layer` exists.
  - `src/kid/askTime.ts:152`: the sheet's `onClose` only stops the watcher.
  - Nothing re-renders until the 30 s schedule tick (`main.ts:134`). The same pattern leaves the hub stale after a pause or a rules change that arrives while any sheet is open.
- **Fix:**
  - In `src/shared/ui/sheet.ts`, when the last sheet closes, run `document.dispatchEvent(new Event('sheet:closed'))`.
  - In `createApp()`, `document.addEventListener('sheet:closed', rerender)` (remove it in `dispose()`). The signature check keeps this cheap.
  - Add the demo two-page e2e test from section 3, item 1, which would have caught this.

### 6. HIGH · content / build integrity: the curated video library does not exist, and the build cannot notice
- **Repro:**
  - `ls src/logic/videoLibrary.ts scripts/verify-videos.mjs`: neither exists.
  - Every new child gets `STARTER_VIDEOS` (Baby Shark, Wheels on the Bus, …), which PRODUCT section 11 explicitly cut as off-brand for ages 6–10.
  - The parent "Library" segment is empty. Both the parent and child critics saw the symptom.
- **Root cause:** `src/parent/lib/videos.ts:20` loads the library with `import.meta.glob('../../logic/videoLibrary.ts', { eager: true })` and falls back to `[]` → `STARTER_VIDEOS` (`:30`). A missing module therefore compiles, type-checks and passes every gate.
- **Fix:**
  - Ship `src/logic/videoLibrary.ts` (≥36 entries, 6 per category) and `scripts/verify-videos.mjs` (oEmbed, exit 1 on non-200), run as `npm run verify:videos` in CI.
  - Replace the glob with `import { LIBRARY } from '../../logic/videoLibrary'`.
  - Add a unit test: `LIBRARY.length >= 36`, every category has ≥6 entries, and `defaultVideos(band)` never returns a starter id.

### 7. HIGH · CI / process: none of the "hardest benchmarks" gate a deploy
- **Repro:** `.github/workflows/pages.yml:30-35` runs only `npm test` and `npm run build`, then deploys. Today's red budget and axe gates would ship. pgTAP, e2e, Lighthouse, budget and coverage never run in CI.
- **Fix:**
  - Add a `bench` job: `npx supabase start`; `npx playwright install --with-deps webkit chromium`; `npm run build`; `npm run bench`; `npx vitest run --coverage`. Make `deploy` depend on `[build, bench]`.
  - Make the coverage scope honest (finding 18).

### 8. MEDIUM · service worker: the first launch offline can be a white screen
- **Repro (`vite preview` of the production build, first visit, then reading `caches`):** `minutejar-v1` holds the HTML shells, icons, fonts and the practice/quiz chunks. It does **not** hold the entry bundles (`kid-*.js`, `theme-*.js`, the shared chunk, `sound`, `nav`, `lessons`, both CSS files). They load before the worker controls the page and are cached only on the *second* online launch.
- **Observed vs expected:** K10.1 says the app opens and works from cache with no network. A device linked and then reopened offline depends on the browser HTTP cache (GitHub Pages sends `max-age=600`). After that expires, the shell loads and its scripts fail. This is inferred for iOS; Chrome's memory cache masked it in my reload test.
- **Root cause:** `public/sw.js:6-7`: the precache list is hand-written and can't know the hashed names.
- **Fix:**
  - In `vite.config.ts`, add a `generateBundle` hook that writes `precache.json` (all emitted js/css plus the HTML).
  - In the worker's `install`, fetch `precache.json` and `cache.addAll()` it.
  - Name the cache per build (`minutejar-<build id>`).

### 9. MEDIUM · service worker / iOS: no update path, no network timeout, and a cache that grows forever
- **Observed (code-read):**
  - (a) No `registration.update()`, `controllerchange` or version check. `APP_VERSION = '2.0'` is hard-coded (`src/kid/grownup.ts:16`). A kid PWA kept open in Guided Access never navigates, so it runs old code against a migrated database indefinitely.
  - (b) Navigations are network-first with no timeout (`public/sw.js:37-52`). On "lie-fi" the kid stares at a blank screen until the OS gives up (tens of seconds) before falling back to cache.
  - (c) The cache name is constant (`:5`) and `activate` (`:19-26`) never prunes. Every deploy's hashed assets accumulate.
  - Bad-SW brick risk is low: the worker is network-first, only caches `ok` responses, and a fixed `sw.js` replaces it on the next online navigation.
- **Fix:**
  - Race navigations: `Promise.race([fetch(req), timeout(3000)])`, then the cache.
  - Per-build cache name, and delete old caches in `activate` (with finding 8).
  - Generate `version.json` at build. Fetch it `no-store` on focus and hourly. When it differs, reload at the next Learn-screen idle, never mid-video or mid-set.

### 10. MEDIUM · parent PWA: no service worker, no manifest, no apple-touch-icon
- **Repro:** a fresh context on `/parent/` (production build): `navigator.serviceWorker.getRegistration()` is `null`, `caches.keys()` is `[]`, and there is no `<link rel=manifest>` or `apple-touch-icon` (also visible in `parent/index.html`). Only `src/kid/main.ts:240-245` registers the worker, and a parent's phone never opens the kid app.
- **Observed vs expected:**
  - An offline cold launch of "MJ Parents" from the Home Screen fails. The specified "Offline · as of {time}" Today state (PRODUCT 6.1) is only reachable if the page was already open.
  - The iOS icon is a screenshot.
  - PRODUCT 16.2 asks for separate kid/parent manifests.
- **Fix:**
  - Register the same worker from `src/parent/main.ts`.
  - Add `parent/manifest.webmanifest` (`start_url ./`, `scope ./`) and `kid/manifest.webmanifest`.
  - Add a per-app `apple-touch-icon.png`.

### 11. MEDIUM · demo (the public site): two tabs lose each other's writes
- **Repro (real Chrome, two tabs of the deployed origin in one context):**
  - Two tabs doing synchronous read-modify-write on one localStorage key for 2.5 s: tab A 242 276 increments, tab B 223 429, final value **242 276**. Every one of B's writes was lost.
  - A BroadcastChannel message arrives **before** the matching localStorage write is visible in the other tab: in 199 of 200 trials; lag p50 14.8 ms, max 18.9 ms over 60 timed trials.
  - The parity sub-review modelled the app-level consequence: a parent approval overwritten by the kid tab's stale `spend_time` write left the request `pending` and the 10 minutes gone.
- **Why it's likelier than it looks:** every demo RPC rewrites the whole ~67 KB document, even reads (`kid_state` touches `last_seen`, `today_overview` expires requests). The kid tab writes on every flush, refresh and realtime pull.
- **Root cause:** `src/shared/demo/store.ts:234` `transact` = `load()` → `fn` → `save()`, atomic only within one tab.
- **Fix:**
  - Make `transact` async under `navigator.locks.request('minutejar-doc', …)`. The supabase-js API surface is already async.
  - Add a `rev` counter, and re-apply `fn` if `rev` changed between load and save.
  - Make read-only RPCs not write unless they actually changed something.

### 12. MEDIUM · backend / DoS amplification and hot-path scans (DB sub-review)
- **No cap on children per owner.** 2 000 children make `today_overview` take 2.4 s and return 1.7 MB; about 7 000 hit the timeout (`family.sql:185, 1217`).
- **`consume_rate` accepts any bucket name.** 2 000 distinct buckets inserted 2 000 rows (`hardening.sql:418`).
- **Unindexed cleanups on hot paths:** `start_quest` deletes from `quest_tokens` (`family.sql:717`) and pairing deletes from `pair_attempts` (`init.sql:409`). Each is a sequential scan across **all tenants**: 118.6 ms at 200k tokens, 48.9 ms at 100k attempts.
- **Unindexed foreign keys:** `spend_batches.child_id`, `quest_tokens.lesson_id`, `quest_log.lesson_id`, `time_requests.decided_by`, …
- **Streak recompute:** `kid_state` / `award_quest` recompute a 400-day streak each call (209 ms with 120k passed sets).
- **No rate limit on `kid_state` or `spend_time`.** Each new batch id writes three tables and fires realtime.
- **Fix:**
  - A `children_cap` trigger (12 per owner, `too_many_children`).
  - A bucket allow-list in `consume_rate`.
  - `create index … quest_tokens(expires_at)`, `pair_attempts(at)`, `rate_events(at)`, `spend_batches(child_id)`, and a partial index `quest_log(child_id, created_at) where passed`.
  - Move cleanups to `pg_cron`.
  - A per-device bucket on `kid_state` and `spend_time`.

### 13. MEDIUM · economy integrity: the server trusts the client's score (DB sub-review)
- **Repro:** a paired device calls `start_quest('math')`, waits out the 3 s/question floor, then `award_quest(token, 5)` with no answers at all → `passed:true, seconds_awarded:600`.
- **Impact:** a kid (or older sibling) with devtools can mint the whole daily cap, every day. The cap bounds it, and `p_detail` is only checked for self-consistency. This contradicts ARCHITECTURE principle 2 ("server is the authority").
- **Fix:**
  - Either store the set's answer key or a seed in `quest_tokens` and grade `p_detail` server-side,
  - or state the threat model in PRODUCT/ARCHITECTURE and show parents per-question timing so scripted sets stand out.

### 14. MEDIUM · observability: errors are swallowed and nothing is reported
- **Observed:**
  - 95 `catch` blocks in non-test source, many empty or `() => undefined`.
  - No `unhandledrejection` or `error` handler anywhere.
  - No client error log.
  - Finding 2 is exactly the kind of failure that would sit invisible in the field.
- **Fix:**
  - Keep a ring buffer of the last 50 errors in localStorage with a "Copy diagnostics" button in the kid grown-up sheet and in parent Settings.
  - Optionally add a rate-limited `client_errors` RPC (first-party, so it fits the no-third-party policy).
  - Replace empty catches with `report(err, context)`.

### 15. MEDIUM · deployment security: auth tokens on a shared `github.io` origin
- **Observed:**
  - Both apps keep their Supabase sessions in localStorage (`kidquest.auth.grownup`, `kidquest.auth.kid`).
  - ARCHITECTURE plans production on `https://reyaan123.github.io`. Every other Pages project of that account shares that origin, and can therefore read the parent's refresh token, which is a full takeover of the family.
  - `kid-quest` is the only Pages repo today (`gh api users/reyaan123/repos`), so the risk is latent.
- **Fix:** before going live, put the apps on their own origin: a custom domain, or a dedicated `<name>.github.io` user/org site with nothing else on it. Document this in README and ARCHITECTURE.

### 16. MEDIUM · demo robustness: half-valid documents and silent write failures (parity sub-review)
- **Weak shape check:** `isDoc` (`src/shared/demo/store.ts:164-196`) checks only `v`, `tables` and `users`. A v1 document missing `tables.quest_tokens` makes every `start_quest` fail with `XX000 Cannot read properties of undefined` forever, with no reseed.
- **Silent write failure:** `save()` swallows `QuotaExceededError`, and `transact` still broadcasts success. In the repro, `start_quest` returned a `quest_id` that was never stored, so `award_quest` answered `invalid_quest`.
- **Shared quota:** localStorage quota is shared by every `*.github.io/<user>` page.
- **Fix:**
  - Merge missing tables and `seq` keys from `createSeed()` on load.
  - `save()` throws `DbError('53100')`.
  - Show a "demo storage unavailable" strip when falling back to memory.
  - Prune `quest_log.detail` and old events independently of `award_quest`.

### 17. MEDIUM · test strategy: E2E misses the product's core loop
- **Observed:** PRODUCT section 17 "Done" requires Playwright E2E for P4/K8 (time requests, demo mode, two pages). None exists. Grep `tests/e2e`: no request, video, offline, demo, rules, words, onboarding-resume or delete-account flow. Findings 2, 5, 8 and 11 are all in that gap.
- **Fix:** the tests in section 3.

### 18. MEDIUM · test strategy: the 80 % coverage claim measures a curated slice
- **Observed:** `vite.config.ts` measures only `src/logic/**` and `src/shared/backend.ts`. The real totals are kid 25.5 % and parent 18.5 %. The bug-prone glue sits at **0 %**: `kid/main.ts`, `funShell.ts`, `askTime.ts`, `practice.ts`, `player.ts`, `pairedRuntime.ts`. The bench never runs coverage.
- **Fix:**
  - Extract the router and gate from `kid/main.ts` and the hold/spend state machine from `funShell.ts` into pure modules, and unit-test them (happy-dom is already set up).
  - Widen `coverage.include` to `src/kid/**` and `src/parent/**` with honest thresholds (start at 60 %, ratchet up).
  - Add `npm run coverage` to the bench.

### 19. LOW · ledger accuracy: given minutes are over-reported when the jar clamps at 24 h (DB sub-review)
- **Repro:** balance 86 000 → `add_bonus(child, 120)` gives balance 86 400, but the event logs `{minutes:120}`. Approving 60 minutes at a balance of 86 300 logs `minutes_granted:60`.
- **Impact:** `bonus_today_seconds` and the weekly `given_s` count minutes the child never got.
- **Root cause:** `family.sql:941-943, 1043, 1056`.
- **Fix:** log `round((new - old) / 60)`, or raise `jar_full`.

### 20. LOW · privacy: devices can read parent identifiers (DB sub-review)
- **Repro:** as a device, `select decided_by from time_requests` and `select owner_id from children` both return the parent's uuid. Realtime payloads carry all columns.
- **Fix:** column-level `grant select (…)` on both tables for `authenticated`, excluding `decided_by` and `owner_id`. Give parents those fields via RPC or a view.

### 21. LOW · validation: time zones the client can't use are accepted (DB sub-review)
- **Repro:** `update profiles set timezone = 'posix/America/New_York'` succeeds (so do `'Factory'` and `'EST'`). `new Intl.DateTimeFormat('en', { timeZone: 'posix/America/New_York' })` then throws `RangeError`. `src/parent/lib/format.ts:44` has no guard, and the kid app silently falls back to UTC.
- **Fix:** in `profiles_validate_tz`, reject names matching `^(posix|right)/` and `Factory`. Wrap `format.ts` in a try/catch that falls back to UTC.

### 22. LOW · audit trail: re-pairing moves a device with no record for the old family (DB sub-review)
- **Repro:** device D1 (Maya, family A) calls `pair_device(<family B code>)`. D1 now belongs to family B. B gets `device_linked`; A gets nothing.
- **Root cause:** `family.sql:571` upserts instead of deleting first.
- **Fix:** `delete from devices where user_id = uid` before inserting, so the `device_unlinked` trigger fires for A.

### 23. LOW · audit and validator drift between demo and SQL (parity sub-review)
- **Rules-diff truncation:** the demo measures JSON text bytes (`src/shared/demo/rules.ts:228,240`); SQL measures `pg_column_size` (`family.sql:261`). A save of about 14+ changes is truncated in production but not in demo.
- **Validators:** they differ on code-point vs UTF-16 length, `btrim` vs `trim`, and JSON spacing (`rules.ts:77-103`, `policies.ts:49`). `isValidTimeZone` (`time.ts:42`) accepts `+05:30` and `america/new_york`; Postgres rejects both.
- **Top-3 video tie-break:** depends on collation (`readModels.ts:163` vs `family.sql:1349`).
- **SQL silently drops changes** (`cap_changes` trims at 1200 B while the column allows 1500), and unknown `settings` keys are accepted.
- **Fix:**
  - Port `jsonbSize()` from the parity scratch test into `rules.ts`.
  - Count code points.
  - Check zones against `Intl.supportedValuesOf('timeZone')`.
  - `order by v.ref collate "C"` in SQL.
  - Add a `changed_keys` list next to the trimmed diff.
  - Make `valid_settings` reject unknown keys.

### 24. LOW · schedule semantics (DB sub-review, code-read)
- `wake` 09:30 with a free-day `playFrom` of 08:00 makes 08:30 a *bedtime* block (practice off). `valid_schedule` should require `wake <= playFrom`.
- `award_quest` does not re-check bedtime, so a set started at 19:59 can pay out up to 3 h later.
- Event retention runs only inside `award_quest`.
- **Fix:** add those checks, and move retention to a scheduled job.

### 25. LOW · kid app: cancelling at the same moment as an approval shows "cancelled" (code-read)
- **Root cause:** `src/kid/sync.ts:157-169` marks the request `cancelled` locally whenever the RPC fails with any coded error. If the parent approved a moment earlier, the server answers `not_found` and grants 10 minutes, while the child sees "You cancelled this ask" and never the approval.
- **Fix:** on `not_found`, `pull()` and show the real `last_request` outcome.

### 26. LOW · iOS specifics (inferred, cannot be run here)
- **YouTube autoplay:** the player is created after the IFrame API script loads (`src/kid/player.ts:75-99`), outside the tap's user activation. On iOS, `autoplay:1` and `playVideo()` then don't start playback, so the child taps twice. Fix: preload the API on the Play hub (still after a gesture), or accept the second tap with "Tap ▶ to start" copy.
- **No `navigator.storage.persist()`:** storage is best-effort on Android and desktop. Fix: request it after pairing.
- **Offline clock bypass:** offline, the device clock (`Date.now()` + the last offset) drives bedtime. Changing the clock bypasses it for offline games. Fix: derive offline time from `performance.now()` since the last sync, capped.
- **Two devices on one child can overspend:** each reconciles only its own unsent spend, and the server floors the jar at 0. Fix: document it, or have each device reserve time with a short lease.

### 27. LOW · production CSP ships dev endpoints and a wildcard
- **Observed:** `kid/index.html:5` and `parent/index.html:5` allow `http://127.0.0.1:54321`, `ws://127.0.0.1:54321`, `localhost:54321` and `https://*.supabase.co` / `wss://*.supabase.co` in the deployed build. Any Supabase project can receive data.
- **Fix:** template `connect-src` from `VITE_SUPABASE_URL` at build time (a `transformIndexHtml` hook), and drop the local hosts in production.

### 28. LOW · unsaved rules are lost on reload or tab close
- **Observed:** the in-app guard works (verified: with dirty rules, `history.back()` shows "Discard changes?" and restores the hash). There is no `beforeunload` while the form is dirty.
- **Fix:** `scope.listen(window, 'beforeunload', e => dirty && e.preventDefault())`.

### 29. LOW · code quality
- **Function size:** 39 functions over 50 lines (list in section 1). Screen mount functions mix fetching, rendering and binding (`mountChildVideos` 153 lines).
- **Speculative duck typing:** `src/parent/app/boot.ts:11-17` parses `demoInfo()` with `value.demo ?? value.on ?? value.active ?? true`, although the type is known.
- **Missing contract layer:** the spec's `src/shared/contracts.ts` / `src/shared/api/*` were never created. RPC names are bare strings in both apps, and each app maps snake_case its own way (`src/parent/lib/mappers.ts`, `src/kid/state.ts`), which is where drift will appear.
- **Substring code matching:** `codeOf()` (`backend.ts:82-86`) matches codes by `includes`, so any message containing `not_found` counts as that code.
- **Fix:** split the mount functions (data / view / bind), add `contracts.ts` with typed `rpc<'kid_state'>` overloads, and match `error.message === code` for P0001 only.

### 30. LOW · demo "Reset" wipes immediately
- **Repro:** one tap on "Reset" in the demo strip reseeded the document and reloaded both tabs. There is no confirmation and no undo.
- **Fix:** add a confirm sheet.

### Verified OK (so the next round doesn't redo it)

**Escaping.** I planted payloads in the nickname (`<svg onload=alert()>`), a video title, lesson text, a class name and 50 activity titles (`<img src=x onerror=…>`). Across 13 parent routes, the pause sheet, toasts, and the kid home, play hub, player and lesson, there were 0 nodes with `on*` attributes, 0 `alert` calls and no `__xss`.

**Double submits and concurrent use (all verified):**
- Approve ×3 → balance +600 once, decisions 5 → 6.
- Pair ×3 → 1 anonymous user, 1 device, 0 failed attempts.
- Ask ×3 → 1 `time_requests` row.
- Two parent tabs: the card disappears from the other tab.
- Unlink mid-game (demo): the kid reaches the link screen within about 2 s.
- Pause mid-game (live): "Play is paused" shows and spending stops.
- Spend accounting: 43 s played, server balance 600 → 557, play event 43 s.

**Layout and leaks.**
- No horizontal overflow at 390 px with a 20×"W" nickname and a 100-character unbroken title.
- No `100vh`; 10 `dvh`/`svh` and 4 safe-area uses.
- No listener or interval growth over 66 parent route changes and 6 kid play cycles.
- WebAudio resumes on every gesture, which also covers the iOS `interrupted` state.

**Database (DB sub-review).**
- All 69 functions pin `search_path`. `anon` has no EXECUTE. Every internal helper is revoked from `authenticated`.
- Cross-family reads return 0 rows. Column grants block writes to the jar and ledger.
- Races are safe: concurrent decide (1 grant), award replay (1 row), the cap race (exactly the cap), the same spend batch (1 deduction), concurrent `request_time` (1 pending).
- `delete-account`: auth, CORS and the rate limit are correct (code-read).

**Demo parity (parity sub-review), 0 differences on:**
- `play_state` (700 random cases, 8 zones, DST)
- `set_pause('tomorrow')` (400 cases)
- streak (104 probes)
- all read models (30 random datasets × 5 zones)
- reward and cap math, `too_fast` and expiry boundaries, rate-limit windows, the request flow and spend merging

**Secrets.** None in the 305 tracked files or the history.

---

## 3. Test gaps: what to add

Each test is named after the finding it would have caught.

1. **E2E P4/K8, demo, two pages (required by PRODUCT section 17).**
   - Kid page asks for 10 min. The parent page approves. Assert the kid sheet shows "gave you 10 minutes".
   - Then click "Keep playing" and assert within **1 s** that the Play hub shows `10:00` and unlocked tiles (finding 5).
   - Variants: deny, expiry (use `page.clock.fastForward('10:01')`), kid cancels, and the daily limit on the 6th ask.
2. **E2E auth loss (finding 2).** On a paired kid: `localStorage.removeItem('kidquest.auth.kid')`, reload, and expect the link screen with a notice, not the offline banner. Unit test: `syncCore` classifies a 401 / `42501` / `PGRST301` result as `auth`, not retryable.
3. **pgTAP bounds (findings 1, 24).**
   - `weekly_summary(c, '-infinity')`, `'infinity'`, `'0001-01-01'` and `'9999-12-27'` raise `invalid_input` within the statement.
   - `streak_days_at(c, '-infinity') = 0`.
   - `activity_feed(c, '-infinity')` returns `[]` quickly.
   - Wrap each in `set local statement_timeout = '500ms'`.
4. **Library contract (finding 6).** Unit test: `LIBRARY.length >= 36`, 6 per category, every band is served, and `defaultVideos(1|2|3)` contains no starter id. CI: `npm run verify:videos`.
5. **Bundle composition (finding 3).** After `vite build` without env vars, assert no file in `/kid/`'s static closure contains `GoTrueClient`. With env vars, assert none contains `minutejar.demo`. Keep the 150 KB budget.
6. **Service worker (findings 8–10).** Against `vite preview`:
   - First visit, then `context.setOffline(true)`, then a fresh page in the same context: the kid home renders.
   - Rebuild with a changed `version.json`: an open client reloads at the next idle.
   - `/parent/` has a registration and a manifest.
7. **Offline loop (K10).**
   - Offline set → "practice only" result → online: no `award_quest` call.
   - Online set with the award response delayed past 4 s → "saved, will sync" → the jar fills after the replay.
   - Queued award older than 3 h → `quest_expired` copy.
8. **Video player (K6), with a fake `iframe_api` via `page.route`.**
   - No YouTube request before the first tap.
   - The chip counts down only in state PLAYING and only while the page is visible.
   - At 0 the "Your jar is empty" sheet shows and `pauseVideo` was called.
   - The embed-blocked error spends nothing.
9. **Time zone and clock (S2, K9).** Playwright `timezoneId: 'America/Los_Angeles'` + `page.clock`:
   - before-window, after-window and bedtime screens for the demo's Theo;
   - the cap resets at local midnight, not UTC;
   - DST weekends.
10. **Two parent tabs and a race (P4.6).** Both tabs click within 50 ms. One shows "Gave Maya 10 minutes"; the other shows "already answered" and no second grant.
11. **Unlink during play, live backend.** Measure it; expect ≤30 s (the kid doesn't subscribe to `devices` DELETE). Either subscribe, or document the bound.
12. **Demo concurrency (finding 11).** Two pages in one context hammer `add_bonus` and `spend_time` for 10 s. Assert the final balance equals the arithmetic sum.
13. **Kid router unit tests (findings 5, 18).** Extract `gate`/`rerender` and test: a store change while a sheet is open re-renders when the sheet closes, and bedtime always wins.
14. **Load (finding 12).** pgTAP or a script: 12 children × 120 days of events. Assert `today_overview` < 300 ms and `kid_state` < 100 ms with 120k `quest_log` rows, and the `children_cap` refusal.
15. **Ledger (findings 19, 22).** `add_bonus`/`decide_request` at the 86 400 clamp log the minutes actually added. Re-pairing logs `device_unlinked` for the old family. `posix/…` time zones are rejected.
16. **a11y depth.** Parent dark mode, 200 % text zoom (`page.addStyleTag('html{font-size:200%}')` plus a zoom check of `scrollWidth`), and a keyboard-only pass of request approval and the PIN pad.

---

## 4. Top 5 fixes, in order

1. **One hardening migration (findings 1, 12).** Bound dates in `weekly_summary`, `streak_days_at` and `activity_feed`; add the children cap, the `consume_rate` allow-list and the cleanup/FK indexes; rate-limit `kid_state` and `spend_time`.
2. **Make lost sessions recoverable and visible (findings 2, 14).** Map 401/42501 to `auth` → refresh, else re-link. Add an error ring buffer with "Copy diagnostics".
3. **Fix the approval moment (finding 5) and lock it with the P4/K8 two-page e2e test** (section 3, item 1). Fix the demo store lock while there (finding 11).
4. **Make the gates real (findings 3, 4, 7, 18).**
   - Lazy-load supabase-js and the demo, and split `sanitizeLessons`, so the budget passes.
   - Split the axe tour with soft per-screen asserts.
   - Run the whole bench plus coverage in CI before `deploy`.
5. **Ship what the spec promised for the device itself (findings 6, 8–10).** The curated library with a failing test instead of the silent glob, a build-time precache with an update path and a navigation timeout, and the parent's worker, manifest and icon.
