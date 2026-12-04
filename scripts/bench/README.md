# Kid Quest bench harness

One command, `npm run bench`, runs every quality gate in order and ends with a PASS/FAIL scoreboard. It stops at the first failing gate (later gates show `SKIP`). Use `npm run bench -- --keep-going` to run all of them and get a full baseline.

Prerequisites: Node 20+, Docker Desktop with the local Supabase stack up (`npm run db:start`), `.env.local` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, and the browsers once: `npx playwright install webkit chromium`.

| Gate | Command | What it proves | Fails when |
|---|---|---|---|
| build | `npm run build` | TypeScript type-checks, production bundle builds | any compile error |
| unit tests | `npm test` | pure logic, sync, view-models | any failing test |
| edge-function tests | `npm run test:functions` | shared edge-function helpers (CORS, parsing) | any failing test |
| db tests | `npm run db:test` | pgTAP: RLS and RPC security (needs Supabase running) | any failing assertion |
| e2e flows | `npm run e2e` | real flows against the local backend (below) | a flow breaks |
| accessibility | `npm run a11y` | axe scan of every screen the flows reach | any **serious/critical** violation |
| lighthouse | `npm run lighthouse` | mobile Lighthouse on the production build | perf below 85, a11y below 95, best-practices below 90, SEO below 90 on `/`, `/kid/`, `/parent/`, or a page that paints nothing (reported as `FAIL (no score)`). `LH_STRICT=1` restores the 95/95/95/90 lab targets; `LH_MIN_<CATEGORY>` overrides one |
| bundle budget | `npm run budget` | gzip JS+CSS each page loads | any page over 150 KB gzipped |

## E2E (Playwright)

Config: `playwright.config.ts`. Projects: `iphone-webkit` (primary, iPhone 15 on WebKit) and `desktop-chromium`. By default Playwright runs `vite build` and serves it with `vite preview` on port 5199 (never reused), so the flows test the production bundle and the real service worker; the build reads `.env.local` itself. `E2E_DEV=1` uses the unbundled dev server instead (faster while iterating; the worker removes itself there), `E2E_SKIP_BUILD=1` reuses an existing `dist/` built against the same `.env.local`, `E2E_PORT` changes the port. Port 5199 is fine because the flows never call edge functions, which are the only endpoints with an origin allow-list (default `localhost:5179` / `127.0.0.1:5179`, `ALLOWED_ORIGINS`). Any future test of lessons or materials must add `http://localhost:5199` to `ALLOWED_ORIGINS`, or the config can move to port 5179.

| Command | What it runs |
|---|---|
| `npm run e2e` | all flows on both projects (excludes the a11y tour) |
| `npm run e2e:iphone` | same, iPhone/WebKit only |
| `npx playwright test --grep @core` | only the core flows |
| `npx playwright test --grep @negative` | only the negative cases |
| `npm run a11y` | the axe tour on both projects (one test per screen, run in order; a serious/critical finding fails only its screen) |
| `npx playwright test tests/e2e/sw.spec.ts --project=desktop-chromium` | the service worker suite (also part of `npm run e2e`; Chromium only: it uses `setOffline`) |
| `npx playwright test tests/e2e/sw-engines.spec.ts` | install + real-offline launch (the test server stops answering) on iPhone WebKit and Chromium. Not coverable in WebKit: push delivery (unit-tested in `tests/unit/sw.test.ts`), home-screen standalone mode, iOS storage eviction |
| `npx playwright test tests/e2e/prod-build.spec.ts` | the production build registers the real worker with a filled precache (skipped with `E2E_DEV=1`) |

Flows (`tests/e2e/flows.spec.ts`):

1. `@core` Parent signs up (throwaway `e2e+<time>-<rand>@example.test`, random password), adds a student, gets a pairing code. A separate browser context (the student device) pairs with it and sets a device PIN, completes a Math set with every answer correct at 3.2 s per question (the server rejects faster sets), and sees minutes earned. The parent's page shows the same minutes and one quest passed. The parent pauses play and the student Play tab shows paused and locked, then resumes and it unlocks.
2. `@core @negative` A wrong pairing code (and a code of the wrong length) shows an error and does not pair.
3. `@core @negative` A wrong parent PIN on the student device shows an error and stays gated; the right PIN opens it.
4. `@negative` The grown-ups app rejects a wrong password and a malformed email.

Each run creates fresh users in the local database; nothing is cleaned up (`npm run db:reset` wipes it). Supabase rate-limits anonymous sign-ins to 30 per hour per IP locally, and a full run uses about 8 of them.

Live updates (realtime) should arrive on their own. If they do not within 15 s the test reloads once, and adds a `warning` annotation to the report, so a broken realtime channel is visible without being a hard failure.

### Surviving the redesign

Specs and helpers select by accessible role, name, label or visible text, never by CSS class. All shared steps live in `tests/e2e/helpers.ts` (sign up, add student, get code, pair, play a set, hold the Parent button, axe scan). After the UI rebuild, run `npm run e2e:iphone` and fix the failing step in `helpers.ts`; the specs should not need edits. Things the helpers assume, and will need updating if they change:

- Parent app: Sign up control, labels `Email` / `Password` / `Your name`, `Create account`, `Add student` dialog with a `First name or nickname` field, `Link a student device` opening a dialog that contains the 8-character code, a switch named `Pause play time`.
- Student app: link screen field labelled `Code`, PIN pad buttons named `0`-`9`, titles containing `device PIN` and `PIN again`, Math button, radio/button options named by the answer, `Check` then `Continue`/`Finish`, text `Minutes earned`, a `Parent` control held for about 1.2 s, bottom nav named `Main` with `Play`.

## Accessibility (axe)

`tests/e2e/a11y.spec.ts` walks one pass through: landing, parent sign-in, sign-up, empty and populated student list, student detail, pairing sheet, student link screen, device PIN, home, quiz, results, play (unlocked and paused). It uses axe tags wcag2a/aa, wcag21a/aa and best-practice, with reduced motion on so contrast is measured on final colours. Serious and critical violations fail the test; moderate and minor ones are printed and added as `a11y-warning` annotations. The raw findings go to `test-results/a11y-<project>.json`.

## Lighthouse

`scripts/bench/lighthouse.mjs` builds nothing; run `npm run build` first. It serves `dist/` with Vite preview on port 4199, launches Playwright's Chromium through `chrome-launcher`, and audits `/`, `/kid/` and `/parent/` with Lighthouse's default mobile emulation and throttling. It takes the median of 3 runs per page (`LH_RUNS`), prints a table, and exits non-zero below the thresholds (performance, accessibility, best-practices 95; SEO 90). JSON reports go to `bench-reports/` (git-ignored). If Playwright's full Chromium cannot start on the machine, it falls back to Playwright's headless-shell build (same engine), or `CHROME_PATH` if set.

## Bundle budget

`scripts/bench/budget.mjs` reads each `dist/**/index.html`, collects the scripts, stylesheets and module preloads it references, follows static `import` chains through shared chunks, gzips each file (level 9) and fails when a page's JS+CSS total exceeds 150 KB (`BUDGET_KB`). Sizes are shown in KiB (1024 bytes).

Also in `npm run e2e`:

5. `tests/e2e/sw.spec.ts` runs the real `public/sw.js` against a tiny generated site: offline first launch, update takeover and pruning, a failed install never activating, the kill switch, nothing sensitive cached, the 3 s navigation timeout.
6. `tests/e2e/requests.spec.ts` (P4 / K8): ask, approve, deny, two grown-up tabs racing. The "Play hub unlocks at once after Keep playing" test is a `test.fixme` until the kid app fix lands; run it with `E2E_KID_FIX=1`.

## CI

`.github/workflows/pages.yml` deploys only when unit tests, edge-function tests, the production build and `npm run budget` pass. `.github/workflows/integration.yml` (non-blocking) starts the local Supabase stack on ubuntu and runs pgTAP, the e2e suites and the axe tour.
