# Round 2: engineering and QA critique

**Critic:** staff engineer and adversarial QA.

**Scope:** HEAD `edd38fa` on `wip/round1-fixes`, the same commit as `main`. Most attention went to `b22716c` (backend family layer 2) and `edd38fa` (family layer 2 in both apps).

**Ground rules:**
- I changed no app code, migration or setting.
- Database probes ran on the local stack inside one transaction that was rolled back. The cast was an owner, a full member, a "Requests only" member, an outsider and a kid device.
- Probe scripts and logs live only in the session scratchpad.

**Verdict: 6.2 / 10 (round 1: 6.0).**

**What improved.** Round 1's worst problems are really fixed:
- the one-call database DoS
- the kid tablet stuck on "Offline"
- the stale "jar empty" screen after an approval
- the missing video library
- the bundle budget (`/kid/` went from 168 KB to 71 KB)
- a real service worker, with an update path and a kill switch
- the grown-ups' PWA

The new family layer is mostly careful work: every grown-up RPC checks the caller's role, there are caps, locks are taken in a fixed order, and request notes are a fixed list instead of free text.

**What is broken.**
- **The role boundary leaks.** A "Requests only" grown-up can read every practice answer, which is the one thing that role promises to hide. They can also lift the owner's pause.
- **The bench is red on two of eight gates.** Lighthouse cannot measure the kid app at all, and three iPhone WebKit flows time out.
- **CI hides both failures.** It is built so that neither one stops a deploy.
- **The unit suite is fragile.** On a busy machine `npm test` exited 1 in 8 of 8 runs. One of the three failure modes matches the "unexplained file failure" the team saw.

Like round 1, this is not "no bugs".

---

## 1. Scoreboard

### Scores

| Area | Score | Why |
|---|---|---|
| Security | 6.0 | The database core is strong. But the new role boundary leaks (finding 1) and gives too much (3, 5). The production auth settings are loose (9). The round-1 origin and CSP issues are still open |
| Correctness | 6.5 | Round 1's user-visible bugs are fixed and covered by e2e. New: offline play is judged at replay time (4), and the four copies of the play rules disagree (8). The cancel/approve race is still there |
| Tests | 5.5 | Many more tests (810 unit, 895 pgTAP, 30 axe scans) and real P4/K8 flows. Against that: e2e is red, Lighthouse cannot run, and the unit suite fails under load (10). The flows run on the dev server (7), the role test missed the leak (1), and the 80 % gate still measures a hand-picked slice |
| Performance | 7.5 | The bundle is under half of round 1's. `/` and `/parent/` paint in about 620 ms with the CPU slowed 4×. The kid app's first paint can't be measured under phone emulation (2) |
| Operations | 5.0 | The integration checks never block anything (6), and CI has no Lighthouse, coverage or lint. Anonymous sign-ins are open and never cleaned up (9). Errors never leave the device, and a failed cron schedule is only a NOTICE (17) |
| Code health | 5.5 | Files stay small (the largest is 454 lines). But functions over 50 lines went from 39 to 50, 45 catch blocks are empty, error codes are matched as substrings, and there is still no contract layer (11) |
| **Overall** | **6.2** | Up from 6.0. It can't go higher while a HIGH security issue and a red bench are open |

### Gates

The run was `node scripts/bench/run.mjs --keep-going` on HEAD, with reruns where noted.

| Gate | Round 2 | Numbers | Round 1 |
|---|---|---|---|
| build (tsc + vite) | PASS | 51.6 s, 2435 modules | PASS |
| unit tests | PASS in the bench, **fails under load** | 810 tests in 39 files. In 8 repeat runs, `npm test` exited 1 every time (finding 10) | PASS, 579 / 29 |
| edge-function tests | PASS | 29 tests | PASS |
| db tests (pgTAP) | PASS | 895 assertions in 9 files, 14.6 s | PASS, 562 / 7 |
| e2e flows | **FAIL** | 25 pass, 3 fail, 8 skipped (the service worker specs run on Chromium only). All 3 failures are iPhone WebKit timeouts (finding 2) | PASS, 8 / 8 |
| accessibility (axe) | PASS | 30 of 30 scans, 0 findings. WebKit took 8.7 min, between 7.8 s and 1.4 min per screen | FAIL (timed out) |
| Lighthouse | **FAIL** | `/` finished three runs, then `/kid/` stopped with `NO_FCP`. A second run on its own gave the same result. No score was printed (finding 2) | PASS |
| bundle budget (≤150 KB gz) | PASS | `/kid/` 71.0 KB, `/parent/` 65.4 KB, `/` 28.6 KB, `/styleguide/` 46.5 KB | FAIL, 168.3 / 157.2 |
| **OVERALL** | **FAIL** | 2 of 8 red | 2 of 8 red |

### Measured, not gated

| Check | Result |
|---|---|
| Line coverage of all of `src` (question-bank data and tests left out) | **51.9 %** (round 1: 47.9 %). Kid app 36.7 % (round 1: 25.5 %), grown-ups app **18.3 %** (round 1: 18.5 %), demo 92.8 %, UI kit 88.9 %, logic 98.0 %. These files have 0 %: `kid/main.ts`, `kid/link.ts`, `kid/pairedRuntime.ts`, `kid/player.ts`, `kid/practice.ts`, `parent/app/shell.ts`, `parent/app/store.ts` and `parent/data/api.ts`. The configured 80 % gate covers only `src/logic/**` and `backend.ts`, and nothing runs it |
| Functions over 50 lines | **50** (round 1: 39). The largest are `mountChildRules` (250), `renderPlayer` (214), `mountChildVideos` (169), `runSet` (151), `mountFunShell` (138), `createDemoAuth` (131), `mountAddLesson` (130), `mountToday` (121), `mountChildDevices` (120) and `renderToggle` (119) |
| Empty `catch` blocks | 45 of 126 |
| Largest file | `src/logic/bank/logic.ts`, 454 lines. The newest migration, `family2.sql`, is 1736 lines and redefines 24 functions |
| New SQL functions | All 49 in `family2.sql` pin `search_path`, 41 are SECURITY DEFINER, and every table reference is schema-qualified |

---

## 2. Round-1 findings: status

Of the 30: 11 fixed, 3 largely fixed, 6 partly fixed, 1 accepted, 9 still open.

| # | Round-1 finding | Status | Evidence now |
|---|---|---|---|
| 1 | HIGH · one call pins a database connection | FIXED | Every read model bounds its dates. `activity_feed` refuses days outside 2000–2100 (`family2.sql:1270-1272`), and the streak walk stops after 400 days (`family2.sql:384`). pgTAP covers both in `08_hardening2.sql` and `09_family2.sql` |
| 2 | HIGH · kid stuck on "Offline" when the session is gone | LARGELY FIXED | With no user, `device_child()` now raises `auth` (`family2.sql:1659-1677`). The client sees it as a lost session (`syncCore.ts:74`, `backend.ts:119`). It refreshes, and links again if that fails (`pairedRuntime.ts:60-76`). Tested in `syncLate.test.ts:190-265`. Still open: `attempt()` drops PostgREST's `error.code` (`backend.ts:300-309`), and see finding 14 |
| 3 | HIGH · bundle budget fails | FIXED | 71.0 KB for `/kid/`, 65.4 KB for `/parent/` |
| 4 | HIGH · axe gate times out and hides results | FIXED | One test per screen. All 30 scans ran, with 0 findings. But WebKit "kid quiz and results" used 84 s of its 120 s |
| 5 | HIGH · stale "jar empty" after "Keep playing" | FIXED | The page re-renders when sheets close (`src/kid/main.ts:126-134, 199`). The test `requests.spec.ts:57` passes on both engines |
| 6 | HIGH · the curated video library does not exist | FIXED | `videoLibrary.test.ts:15-26` checks for at least 36 videos and at least 6 per category. `verify:videos` is still not run in CI |
| 7 | HIGH · CI gates none of the benchmarks | PARTLY | Pages now waits for unit, functions, build and budget (`pages.yml:34-44`). pgTAP, e2e and axe run with `continue-on-error: true` (`integration.yml:23`). Lighthouse and coverage are not in CI at all. See finding 6 |
| 8 | MEDIUM · the first offline launch can be a white screen | FIXED | The precache list comes from the build (`scripts/build/swPlugin.mjs`), and one failed file fails the whole install (`sw.js:58-66`). This is proven on Chromium against a test site (`sw.spec.ts:58`), never on WebKit |
| 9 | MEDIUM · no update path, no timeout, the cache grows | FIXED | There is a 3 s navigation timeout (`sw.js:22, 139`). Caches are per build and pruned to 2 (`sw.js:82-83`). Updates wait for an idle moment (`kid/main.ts:358-363`, `parent/app/shell.ts:85-87`). There is a kill switch (`sw.js:41-50, 77-80`). See finding 16 |
| 10 | MEDIUM · grown-ups app: no worker, manifest or icon | FIXED | `parent/index.html` now has the manifest, the touch icon and `sw-register.js` (line 16) |
| 11 | MEDIUM · demo tabs lose each other's writes | STILL OPEN | `transact` still does load, change, save with no lock (`src/shared/demo/store.ts:252-262`) |
| 12 | MEDIUM · DoS amplification and hot-path scans | LARGELY FIXED | Added in hardening2: caps (12 children, 20 classes, 6 devices), the `consume_rate` allow-list, indexes, and a limit of 120 calls a minute per device for `kid_state` and `spend_time`. The new grown-up writes have no rate limit (finding 3) |
| 13 | MEDIUM · the server trusts the client's score | ACCEPTED | This is documented. A 3 s per question floor, the quest token and the daily cap limit the damage |
| 14 | MEDIUM · errors are swallowed and nothing is reported | PARTLY | The kid app keeps a 50-entry ring buffer and has "Copy diagnostics" (`src/kid/errors.ts`). The grown-ups app has no error hooks, nothing reaches a server, and 45 catch blocks are empty (findings 11, 17) |
| 15 | MEDIUM · auth tokens on the shared `github.io` origin | STILL OPEN | `site_url` is still `https://reyaan123.github.io/kid-quest/parent/` (`config.jsonc:189`). Any other Pages site of that account can read the grown-ups' sessions |
| 16 | MEDIUM · demo: half-valid documents and silent write failures | PARTLY | `upgradeDoc` now adds the family-2 tables. The document check is still shallow, and `save()` still swallows quota errors |
| 17 | MEDIUM · E2E misses the core loop | LARGELY FIXED | `requests.spec.ts` covers ask then approve, ask then deny, the stale hub and two tabs. `family2.spec.ts` covers give and undo, rules, and a second grown-up. But all of it runs on the dev server (finding 7), and 3 WebKit tests are red (finding 2) |
| 18 | MEDIUM · the 80 % coverage claim measures a hand-picked slice | STILL OPEN | `vite.config.ts:23` still covers only `src/logic/**` and `backend.ts`, and nothing runs the gate. Across all of `src` it is 51.9 %, and the grown-ups app is at 18.3 % (section 1) |
| 19 | LOW · given minutes over-reported at the 24 h cap | PARTLY | Activity now logs the minutes actually added (`family2.sql:957-973`, `1062-1064`). `time_requests.granted_minutes` still stores the amount asked for (finding 12) |
| 20 | LOW · devices can read parent identifiers | STILL OPEN | In the probe, the kid device read `children.owner_id` |
| 21 | LOW · time zones the client can't use are accepted | FIXED | `profiles_validate_tz` rejects `posix/`, `right/` and `Factory` (hardening2) |
| 22 | LOW · re-pairing leaves no record for the old family | FIXED | `pair_device` now deletes the old row before inserting the new one (`hardening2.sql:437-438`) |
| 23 | LOW · demo and SQL drift apart | PARTLY | The video tie-break is now `collate "C"` (`family2.sql:1348, 1354`). Still open: JSON bytes against `pg_column_size` (`demo/rules.ts:26, 95`), the `Intl`-based zone check (`demo/time.ts:42-50`), and `valid_settings` accepting unknown keys (`family2.sql:53-79`, capped at 2000 bytes) |
| 24 | LOW · schedule semantics | PARTLY | Retention moved to `purge_expired` on `pg_cron`. Still open: `valid_schedule` keeps `wake` between 05:00 and 09:30 but does not require `wake <= playFrom` (`family2.sql:154-155`), and `award_quest` still does not re-check bedtime |
| 25 | LOW · cancelling as a grown-up approves shows "cancelled" | STILL OPEN | `src/kid/sync.ts:173-186` still marks the request cancelled on any coded error, `not_found` included, and `askTime.ts:120` then says "You cancelled this ask" |
| 26 | LOW · iOS specifics | STILL OPEN | `navigator.storage.persist()` is never called. The offline clock is still `Date.now()` plus the last server offset (`src/kid/model.ts:134`). YouTube autoplay was not re-checked (no iOS device here) |
| 27 | LOW · the production CSP ships dev endpoints and a wildcard | STILL OPEN | `kid/index.html:5` and `parent/index.html:5` still allow `127.0.0.1:54321`, `localhost:54321` and `*.supabase.co` |
| 28 | LOW · unsaved rules are lost on reload | FIXED | There is a `beforeunload` guard (`childRules.ts:428`) |
| 29 | LOW · code quality | STILL OPEN, worse | 50 long functions. `codeOf()` still matches substrings (`backend.ts:87-89`), the duck typing is still in `boot.ts:19`, and there is no `contracts.ts` (finding 11) |
| 30 | LOW · demo "Reset" wipes at once | STILL OPEN | `src/parent/screens/demoStrip.ts:69` still resets with no confirmation |

---

## 3. New findings

### HIGH

#### 1. HIGH · security: a "Requests only" grown-up sees every practice answer, the one thing that role promises to hide

- **The promise:** "Can answer requests, give minutes and pause play. Can’t change rules or see practice details." (`src/parent/lib/access.ts:56`). The table policy agrees: reading `quest_log` needs `full` access, and in the probe the requests-only member read 0 rows from it.
- **The hole:** the read models are SECURITY DEFINER, so they skip that policy, and they copy the per-question detail into every practice event.
  - `activity_json` merges `quest_log.detail` into each `practice` event (`family2.sql:438-440`).
  - `activity_feed` asks for no more than `requests` access (`family2.sql:1263`). With no child given, it returns every visible child (`1277`).
  - `child_today` puts the last 3 events in `recent` (`1206-1210`), and `today_overview` returns that for every child (`1229-1249`).
- **Probe:** as the requests-only member, `activity_feed(maya)` returned this for `detail[0]`:

  ```json
  {"q":"What is 2 + 1?","a":"3x","c":"3","s":"add.within10","ok":true}
  ```

  `today_overview().recent` carried the same data. `weekly_summary` correctly refused (`not_owner`).
- **The UI shows it:** `detailList` (`src/parent/screens/parts/activityRows.ts:81-92`) renders "Picked 3x · Right answer 3" for every practice row, with no role check. A sitter taps any practice row on Today or Activity and sees each question, the child's answer and the right one.
- **Why the tests missed it:** `supabase/tests/09_family2.sql` checks the table (0 `quest_log` rows) and the two summary RPCs (`not_owner`). It never checks the two read models that actually carry the detail.
- **Fix:**
  - Pass the caller's access level into `activity_json` (or add `p_with_detail boolean`), and leave out `detail` unless `child_access_ok(uid, child, 'full')`.
  - Call it that way from `activity_feed` and `child_today`.
  - Add pgTAP checks that a requests-only member gets no `detail` key from `activity_feed(child)`, `activity_feed(null)` or `today_overview()`.
  - Better: one table-driven pgTAP test with a row per read RPC and per role, listing the keys that role may see. Then the next field added to a read model has to be placed on purpose.

#### 2. HIGH · tests / process: the bench is red on HEAD, Lighthouse can't measure the kid app, and the WebKit flows have no headroom

**Lighthouse fails before it measures anything.**
- In the bench run, `/` finished three runs and then `/kid/` stopped with `NO_FCP` ("The page did not paint any content"). A second run on its own did the same, so the gate prints no score at all.
- The last scores on disk (`bench-reports/lighthouse-summary.json`, written at 01:36, before `0a8eeef`) gave performance 97 for `/`, 96 for `/kid/` and 100 for `/parent/`. No Lighthouse run on this machine has passed since, so none of the six commits since then has a score. CI never runs Lighthouse, so nobody noticed.

**Root cause (Playwright probe on the built `/kid/`, served by `vite preview`).** The kid link screen calls `input.focus()` as it mounts (`src/kid/link.ts:176`). Under phone emulation, Chromium then never makes a contentful paint on its own. Paint entries 3 s after `load`:

| Variant | Paint entries |
|---|---|
| Pixel 7, as built | `first-paint` only, no `first-contentful-paint` |
| Pixel 7, `input.focus()` disabled | FCP 788 ms |
| Pixel 7, `isMobile: false` | FCP 652 ms |
| `/` and `/parent/` on Pixel 7, CPU slowed 4× | FCP about 620 ms. `/kid/` under the same throttle: again no FCP |

On a real phone this may do no harm, because iOS ignores focus without a tap. But the performance gate is blind to the kid app, and on slow tablets the kid app is the one that matters.

**e2e: 3 of 36 fail. All are on iPhone WebKit, and all are timeouts.**
- `family2.spec.ts:85`: during the owner's own sign-up, "Create account" never became "visible, enabled and stable" within 20 s (`helpers.ts:85`).
- `flows.spec.ts:27`: the core flow did every step, then ran out of its 120 s while closing the browser contexts (`helpers.ts:329`). Round 1 ran it in 55 s.
- `requests.spec.ts:94`: the two-tab test ran out of its 120 s inside a 15 s `toPass` (`:113`).

The WebKit flows that did pass with two devices took 1.8–2.8 min each; `family2.spec.ts:35` passes only because it raises its own timeout to 240 s. The same specs pass on desktop Chromium in 21–51 s. On WebKit the suite has no margin: one busy machine turns it red, which is what happened here.

**Fix:**
- Don't focus the code field as the screen mounts. Focus it on the first tap, or only when `matchMedia('(pointer: fine)')` matches.
- Run Lighthouse in CI (finding 6).
- Run the flows against a built preview (finding 7), then measure WebKit again.
- Give WebKit its own time budget, or shard it. Have the reporter list any test that used more than half its timeout.
- Call the bench green only after three green runs in a row.

### MEDIUM

#### 3. MEDIUM · authorization: "Requests only" can undo the owner's pause and fill the jar to 24 hours

- **The code:**
  - `set_pause` needs only `requests` access (`family2.sql:1010`) and accepts `'off'` (`1012`, `1027-1028`). So a sitter can lift the owner's "paused indefinitely" or "paused until tomorrow".
  - `add_bonus` needs only `requests` access (`1053`) and allows 1 to 120 minutes per call (`1054`). There is no daily cap per member and no rate limit (it is not on the `consume_rate` list).
- **Probe:**
  - The owner paused play indefinitely.
  - The requests member called `set_pause('off')` and got `locked = false`.
  - The same member then called `add_bonus(120)` 12 times, and the jar ended at 86 400 s (24 h).
  - `adjust_jar` correctly refused that member (`not_owner`).
- **Scenario:** Dad pauses play until tomorrow after a fight. Grandma ("Requests only", on her own phone) is begged, then taps Resume and "Give 2 hours" a few times. Each step is logged, but the owner gets no alert and has no setting to prevent it. A child holding Grandma's unlocked phone can do the same.
- **Fix:**
  - Record who set a pause (`locked_by` and their level). Let a requests-only member lift only a pause they set.
  - Cap gifts per member per family day (for example 60 minutes, or `dailyMaxMinutes`), and put `add_bonus` and `decide_request` on `consume_rate`.
  - Alert the owner when someone else lifts their pause or gives more than the cap.

#### 4. MEDIUM · correctness: offline play is judged when it is replayed, not when it happened

- **The code:**
  - The kid app sends `p_at`, the real end of each batch (`src/kid/syncCore.ts:318`). The server clamps it to the last 10 minutes (`family2.sql:836-837`).
  - The late-play check then runs at the clamped time (`860`), and the seconds count toward today's play cap (`857`, `861-865`).
  - `roll_day` trims the jar for the new day before the old day's play is charged (`856`).
- **Probe:** a 120 s batch that really ended 3 days ago, inside an open play window, was stored as ending 10 minutes ago, with `"late": true`. It also counted in today's `played_seconds` (120).
- **Scenario:** a child watches 40 allowed minutes on Saturday on a plane, and the tablet syncs on Monday at 07:10, before the school window opens. Three things go wrong:
  - The grown-ups' Activity shows "40 min · while play was closed" (`src/parent/lib/activityText.ts:83`) on Monday. That accuses the child of something they didn't do.
  - Monday's 45-minute play cap is already 40 minutes used.
  - With a 10-minute carry-over, the jar is trimmed first and then charged the 40 minutes, so the child loses minutes they had.
- **Fix:**
  - Accept `p_at` back to the device's previous contact with the server (`devices.last_seen` before this call) or 7 days, whichever is later. That allows backdating only into time the device was really offline.
  - Count played seconds only when `family_day(v_end)` is today.
  - Never mark a batch late when its `p_at` was clamped.
  - Charge spends from before `rolled_date` before trimming.
  - Add pgTAP cases for "replayed after midnight" and "replayed three days later".

#### 5. MEDIUM · security: invites default to full access, joining is silent, and any live code can change an existing member's role

- **The code:**
  - `create_invite` defaults to `'full'` (`family2.sql:1423`), and so does the invite sheet (`src/parent/screens/parts/grownups.ts:75`).
  - `accept_invite` logs no activity event and tells the owner nothing (`1455-1489`).
  - For someone who is already a member, it takes the role from the code: `on conflict ... do update set role = excluded.role` (`1484-1485`).
  - `remove_member` deletes only the membership row (`1519-1532`). It logs nothing, and it leaves alive any pairing codes that member created. Full members can create them (`1105`), and they last 15 minutes.
- **Scenario:** the owner makes a full-access code for Grandma and posts it in the family group chat. The sitter, already "Requests only", opens the link first. She is silently upgraded to full access: rules, words, videos, devices and take-backs. Nothing appears in Activity. Grandma's code then fails ("already used"), and the owner has to work out why.
- **Fix:**
  - Default to `requests`, the least privilege.
  - Make `accept_invite` refuse to change an existing member's role. A role change should be an owner action (`set_member_role`).
  - Log `member_joined`, `member_left`, `member_removed` and `role_changed`, and show them to the owner.
  - On removal, delete the member's live pairing codes.

#### 6. MEDIUM · process: CI still cannot see a red bench (round-1 finding 7, half fixed)

- **The gaps:**
  - `continue-on-error: true` sits on the whole integration job (`integration.yml:23`), so pgTAP, e2e and axe failures never turn a pull request or a push red. The file's own header says so (`integration.yml:1-3`).
  - Pages deploys every push to `main` once unit, functions, build and budget pass (`pages.yml:9-11, 34-44`). It does not wait for integration.
  - There is no Lighthouse job. There is no coverage job: `npm run coverage` exists, but nothing runs it. There is no lint at all (no ESLint in the repo). `verify:videos` is not run.
- **Effect today:** HEAD fails two gates and still deploys. The broken Lighthouse gate (finding 2) went unnoticed for six commits.
- **Fix:**
  - Drop the job-level `continue-on-error`, and make integration a required check through branch protection. If one test is truly flaky, quarantine it by name, with an issue to fix it.
  - Make the Pages deploy `needs:` the integration job.
  - Add jobs for Lighthouse, for coverage across all of `src`, and for ESLint (`@typescript-eslint/no-floating-promises`, `max-lines-per-function`).

#### 7. MEDIUM · tests: the browser flows test the dev server, not the build users get

- **What runs:** `playwright.config.ts:38-43` starts `npx vite`, the dev server. Every app flow runs unbundled TypeScript modules.
- **What never runs in a browser:**
  - the production bundle and its lazy chunks
  - the service worker path that only loads in production (`src/kid/main.ts:366-376`)
  - the real precache list
  - minified code
- **The worker tests:** `sw.spec.ts` tests the real `sw.js` against a test site (`swSite.ts`), and only on Chromium (`sw.spec.ts:19`). The iPhone is the main target, and its service worker behaviour has no coverage at all.
- **Speed:** WebKit is 3–10× slower than Chromium on the same tests; axe scans took 7.8 s–1.4 min per screen on WebKit against 1.8–24 s on Chromium. Hundreds of unbundled module requests are the likely reason, but I have not measured that.
- **Fix:**
  - Build once with the local env, and run the flows against `vite preview` (the production files and the real worker).
  - Keep one smoke test on the dev server.
  - Add one WebKit test that installs the real build's worker, goes offline and reloads.

#### 8. MEDIUM · correctness: the play rules live in four places, and they already disagree

**The four copies:**
- `src/logic/schedule.ts`: `windowBlock`, lines 181-192
- `src/kid/playRules.ts`: holidays and the play cap on top, lines 41-45 and 69-85
- SQL `play_state_at`: `family2.sql:295-373`
- the demo: `src/shared/demo/rules.ts:175-215`

**Divergence 1: "tomorrow is a holiday".**
- When it works out when play opens again, SQL checks whether tomorrow is a holiday (`family2.sql:346-349`), and so does the demo (`rules.ts:200-203`, `windowFor(sched, tomorrow)`).
- The kid app does not. `holidaySchedule` only treats today as a holiday (`playRules.ts:41-45`), and `windowBlock` picks tomorrow's window from the weekday alone (`schedule.ts:188-189`).
- Example: in a Monday-to-Friday holiday week, at 19:45 on Monday, the kid app says play opens tomorrow at 15:00 (the school window). The server says 08:00.

**Divergence 2: streak dots.**
- The server skips holiday weekdays when it counts a streak (`family2.sql:399-406`).
- The client's `streakDates` counts them as school days (`src/logic/streak.ts:44-57`), so in a holiday week the dots shift.

**Why tests can't catch this:**
- The shared fixture file `src/logic/schedule.fixtures.json` has 0 holiday cases and 0 play-cap cases, and only `schedule.test.ts` reads it.
- The pgTAP versions are written by hand (`07_family.sql`, `09_family2.sql`). Neither side tests the "reopens tomorrow" time when tomorrow is a holiday.

**Fix:**
- Keep one fixture file with holiday, play-cap, carry-over and DST cases.
- Read it from vitest (for the client and the demo) and from pgTAP (generate a `.sql` from the JSON before `supabase test db`).
- Make `windowFor` take a date instead of a weekday, so "is it a school day" has one answer.

#### 9. MEDIUM · operations / abuse: anonymous sign-ins are cheap and never cleaned up, and the auth settings are not production settings

- **Anonymous sign-ins:**
  - `config.jsonc:239` allows 1000 anonymous sign-ins per hour per IP address, and the CAPTCHA block is commented out (`251-256`).
  - Nothing deletes anonymous users that never paired or were unlinked. `purge_expired` (`family2.sql:1636-1650`) never touches `auth.users`, and every "Link again" creates one more.
  - Supabase counts anonymous users as monthly active users. One IP can create 24 000 a day, and a few IPs can use up a free-tier quota in hours. That locks real families out, or runs up the bill.
- **Email confirmations are off** (`config.jsonc:266`). Anyone can register any email address, including a parent's, before the parent does.
- **`secure_password_change` is false** (`268`). A stolen session can change the password without signing in again. That matters more because of the shared `github.io` origin (round-1 finding 15, still open).
- **Fix:**
  - Allow about 30 anonymous sign-ins per hour per IP, and add Turnstile.
  - Add a nightly `pg_cron` job that deletes anonymous users who have no `devices` row and are more than a day old.
  - In production, turn on email confirmation and secure password change.
  - Keep the production values apart from the local ones. The same file also carries the `localhost` redirect URLs (`193`).

#### 10. MEDIUM · tests: the unit suite fails under load, including the "unexplained file failure"

**What I ran.** `npm test` (default workers) 8 times in a row, while other sessions had the machine busy. While I measured, four Vite dev servers left running since 01:00–07:33 were each using most of a core. Every run exited 1:

| Failure | Runs | What it looks like |
|---|---|---|
| `src/shared/backend.test.ts` fails as a whole file | 3 of 8 | `FAIL src/shared/backend.test.ts [ src/shared/backend.test.ts ]`, then `Hook timed out in 10000ms` at `backend.test.ts:9`, with 0 failed tests. Run 2 failed only this way: "Test Files 1 failed, Tests 798 passed, 12 skipped". **This is the "one unexplained file failure"** |
| `bank.test.ts` generator tests go over the default 5 s timeout | 4 of 8 | `math.count (band 1)`, `math.word1 (band 2)` and `math.word2 (band 3)`, each "well formed at every level", took 5.2–6.3 s |
| Vitest's own worker messages time out | 8 of 8 | `[vitest-worker]: Timeout calling "onTaskUpdate"`, reported as 2 unhandled errors. That makes the exit code 1 even in the three runs where all 810 tests passed |

**Cause.**
- The file-level failure is a `beforeAll` that cold-imports both whole backends, `initBackend({})` and then the live one (`backend.test.ts:9-12`), under the default 10 s hook timeout.
- Alone, the file passes in 2.3 s. With 21 workers fighting over the CPU (the default on this 22-thread machine), the import crosses 10 s and every test in the file is skipped.
- `bank.test.ts` generates 150 questions per level per generator per band with no timeout of its own; `content.test.ts` already sets `{ timeout: 60_000 }`.
- With the workers capped at 8, one run of two passed cleanly. The other still hit one bank timeout and the RPC errors.
- The coverage run (8 workers, 60 s test and hook timeouts) passed all 810 tests and still exited 1 on the same two RPC errors. So longer timeouts are not enough on their own, and neither were 8 workers.

**Fix:**
- Give that `beforeAll` its own timeout (`beforeAll(fn, 30_000)`), or load the demo module in a `setupFiles` entry.
- Give the generator tests the same `{ timeout: 60_000 }` as `content.test.ts`, or move the heavy content checks into their own project that runs once in CI.
- Set `maxWorkers` in `vite.config.ts` (start at `'25%'`), and run the CPU-heavy bank and content tests as their own step.
- Re-run the suite 10 times in a row on a busy machine before calling it fixed.

#### 11. MEDIUM · code health: worse than round 1

- **Long functions:** 50 functions are over 50 lines (round 1: 39).
  - `mountChildRules` is 250 lines (`src/parent/screens/childRules.ts:187`), 57 % of its file.
  - `renderPlayer` is 214 (`src/kid/player.ts:77`).
  - The rest of the top five: `mountChildVideos` 169, `runSet` 151, `mountFunShell` 138.
- **Empty catches:** 45 of 126 `catch` blocks are empty. Some are right (the share sheet was closed, the storage is full). Most say nothing, report nothing, and can't be told apart from a bug.
- **Error codes:**
  - `codeOf()` still matches error codes as substrings (`src/shared/backend.ts:87-89`). Any message containing `not_found` counts as that code.
  - `attempt()` still drops PostgREST's `error.code` (`backend.ts:300-309`). So the kid app recognises a lost session with a regular expression over message text (`syncCore.ts:74`).
- **No contract layer:** RPC names are still bare strings, mapped twice (`src/parent/lib/mappers.ts`, `src/kid/state.ts`).
- **Migrations:** `family2.sql` is 1736 lines and redefines 24 functions with `create or replace`. To read the live `pair_device` you have to know that the fourth of its four definitions wins (`hardening2.sql:411`). Nothing in the repo shows the current schema.
- **Fix:**
  - Split each `mount*` into load, view and bind steps.
  - Add `contracts.ts` with typed `rpc<'kid_state'>` overloads.
  - Match `error.message === code` for P0001, and carry `error.code` through.
  - Make every empty catch either `report()` or say why it is safe in one line.
  - Have CI write `supabase/schema.sql` (`supabase db dump --schema public`) so reviewers can diff the live definitions.

### LOW

#### 12. LOW · ledger: `granted_minutes` stores what was asked for, not what fit

- **What happens:** `decide_request` adds `v_granted * 60` with a cap at 86 400, logs the minutes actually added, then stores `granted_minutes = v_granted` (`family2.sql:961`). The kid app reads `last_request.granted_minutes` for its "gave you" line (`src/kid/askTime.ts:82-88`).
- **Example:** with 23 h 59 min in the jar, approving 10 minutes adds 1. Activity says 1, and the child is told "gave you 10 minutes".
- **Fix:** store `v_actual`, or both values.

#### 13. LOW · double charge: a batch replayed more than 2 days later is charged again

- **What happens:** every `spend_time` deletes batch ids older than 2 days (`family2.sql:849`), and so does `purge_expired` (`1643`).
- **Scenario:** the reply to a batch is lost, the tablet stays offline for a long weekend, and it retries the same id. The server no longer knows that id and charges it a second time.
- **Fix:** keep the ids for 14 days, or refuse a batch whose `p_at` is older than the retention.

#### 14. LOW · sessions: one lost refresh reply can unpair a kid tablet for good

- **What happens:**
  - Refresh-token rotation has a 10 s reuse window (`config.jsonc:201-204`).
  - If a refresh succeeds on the server but its reply is lost, the client's retry can arrive after more than 10 s. GoTrue treats that as token reuse and revokes the session.
  - `recoverSession` then gets a 400 and asks for a new link (`src/kid/pairedRuntime.ts:67-71`), so a grown-up has to pair the tablet again.
- **Fix:** set the reuse interval to 60–120 s, and add a test that drops one refresh response.

#### 15. LOW · grown-ups app: the role fails open

- **What happens:** `mapToday` defaults a missing `role` to `'owner'` (`src/parent/lib/mappers.ts:281`). If a response ever lacks `role` (an older server, or a bug), a member sees owner-only controls, and the server then refuses each one.
- **Fix:** default to `'requests'` unless `features` lacks `family_members`, which is the only case where "owner" is certain.

#### 16. LOW · updates: a screen that fails to load can never be retried

- **What happens:**
  - `lazy()` shows an error screen whose Retry calls `app.go(app.current())` (`src/kid/main.ts:51-74`).
  - Browsers remember a failed module import, so Retry fails the same way until the page reloads.
  - With `KEEP_CACHES = 2` (`public/sw.js:23`), a tablet left on a game screen through two deploys has lost its old chunks.
- **Fix:** on a chunk load error, apply the waiting worker update, or call `location.reload()`.

#### 17. LOW · operations: errors never leave the device, and a missing cron job is silent

- **What happens:**
  - `src/kid/errors.ts` keeps 50 errors in `localStorage`. The grown-ups app has no error hooks at all.
  - `pg_cron` scheduling of `purge_expired` falls back to `raise notice` (`hardening2.sql:466-476`). If the extension can't be created in production, retention never runs, and nobody is told.
- **Fix:**
  - Add a rate-limited `report_client_error` RPC (or a hosted error tracker) for both apps.
  - Add a pgTAP or health check that `cron.job` contains `minutejar-purge-expired`.

#### 18. LOW · accessibility tests: the new screens are never scanned

- **What happens:** `a11y.spec.ts` scans 15 screens per engine. None of them is family-layer-2 UI: the Grown-ups list, the invite and join screens, the take-back sheet, the play cap, carry-over and holiday rules, or export.
- **Also missing from round 1's list:** dark mode, 200 % text and a keyboard-only pass.
- **Fix:** add those screens, and run each scan once in dark mode.

#### 19. LOW · docs: ARCHITECTURE.md describes shipped work as pending

- **What happens:** `docs/ARCHITECTURE.md:146-160` still describes wiring the worker into the apps and lazy-loading the backends as work to do, with the old 168 / 157 KB numbers. Both have shipped.
- **Fix:** replace that section with how the apps load the worker and the backends now.

### Verified OK this round (so round 3 doesn't redo it)

- **Grants and DEFINER hygiene:**
  - All 49 functions in `family2.sql` pin `search_path = public`, and every table reference is schema-qualified, so the missing `pg_temp` entry can't be abused.
  - The new helpers are revoked from `authenticated` (`family2.sql:1694-1736`).
- **Outsiders:** `activity_feed` refuses them, they see 0 `children` rows, and `export_family` gives them no children (probe).
- **Export:** owner only. A full member's export has no children. It is limited to 3 a minute, with bounds.
- **Invite and pairing codes:** 8 characters from a 32-letter alphabet (about 10¹² codes), with 10 failures an hour per account. Guessing is not practical. Invite links carry the code in the `#hash`, so it never reaches a server log (`src/parent/app/invite.ts:46-51`).
- **Free text a child sees:**
  - Request notes are a fixed list, checked in `decide_request` and by a column constraint (`family2.sql:24, 935`).
  - Word lists allow only letters, an apostrophe, a hyphen and one space (`family2.sql:83-98`).
  - A device label of `<img src=x onerror=alert(1)>` is escaped where it is shown (`src/parent/screens/childDevices.ts:99`, code-read).
- **Races:** two tabs approving the same ask give exactly one grant (`requests.spec.ts:94` on Chromium). Invite and member caps take advisory locks in a fixed order.
- **`p_at` limits:** it cannot backdate more than 10 minutes or point into the future (finding 4 is the opposite problem).
- **Service worker caching:** it never caches authorised, non-GET, cross-origin or API requests (`sw.js:165-177`; `sw.spec.ts:137`).
- **Accessibility:** 0 axe findings on 15 screens on each engine.

---

## 4. To reach 9+

A 9 means:
- no HIGH or MEDIUM issue open
- the bench green three runs in a row on a busy machine, and enforced by CI
- real coverage of at least 80 % across `src`
- a role-by-RPC test matrix

In order:

1. **Close the role boundary, and test it as a matrix** (findings 1, 3, 5).
   - Strip `detail` for requests-only members.
   - Give pauses an owner, and cap gifts per member.
   - Default invites to "Requests only", refuse role changes through codes, and log joins and removals.
   - Write one pgTAP table with a row per RPC and role, stating what each role may call and which keys it may see.
2. **Make the bench green, and make it binding** (findings 2, 6, 7, 10).
   - Stop the autofocus on mount.
   - Run the flows against a built preview.
   - Give the hooks and heavy generator tests real timeouts, and cap the vitest workers.
   - Make integration, Lighthouse, coverage and lint required checks that the Pages deploy waits for.
3. **Get offline play right** (findings 4, 13, 14). Bound `p_at` by the device's last contact instead of 10 minutes, credit played seconds to the right day, keep batch ids longer, and widen the refresh reuse window.
4. **One source of truth for the play rules** (finding 8). A single fixture file read by vitest and pgTAP, with holiday, play-cap, carry-over and DST cases, and `windowFor` taking a date.
5. **Production posture** (finding 9, round-1 findings 15 and 27):
   - its own domain instead of the shared `github.io` origin
   - `connect-src` built from `VITE_SUPABASE_URL`
   - email confirmation and secure password change turned on
   - tight anonymous sign-in limits with a CAPTCHA, plus the cleanup job
6. **Observability** (finding 17). Errors from both apps reach a server, and a health check covers the cron job.
7. **Code health** (finding 11).
   - Split the ten longest functions.
   - Add `contracts.ts`, and carry error codes as codes rather than text.
   - Turn on ESLint with `max-lines-per-function` and `no-floating-promises`.
   - Give every empty catch a reason or a report.
8. **Real coverage** (round-1 finding 18). Point the 80 % gate at all of `src`, and add screen tests for the kid and grown-ups apps, which is where the gap is.
9. **Clear the LOW backlog.** Findings 12, 15, 16, 18 and 19, plus round-1 findings 11, 16, 19, 20, 23, 24, 25, 26 and 30. Each one is small; together they are the difference between "works in the demo" and "a family can rely on it".
