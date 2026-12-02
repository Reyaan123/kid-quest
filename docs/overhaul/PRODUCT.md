# Minute Jar: product spec (overhaul v2)

Status: build bible for the overhaul. Two engineers build from it at the same time: one on the **parent app** (`src/parent/**`), one on the **child app** (`src/kid/**`). A third track (backend + shared logic) can be either of them. Everything both apps share is pinned in section 13 (contracts); build that first.

Read with `docs/overhaul/DESIGN.md` (visual system and screen-by-screen layout). If the two documents disagree, **DESIGN.md wins on looks and copy, PRODUCT.md wins on behaviour and data.**

---

## 0. Decisions at a glance

| Topic | Decision |
|---|---|
| Name | **Minute Jar** (replaces "Kid Quest", which collides with at least three App Store apps, one of them a kids' chores-and-rewards app). Code, repo, folders, storage keys and URLs (`/kid/`, `/parent/`) stay as they are; only user-facing text, manifests and icons change. |
| Who it is for | Parents first. Children (K–5) use the child app. Teachers are a hidden extra (a settings toggle shows a Classes tab). |
| Stack | Vanilla TypeScript + Vite, Supabase. No framework. One new runtime dependency allowed: `lucide` (icons). Fonts are self-hosted. |
| Core metaphor | The jar. Practice adds minutes to the jar; videos and games spend them. Every screen that shows time shows it as the jar or the jar chip. |
| Currencies | One: minutes. Stars are removed from the child UI (column kept). Streak is shown as a 7-day row, not a flame. |
| Practice | Instant feedback after each tap (no Check button). Curated, skill-tagged banks with misconception-based wrong answers and a one-line explanation. Grade bands K–1, 2–3, 4–5. |
| Parent control | Today dashboard, one-tap time requests (realtime), schedule (play hours + bedtime), pause with duration, honest activity log, weekly summary, spelling word list. |
| Day boundary | The family's time zone (fixes the current UTC-midnight bug). |
| Games | Two: **Pairs** (memory) and **Toggle** (lights-out style puzzle). Bubble Pop is cut. |
| Demo | Full demo without a backend: seeded sample family, both apps, live between two tabs. Always labelled. |
| Push notifications | Not in this overhaul (needs a push server). Requests are realtime while the parent app is open; the kid is told to ask in person if nobody answers. |
| Deploy | GitHub Pages (free) + Supabase free tier. iPhone/iPad via Safari, Add to Home Screen, Guided Access. |

---

## 1. The product in one paragraph

Minute Jar is a home screen-time system for families with children aged 5–11. The child's tablet or phone runs a locked-down app where videos and two games only open when there are minutes in the jar, and the only way to add minutes is to finish a short practice set (Math, Words, Reading, Logic) or to be given time by a parent. Parents run everything from their own phone: they see what happened today at a glance, answer "Can I have more time?" with one tap, set play hours and bedtime, pause play instantly, and get an honest weekly picture of what their child practised and watched. Teachers can optionally create a class and add reading lessons that appear for the children in it.

---

## 2. Personas

### P1. Parent (primary). "Dana", 38, two kids, works full time
- Uses the parent app on an iPhone, mostly in 20-second bursts: in the kitchen, at work, at bedtime.
- Wants screen time to stop being a nightly negotiation. Wants to know "did they actually do anything useful, or just watch videos?".
- Does not want to configure a lot. Will set it up once on a Sunday evening and then only touch it to answer requests, add time, or pause.
- Distrusts apps that spy on kids or sell data. Will abandon the product if setup takes more than 5 minutes or if the child can trivially beat it.

### P2. Child (daily user). "Maya", 8 (grade 3) and "Theo", 6 (grade 1)
- Maya reads fluently, likes science videos, wants to feel grown-up; anything that looks like a toddler app embarrasses her.
- Theo is an early reader: he needs big targets, short words, read-aloud, and visual math (dots, shapes).
- Both want: to get to the fun part quickly, to know exactly how many minutes they have, and a fair way to ask for more.
- Neither has an account, an email or a photo in the system. They are a nickname and a colour.

### P3. Teacher (secondary, optional). "Mr. Okafor", grade 2 teacher
- Wants to push a short reading with a few questions to the kids in his class whose families use Minute Jar.
- Will not learn a new LMS. Needs: create class, share a code, paste a reading, check the questions, publish. Done.

---

## 3. Jobs to be done

| # | When… | I want to… | So that… | Feature |
|---|---|---|---|---|
| J1 | I hand my child the tablet after school | screen time to be earned by practice automatically | I don't have to referee | Core loop, rules |
| J2 | my child asks for more time while I'm busy | say yes or no from my phone in one tap | I stay in control without stopping what I'm doing | Time requests |
| J3 | it's a school night | play to stop on its own at a set time | bedtime isn't a fight | Schedule & bedtime |
| J4 | something comes up (dinner, homework, misbehaviour) | stop play right now, for a while | I have a hard override | Pause |
| J5 | I'm picking them up / at bedtime | see what they did today, in plain words | I can talk to them about it | Today, Activity log |
| J6 | it's the weekend | see if they're improving and where they struggle | I know what to help with | Weekly summary, child insights |
| J7 | my child brings home a spelling list | have the app practise those exact words | practice matches school | Word list |
| J8 | (child) I finish practice | see minutes go into my jar right away | I know it was worth it | Results, jar |
| J9 | (child) my time runs out mid-video | ask for a few more minutes fairly | I don't have to beg in person | Ask for more time |
| J10 | (teacher) I want students to read something | add a lesson to my class in under 5 minutes | it shows up on their devices | Classes, add lesson |

---

## 4. The core loop

```
            ┌───────────────────── Parent sets rules once ─────────────────────┐
            │  minutes per set · daily earning cap · play hours · bedtime      │
            ▼                                                                   │
  Child opens app ──► Learn tab ──► practice set (5 questions, ~3 min)          │
            ▲               │ pass (≥ pass mark)                                │
            │               ▼                                                   │
            │        jar +10 min  ──► Play tab ──► video / Pairs / Toggle       │
            │                              │ jar drains 1 s per second of play   │
            │                              ▼                                    │
            │                       jar empty or play hours over                │
            │                   ┌──────────┴───────────┐                        │
            │             do another set        "Ask for more time" ───► Parent's Today:
            └─────────────────────┘                     ▲   one tap  approve / deny
                                                        └──── realtime ────────┘
```

### 4.1 Economy rules (exact)

| Rule | Value / behaviour |
|---|---|
| Minutes per passed set | Parent setting, 1–60, default **10**. |
| Questions per set | 3–10, default **5**. |
| Pass mark | 1..questions, default **4 of 5**. Failing a set earns 0 minutes but the set still counts in stats. |
| Daily earning cap | 5–300 min, default **60**. Counts only *earned* minutes (practice). Resets at local midnight in the family time zone. |
| Parent-given minutes (bonus, approved requests) | Do **not** count against the earning cap. |
| Jar maximum | 24 h of seconds (existing DB cap). The jar *graphic* is scaled to the daily cap; anything above shows as "+N" overflow (see DESIGN). |
| Leftover minutes | Carry over to the next day (unchanged behaviour). |
| Spending | 1 second of jar per second a video is playing or a game is visible and active. Games pause after 60 s with no input. |
| Too-fast guard | Server rejects a set finished faster than 3 s per question (existing). |
| Offline practice | Allowed; earns nothing (server must issue the token). Copy says so up front. |
| Streak | Count of consecutive **school days** (per the schedule's school-day set; default Mon–Fri) with at least one passed set, ending today or yesterday. A non-school day with a passed set adds 1; a non-school day without one never breaks the streak. |
| Time requests | Child may ask for 5, 10 or 15 min. One pending at a time, 5 per local day, expires after 10 minutes. Only offered when play is allowed by the schedule and not paused, and the jar holds under 5 minutes. |

### 4.2 Play state (single source of truth)

Computed by the server (`play_state`, section 12) and mirrored in the child app for offline use (`src/logic/schedule.ts`, same algorithm, unit-tested against the same fixtures).

| Block | Condition (in order) | Child can practise | Child can play |
|---|---|---|---|
| `bedtime` | schedule enabled and local time is in [bedtime, wake) | no | no |
| `paused` | `locked = true` and (`locked_until` is null or in the future) | yes | no |
| `before_window` | schedule enabled and local time < today's `playFrom` | yes | no |
| `after_window` | schedule enabled and local time ≥ today's `playUntil` (and not yet bedtime) | yes | no |
| `empty` | jar balance is 0 | yes | no |
| `ok` | none of the above | yes | yes |

`until` = when the block ends (wake time, `locked_until`, `playFrom`), or null for indefinite pause / empty.

---

## 5. Feature list with acceptance criteria

IDs: **P** = parent app, **K** = child app, **T** = teacher, **S** = system/backend. Each criterion is a test the engineer writes (unit, pgTAP, or Playwright E2E where marked [E2E]).

### P1. Sign in / sign up
- P1.1 Given no session, when the parent app opens, then the auth screen shows "Sign in" with email + password, a "Email me a sign-in link" option and a "Create an account" switch.
- P1.2 Given valid credentials, when the parent submits, then they land on Today (or Onboarding step 1 if `profiles.onboarded` is false).
- P1.3 Given a device account (kid's anonymous session) on this browser, when the parent app opens, then the existing "this looks like a kid device" warning shows and sign-up is refused server-side (existing `block_device_upgrade`).
- P1.4 Given the backend is not configured, when the parent app opens, then it starts in Demo mode with no auth screen (section 9).

### P2. Onboarding (3 steps) [E2E]
- P2.1 Given a new parent with no children, when they sign in, then Onboarding step 1 opens and Today is not reachable until step 1 is complete.
- P2.2 Step 1 "Add your child": nickname (1–20 chars, required), grade (K, 1, 2, 3, 4, 5 → band 1/1/2/2/3/3), colour (6 options). When "Continue" is tapped with a valid nickname, then a `children` row is created and step 2 opens.
- P2.3 Step 2 "Set the deal": a choice of three presets (Light 5 min/set, 30 max; **Standard 10 / 60, preselected**; Generous 15 / 90), and a "Play hours and bedtime" switch, on by default, with school days 3:00–7:30 pm play, 8:00 pm bedtime; other days 8:00 am–7:30 pm play, 8:30 pm bedtime; wake 7:00 am. The family time zone is detected with `Intl.DateTimeFormat().resolvedOptions().timeZone` and shown with a "Change" link. When "Continue" is tapped, then settings + schedule + `profiles.timezone` are saved.
- P2.4 Step 3 "Link {name}'s device": shows the install steps and a fresh 8-character code with a 15-minute countdown and a "New code" button. When the kid device pairs (realtime `devices` insert or a 5 s poll of `listDevices`), then the screen changes to "Linked: {label}" with a "Go to Today" button. "I'll do this later" also goes to Today.
- P2.5 When step 3 is left by either path, then `profiles.onboarded = true` and onboarding never shows again (adding a second child later uses the Add child sheet, not onboarding).

### P3. Today dashboard
- P3.1 Given one or more children, when Today opens, then it shows, in this order: pending requests (all children, oldest first), then one panel per child (oldest child first).
- P3.2 Each child panel answers: what are they doing right now (status line), how much is in the jar, how much did they earn of the cap, how long did they play, how many sets and how accurate, when does play end / bedtime start, plus the last 3 activity items.
- P3.3 Status line values: "Playing · {video title or game name}" (play event updated in the last 90 s), "Practising {subject}" (open quest token < 15 min), "Online, not playing" (device seen < 10 min), "Last seen {relative}" otherwise, "No device linked" if none.
- P3.4 Given realtime is connected, when the child earns or spends time, finishes a set or sends a request, then the panel updates within 3 s without a reload.
- P3.5 Quick actions on each panel: "+10 min" (one tap, adds bonus via `add_bonus`) and "Pause" (opens the pause sheet, P6). When paused, the button reads "Resume" and the status line shows "Paused until {time}" or "Paused".
- P3.6 Given no realtime (offline or socket closed), then a quiet "Updated {time}" line replaces "Live" and pull-to-refresh / the refresh button refetches `today_overview`.

### P4. Time requests (realtime, one tap) [E2E in demo mode]
- P4.1 Given a child sends a request, when the parent has the app open on any screen, then a request card appears at the top of Today within 3 s and the Today tab shows a count badge; if the parent is on another tab, a toast "{Name} asks for {n} more minutes" with a "View" action appears.
- P4.2 The card shows: who, how many minutes, the reason (one of five fixed reasons), context ("Played 45 min today · Earned 60 of 60 · 3 sets"), time left before expiry, and buttons: **No**, **Give 5**, **Give {n}** (n = requested; if n = 5 only No and Give 5). The requested-amount button is primary.
- P4.3 When the parent taps a Give button, then `decide_request(id, true, minutes)` runs, the card collapses into a one-line confirmation "Gave {Name} {m} minutes" for 4 s, and the child's jar shows the minutes within 3 s.
- P4.4 When the parent taps No, then the request is denied and the child sees the denied state within 3 s.
- P4.5 Given the request expired or was cancelled, when the parent taps a button, then the card shows "This request expired" and nothing is granted.
- P4.6 Given two parent devices, when one answers, then the other's card disappears (realtime update on `time_requests`).
- P4.7 `#requests` lists the last 30 days of requests with outcome; pending ones are actionable there too.

### P5. Rules & schedule (per child)
- P5.1 The screen edits: minutes per set, daily cap, questions per set, pass mark, level (grade band), subjects on/off (at least one stays on; the last switch is disabled), play hours (on/off, school-day set, school-day window, other-day window), bedtime (school nights, other nights, wake time).
- P5.2 Validation (client and DB): times in 5-minute steps; `playFrom < playUntil ≤ bedtime`; bedtime between 18:00 and 23:30; wake between 05:00 and 09:30; pass mark ≤ questions.
- P5.3 Given unsaved edits, then a sticky bar shows "Unsaved changes · Discard · Save". Leaving the screen with unsaved changes asks "Discard changes?".
- P5.4 When saved, then the child device picks up the change within 3 s (realtime on `children`) and the activity log gets one "Rules changed by you" item listing what changed (e.g. "Daily cap 60 → 45 min").
- P5.5 A one-line preview under the schedule states the effect in words: "On school days, Maya can play 3:00–7:30 pm. Bedtime 8:00 pm, everything off until 7:00 am."

### P6. Pause (hard override)
- P6.1 The pause sheet offers: "For 1 hour", "Until tomorrow morning" (next wake time), "Until I turn it back on". One tap applies via `set_pause`.
- P6.2 Given play is paused, when the child is mid-video, then the video pauses and the paused screen shows within 3 s (realtime), or at the latest on the next 60 s refresh.
- P6.3 When the pause time passes, play resumes automatically with no parent action; the activity log shows "Pause ended".
- P6.4 Practice stays available while paused.

### P7. Activity log ("What happened today")
- P7.1 Route `#activity/{childId|all}/{YYYY-MM-DD}`. Default: all children, today. Day picker steps one day at a time; can't go past today; keeps 120 days.
- P7.2 Items, newest first, each with local time: practice set (subject, score, minutes earned or "no minutes: daily cap reached / not passed / offline"), play session (video title or game, start–end, duration), bonus (who gave, amount), request (asked, reason, outcome), pause / resume / pause ended, rules changed, device linked / unlinked.
- P7.3 Tapping a practice item expands it to the list of questions: prompt, child's answer, correct answer, right/wrong (from `quest_log.detail`). Sets without detail (older data) show "Question details aren't available for this set."
- P7.4 Honesty rule: nothing is summarised away; play sessions are merged only when the same video/game continues with gaps under 120 s.
- P7.5 Empty day: "Nothing happened on {weekday}." plus, for today, "Activity shows up here as soon as {Name} practises or plays."

### P8. Weekly summary
- P8.1 Route `#week/{childId}/{weekStartMonday}`. Defaults to the current week for the first child. Prev/next week; next disabled on the current week.
- P8.2 Shows: sets done (passed of total), accuracy %, minutes earned, minutes played, minutes given by parents; per-day chart; per-subject table (sets, accuracy); up to 3 "Worth practising" skills (lowest accuracy, ≥ 4 answers this week, plain-language names from the skill catalogue); top 3 videos by minutes; requests asked/approved/denied; streak at week end.
- P8.3 Comparison "+3 sets vs last week" only shows when last week has ≥ 1 set. No invented praise, no grades, no "productivity score".
- P8.4 If the week has fewer than 4 answers in every skill: "Not enough practice this week to point out skills."

### P9. Child detail / insights
- P9.1 Route `#child/{id}`. Header: monogram, nickname, level, status, jar. Then: "This week" (compact summary with link to full week), "Subjects" (last 4 weeks accuracy per subject as a 4-point line + latest %), "Skills" (all practised skills in the last 28 days with correct/total, sorted weakest first, ≥ 4 answers), and links: Rules & schedule, Word list, Videos, Devices, Classes.
- P9.2 "Remove {Name}" at the bottom with a typed confirmation (type the nickname).

### P10. Word list (spelling practice from school)
- P10.1 Parent types or pastes up to 30 words (comma, space or newline separated). Words are lowercased, trimmed, deduplicated; each must match `^[a-z][a-z'-]{1,19}$`; invalid ones are listed and not saved.
- P10.2 When a list exists, then Words practice draws 60% of its questions from the list (spelling-choice format with generated misspellings) and labels them "From your word list".
- P10.3 "Clear list" empties it. Saving logs "Word list updated (12 words)".

### P11. Devices & linking
- P11.1 Lists linked devices: label, last active (relative), linked date, "Unlink" (confirm: "Unlink {label}? It will go back to the link screen.").
- P11.2 "Link a device" opens a sheet with the install steps (iPhone/iPad and Android tabs), the code, countdown, "New code".
- P11.3 "Lock it down" collapsible: Guided Access steps (iOS) and App pinning (Android). Copy in DESIGN.

### P12. Videos picker
- P12.1 Two segments: "Library" (curated, grouped by category, filtered to the child's level by default with "Show all levels") and "Added ({n})".
- P12.2 Paste field accepts any YouTube URL or 11-character id (existing `parseVideoId`), fetches the title from oEmbed (4 s timeout; falls back to "YouTube video"), adds to the child's list. Max 60.
- P12.3 Thumbnails load lazily (`loading="lazy"`), never an iframe in the parent app.
- P12.4 Remove = immediate with an "Undo" toast for 5 s.

### P13. Family & settings
- P13.1 Family screen: children list (tap → child detail), "Add a child" sheet, family time zone, parent display name ("what your kids see: 'Send to {name}'").
- P13.2 Settings: account email, change password, "Show teaching tools" switch (adds the Classes tab), privacy summary, "Delete my account and all data" (typed confirmation "delete"), sign out.

### K1. Link a device
- K1.1 Given an iPhone/iPad Safari tab that is **not** running as a Home Screen app (`navigator.standalone === false`), when the child app opens unlinked, then the "Add to Home Screen first" screen shows with steps and a small "Continue in Safari" link. Reason: iOS gives Home Screen apps separate storage, so a link made in Safari is lost.
- K1.2 The code field accepts 8 characters from the pairing alphabet, auto-uppercases, ignores spaces/dashes, and auto-submits at 8 characters.
- K1.3 Errors: invalid/expired code → "That code didn't work. Codes last 15 minutes. Ask for a new one."; rate-limited → "Too many tries. Wait a few minutes and try again."; offline → "You're offline. Connect to Wi-Fi to link."
- K1.4 On success: set a 4-digit grown-up PIN (twice), then Home with a one-time "How it works" card.

### K2. Home (Learn tab)
- K2.1 Shows the jar with minutes, today's earning progress ("Earned 20 of 60 min today"), the 7-day streak row, the practice list (enabled subjects only, each with its reward "+10 min" or "Practice only" when capped), and assigned lessons.
- K2.2 When the earning cap is reached, the reward chip reads "Cap reached" and a single line explains: "You've earned today's 60 minutes. Practice still counts for your streak."
- K2.3 Grown-up button: press and hold 1.5 s, then PIN, then device sheet (sound on/off, unlink, Guided Access help).

### K3. Practice set [E2E]
- K3.1 One question per screen. Tapping a choice immediately marks it right or wrong (no Check button), plays the sound, and locks the choices.
- K3.2 Right: the choice turns green with a check icon; the feedback line shows a specific confirmation (DESIGN §3.4). Wrong: the chosen choice turns red with an x, the correct one turns green, and the explanation line shows (≤ 120 chars).
- K3.3 A "Next" button (full width, bottom) appears after the answer; the Enter key also advances. No auto-advance.
- K3.4 K–1 level: every prompt has a "Read to me" button (speechSynthesis, rate 0.85); spelling items always speak the word on first display after a user gesture.
- K3.5 Leaving mid-set asks "Leave this set? Your answers so far won't count." (Leave / Keep going).
- K3.6 Progress shows as N segments at the top; each segment fills green/red as answered.
- K3.7 The per-question detail (skill, ok, prompt, chosen, correct) is sent with `award_quest` (section 12.6).

### K4. Results
- K4.1 Shows score "4 of 5 right", pass/fail line, minutes added with the jar fill animation and minute ticks, streak update, and two buttons: primary "Go play" (if play is allowed and jar > 0) else "Do another set"; secondary the other one.
- K4.2 Each outcome has its own copy (passed, passed but capped, passed but offline-queued, not passed, too fast, rejected) from DESIGN §3.4. Never shows minutes that weren't granted.

### K5. Play hub (Play tab)
- K5.1 Shows the jar chip, a row for Videos (grid of thumbnails) and a row for the two games.
- K5.2 When play is blocked, the hub shows the matching state (empty, paused, before/after window, bedtime) with exactly one primary action (DESIGN screen specs). Tiles stay visible but disabled, so the child sees what they're working toward.
- K5.3 "Ask for more time" shows only when allowed (§4.1).

### K6. Video player
- K6.1 Video tiles are a "lite" facade: thumbnail + title only. The YouTube IFrame API script loads on the first tap of a video, not before.
- K6.2 The jar chip counts down only while the player state is PLAYING and the page is visible.
- K6.3 At 60 s left: chip turns amber and a soft two-tone warning plays once. At 0: video pauses, the "Time's up" sheet shows with "Earn more" (to Learn) and "Ask for more time" (if allowed).
- K6.4 Embed-blocked videos show "This video can't play here. Ask a grown-up to pick a different one." and do not spend time.

### K7. Games
- K7.1 **Pairs**: 4×4 grid (8 pairs) for levels 2–3 and 4–5, 3×4 (6 pairs) for K–1, faces are lucide glyphs on subject-tint backs. Counts moves; best score stored locally.
- K7.2 **Toggle**: tap a cell to flip it and its 4 neighbours; goal: all cells off. Boards are generated by applying k random presses to a solved board (always solvable). Level 1–5: 3×3, k = 2–4; 6–15: 4×4, k = 4–7; 16+: 5×5, k = 6–10. Current level saved locally. "Restart" and "Skip" (skip allowed after 3 restarts).
- K7.3 Idle rule: if no pointer/keyboard input for 60 s, the clock stops and "Still playing?" shows with "Keep playing".

### K8. Ask for more time [E2E in demo mode]
- K8.1 Sheet: "How many minutes?" segmented 5 / 10 / 15 (default 10), "Why?" five reason chips (required), "Send to {parent name}".
- K8.2 Waiting state: jar, "Waiting for {parent name}", sent time, "Asks expire after 10 minutes", "Cancel request".
- K8.3 Approved: jar fill animation + bell + "{Parent} gave you {m} minutes." Denied: "{Parent} said not this time." + "Earn more" button. Expired: "No answer yet. Try asking in person." Limit reached: "You've asked 5 times today. You can ask again tomorrow."
- K8.4 The waiting state survives app restarts (pending request comes back in `kid_state`).

### K9. Locked states
- K9.1 Bedtime: full-screen state replaces everything (both tabs), with wake time. Only the grown-up button works.
- K9.2 Paused / outside play hours / empty: Learn tab works normally; Play tab shows the state.
- K9.3 States update live (realtime + 60 s refresh + local schedule clock ticking every 30 s).

### K10. Offline
- K10.1 The app opens and works from cache with no network. A slim banner shows "Offline. Minutes can only be added when you're online."
- K10.2 Practice runs offline and records nothing to the server; the result screen says so.
- K10.3 Spending works from the cached balance and syncs later (existing outbox); the schedule is enforced locally from the cached schedule and time zone.

### T1. Teaching tools (hidden by default)
- T1.1 Settings switch "Show teaching tools" adds a Classes tab.
- T1.2 Classes: list (name, code, number of children). "New class" sheet: name → shows the code large with "Copy code" and "Parents enter this code on their child's page".
- T1.3 Class page: code, roster (nicknames only), lessons in this class, "Add a lesson".
- T1.4 Add a lesson: title (≤ 60), reading text (paste, ≤ 5000), "Make questions" (free generator, 5 by default, 3–10), review list (edit prompt, choices, pick the correct one, delete), "Publish to {class}". One action creates the lesson as `published` and the class assignment.
- T1.5 Lessons can be deleted ("Remove from class" deletes the assignment; the lesson row stays for the author). No editing after publishing (add-only); to fix a mistake, remove and add again.
- T1.6 Parents add a child to a class on the child's page: "Join a class" with the code (existing `join_class`).

### S1. Realtime
- S1.1 Parent app subscribes to `children` (own), `time_requests` (own children), `activity_events` inserts (own children) and `devices` (own children). Child app subscribes to its `children` row and its `time_requests`.
- S1.2 Both apps refetch on focus/visibility change and every 60 s as a fallback.

### S2. Time zone correctness
- S2.1 Earning cap, activity days, weekly weeks, streaks and schedules use `profiles.timezone` of the child's owner. pgTAP: a family in `America/Los_Angeles` earning at 23:30 local and 00:30 local gets two separate days.

---

## 6. Screen inventory

Every screen has to answer its question in the first viewport on a 390×844 phone. States columns describe what renders instead of / in addition to content. Copy for every state is in DESIGN §3.5.

### 6.1 Parent app (`/parent/`)

| Route | Screen | Must answer | Loading | Empty | Error | Offline |
|---|---|---|---|---|---|---|
| `#signin`, `#signup` | Auth | How do I get in? | Button spinner | n/a | Inline under field, plain reason | "You're offline. Connect to sign in." button disabled |
| `#onboarding/1..3` | Onboarding | What do I set up, and how long left? | Skeleton for step 3 code | n/a | Inline, keep inputs | Step 3: "Connect to get a code" |
| `#today` | Today | Is anything waiting for me? What are my kids doing and how much time do they have? | Skeleton panels (shape of real panels, no shimmer) | No children → go to onboarding. Child with no activity: "Nothing yet today." | Banner "Couldn't load today. Try again" + retry | Last cached data + "Offline · as of {time}", actions disabled |
| `#requests` | Requests | What did they ask for and what did I say? | Skeleton rows | "No requests in the last 30 days." | Banner + retry | Cached list, buttons disabled |
| `#activity/{c}/{d}` | Activity log | What exactly happened on this day? | Skeleton rows | Per P7.5 | Banner + retry | Cached days only; others: "Not available offline" |
| `#week/{c}/{w}` | Weekly summary | How did this week go and what needs work? | Skeleton | "No practice this week yet." with last week link | Banner + retry | Cached or unavailable |
| `#child/{id}` | Child detail | How is this child doing, and where do I change their settings? | Skeleton | New child: "No practice yet. Results show here after the first set." | "Couldn't open {Name}." + back | Cached |
| `#child/{id}/rules` | Rules & schedule | What are the rules and when can they play? | Form skeleton | n/a | Save error inline in sticky bar: "Couldn't save. Try again." (keeps edits) | Read-only, sticky bar "Connect to save changes" |
| `#child/{id}/words` | Word list | Which words are they practising? | Skeleton | "No word list. Add this week's spelling words from school." | Inline | Read-only |
| `#child/{id}/videos` | Videos | What can they watch? | Thumb skeletons | Added: "No videos yet. Pick some from the library." | Inline; oEmbed failure silent fallback title | Read-only |
| `#child/{id}/devices` | Devices | Which devices are linked, are they active? | Skeleton | "No device linked yet." + Link button | Inline | Read-only, Link disabled |
| `#family` | Family | Who's in my family, what are the family settings? | Skeleton | (cannot be empty after onboarding) | Banner | Read-only |
| `#settings` | Settings | Account, teaching tools, privacy, delete | n/a | n/a | Inline | Read-only |
| `#classes`, `#classes/{id}`, `#classes/{id}/add` | Teaching | Which classes, what's in them, add a lesson | Skeleton | "No classes yet. Create one and share its code." | Inline | Read-only |

### 6.2 Child app (`/kid/`)

| View | Must answer | Loading | Empty | Error | Offline |
|---|---|---|---|---|---|
| Install first (iOS Safari only) | How do I put this on the Home Screen? | n/a | n/a | n/a | same |
| Link | What do I type, where do I get it? | Button spinner "Linking…" | n/a | Inline (K1.3) | Inline offline message, field still usable |
| Set PIN | What PIN do I choose? | n/a | n/a | "Those didn't match. Try again." | works offline |
| Boot (first sync) | Is it working? | Jar outline + "Getting things ready" (max 12 s) | n/a | "Couldn't reach the server." Try again / Link to a different family | same as error |
| Learn (home) | How many minutes do I have, what can I do to get more? | Never (cache-first) | No lessons: section hidden | Sync errors are silent; banner only when offline | Banner |
| Practice | What's the question, was I right, why? | "Getting your questions…" (≤ 1 s typical) | n/a | Token failure → practice continues as "practice only" with a notice | Notice at top: "Offline: practice only" |
| Results | How did I do, what did I get? | "Saving…" under score (≤ 4 s then "saved, will sync") | n/a | Rejected/too fast copy | Offline copy |
| Play hub | What can I play and for how long? | Never | No videos: "No videos yet. A grown-up can add some." | n/a | Videos need internet: tiles show "Needs internet" |
| Video player | How long do I have left? | "Loading video…" | n/a | Blocked / generic / no internet | "Videos need the internet." |
| Pairs / Toggle | Moves, level, time left | n/a | n/a | n/a | Work offline |
| Ask for more time | How much, why, did they answer? | Sending spinner | n/a | "Couldn't send. Try again." | Button disabled: "Connect to the internet to ask." |
| Bedtime | When can I use it again? | n/a | n/a | n/a | Local schedule |
| Grown-up sheet | (PIN) device settings | n/a | n/a | Wrong PIN: shake + "Wrong PIN." 5 wrong → 60 s wait | Unlink disabled offline |

---

## 7. Onboarding flow

```
Sign up ─► (email confirmation if the project requires it) ─► Step 1 Add your child
   ─► Step 2 Set the deal (preset + play hours/bedtime, time zone)
   ─► Step 3 Link {name}'s device (install steps, code, live "Linked" confirmation)
   ─► Today (first-time hint row: "Tip: when {name} asks for more time, it shows up here.")
```

- Total target time: under 3 minutes plus the time to install on the child device.
- Every step has Back (except step 1) and the step counter "Step 2 of 3".
- If the parent closes the app during onboarding, it resumes at the first incomplete step (step 1 done = a child exists; step 2 done = schedule saved; step 3 = `onboarded`).
- Install steps copy (step 3 and Devices sheet), iPhone/iPad tab:
  1. On {name}'s iPad or iPhone, open Safari and go to `{origin}/kid/`.
  2. Tap the Share button, then **Add to Home Screen**, then **Add**.
  3. Open **Minute Jar** from the Home Screen and type this code.
- Android tab: 1. Open Chrome and go to `{origin}/kid/`. 2. Tap ⋮ then **Add to Home screen** (or **Install app**). 3. Open it and type this code.
- Show the URL as copyable text plus a QR code of the URL (not of the code). Use the `qrcode` npm package (MIT) to render an SVG string; it is the only other new dependency allowed.

---

## 8. Child first run

1. Not standalone on iOS → Install first screen.
2. Link screen → code → success.
3. Set grown-up PIN (a grown-up does this; copy addresses the grown-up).
4. Home with "How it works" card (dismiss stores `device.seenIntro = true`): three short lines, see DESIGN §3.4.

---

## 9. Demo mode

Purpose: the deployed GitHub Pages site must be fully explorable with no backend and no sign-up, and must look like real use, while never being mistaken for real data.

| Aspect | Behaviour |
|---|---|
| When | (a) `VITE_SUPABASE_URL` unset → both apps are always in demo mode. (b) Backend configured → the landing page "Try the demo" opens `/parent/?demo=1`; the kid link screen has "Try the demo" too. `?demo=1` sets `localStorage['minutejar.demo.on'] = '1'`; "Exit demo" removes it and reloads. |
| Data | One JSON document in `localStorage['minutejar.demo.v1']`, versioned. Generated by `src/shared/demo/seed.ts` with a seeded RNG (seed fixed, dates relative to today) so screenshots are stable. |
| Family | Parent "Alex" (display name), time zone = the browser's. Children: **Maya**, grade 3 (band 2), colour teal; **Theo**, grade 1 (band 1), colour gold. Each has 14 days of history: weekdays 1–3 sets (Maya 70–95% accuracy, weakest skill "Subtracting with regrouping"; Theo 60–90%, weakest "Make 10"), 20–55 min of play per day with real library video titles, 2–3 past requests each (mixed outcomes), one bonus, one pause, one rules change. Maya has 1 device "Maya's iPad", Theo has "Family iPhone". Maya has a word list of 10 words. |
| Live moment | On first load of the demo, Maya has one **pending** request (10 min, "To finish my video") created 1 minute ago, so the first thing a visitor sees on Today is an approval card. |
| Both apps live | Both apps read/write the same document and broadcast changes on `BroadcastChannel('minutejar-demo')` (fallback: `storage` event). Approving in a parent tab fills the jar in a kid tab within 1 s. |
| Kid side | `/kid/?demo=1` is "Maya's iPad" by default; the grown-up sheet (no PIN in demo; it says "Demo: no PIN needed") can switch to Theo. Practice, results, play, ask-for-time all work; time spending is real-time. Requests in demo stay pending until answered in a parent tab; the waiting screen adds "Demo tip: open the parent app in another tab to answer." |
| Server rules in demo | The demo adapter implements the same rules as SQL (cap, pass mark, too-fast, schedule, request limits) using `src/logic/**` functions, so demo behaviour = real behaviour. |
| Label | A fixed 32 px strip at the top of every screen in both apps: "Demo · Sample family, saved only in this browser" with "Reset" and "Exit demo" (parent) / "Demo · {Child}'s device" with "Exit" (kid). Never dismissible. |
| Reset | Regenerates the seed document and reloads both tabs (broadcast). |
| No network | Demo makes no network calls except YouTube thumbnails/player when a video is opened, and fonts are local. |

---

## 10. Data and privacy posture

- **Children**: nickname (≤ 20 chars) + colour + grade band. No last name, birthday, photo, email, voice, location, contacts or free text. Children cannot type anything that is sent to the server except the pairing code. Request reasons are a fixed list.
- **Parents/teachers**: email (Supabase Auth), display name (≤ 40, shown to their kids and class), time zone.
- **What is stored about practice**: per set: subject, score, minutes, and per question the skill id, prompt, chosen and correct answer (all generated by the app or written by a teacher). Retained 120 days for activity detail; aggregate stats stay with the child row.
- **No analytics, no tracking, no ads, no third-party scripts** in either app. No Google Fonts CDN (fonts are self-hosted). The only third parties contacted: Supabase (the family's own project), YouTube thumbnails (`i.ytimg.com`) on screens that show videos, the YouTube IFrame API and `youtube-nocookie.com` player only after a child taps a video, and YouTube oEmbed when a parent pastes a link.
- **Deletion**: removing a child deletes all their rows (cascade). "Delete my account" deletes the auth user via an edge function and cascades everything they own.
- **Security model**: unchanged principles from ARCHITECTURE.md: RLS on every table, devices are anonymous auth users that can never become grown-ups, every `security definer` function checks ownership, all new tables are written only through RPCs.
- **Privacy page**: the Settings screen and the landing footer link to an in-app privacy summary (`/parent/#settings/privacy`, also reachable signed-out from the landing page as `/privacy.html` static page) containing the bullets above in plain language.

---

## 11. Explicitly cut

| Cut | Why | What happens to the code |
|---|---|---|
| Standalone mode (kid app with local settings and the on-device parent panel) | Two ways to run the kid app doubled the UI and confused setup; demo mode now covers "try without a backend". | Remove `localStore.ts`, `parentPanel.ts`, `parentLessons.ts`, `parent.ts` standalone views; keep `logic/store.ts` sanitizers used elsewhere. The kid app with no backend runs the demo adapter. |
| Bubble Pop | No skill, no end, babyish. | Delete. |
| Stars in the child UI | A second currency next to minutes is noise. | Column stays; not shown in kid app; parent sees accuracy instead. |
| Materials library, RAG search panel, "Write lesson with AI" | Teachers are secondary and add-only; AI is off. | Remove the UI routes (`materials.ts`, the AI button, search panel). Keep tables, edge functions and their tests untouched (dormant). |
| Lesson editing after publishing | Add-only teaching keeps it simple. | Builder becomes create-only. |
| Assigning lessons directly to a single child from the teacher side | Class-level only for teachers. Parents don't author lessons (they use the word list). | Hide UI; keep `assignments.child_id` support in SQL. |
| Push notifications | Needs a push service and VAPID signing server; out of scope tonight. | None. Revisit later (Web Push works for iOS Home Screen apps 16.4+). |
| Free-text anything from children | Privacy and moderation. | n/a |
| Emoji visuals in questions | Slop tell, inconsistent rendering. | Replaced by typed SVG visuals (section 14). |
| "Baby Shark"-style starter videos | Off-brand for 6–10. | Replaced by the curated library (section 15). |

---

## 12. Backend changes

New migration: `supabase/migrations/20261203000000_family.sql`. New pgTAP file: `supabase/tests/07_family.sql`. All new functions are `security definer set search_path = public` unless marked invoker, start by resolving the caller (`require_grownup()` or `device_child()`), and check ownership. All new tables: RLS on, `revoke all ... from authenticated, anon`, then grant only `select` where a policy exists. Error codes are raised as `raise exception '<code>' using errcode = 'P0001'` (existing convention, mapped by `friendlyError`).

### 12.1 `profiles` additions
```sql
alter table public.profiles
  add column timezone text not null default 'America/New_York',
  add column teaching boolean not null default false,
  add column onboarded boolean not null default false;
```
- Trigger `profiles_validate_tz` (before insert/update of timezone): raise `invalid_timezone` unless `exists (select 1 from pg_timezone_names where name = new.timezone)`.
- Grownups update these via the existing `profiles_update` policy (own row). Column grants: allow `display_name, timezone, teaching, onboarded`.

### 12.2 `children` additions
```sql
alter table public.children
  add column schedule jsonb not null default '{"v":1,"enabled":false,"schoolDays":[1,2,3,4,5],
     "school":{"playFrom":"15:00","playUntil":"19:30","bedtime":"20:00"},
     "free":{"playFrom":"08:00","playUntil":"19:30","bedtime":"20:30"},"wake":"07:00"}'::jsonb
     check (public.valid_schedule(schedule)),
  add column word_list jsonb not null default '[]'::jsonb check (public.valid_word_list(word_list)),
  add column locked_until timestamptz;
```
- `valid_schedule(s jsonb) returns boolean immutable`: object; `v = 1`; `enabled` boolean; `schoolDays` array of 0–7 distinct ints in 1..7; `school` and `free` objects each with `playFrom`, `playUntil`, `bedtime` matching `^([01][0-9]|2[0-3]):[0-5][05]$`; `playFrom < playUntil <= bedtime` (string comparison is valid for HH:MM); `bedtime` between `18:00` and `23:30`; `wake` same pattern between `05:00` and `09:30`; total size ≤ 600 bytes.
- `valid_word_list(w jsonb)`: array, length ≤ 30, every element a string matching `^[a-z][a-z''-]{1,19}$`, no duplicates.
- `valid_settings` gains optional key `subjects`: array of 1–4 distinct values from `math, spelling, reading, patterns`. Missing key = all four. Update `sanitizeSettings` in `src/logic/store.ts` identically (default all four) and its tests.

### 12.3 Time zone helpers
- `family_tz(p_child uuid) returns text stable`: `select p.timezone from children c join profiles p on p.id = c.owner_id where c.id = p_child`.
- `family_day(p_child uuid, p_at timestamptz default now()) returns date stable`: `(p_at at time zone family_tz(p_child))::date`.
- **Change `award_quest`**: replace `today := (now() at time zone 'utc')::date` with `today := family_day(cid)`. Existing `earned_date` values stay; the first award after deploy compares against the local day (a one-time reset at worst, acceptable).

### 12.4 `play_state(p_child uuid) returns json stable`
Implements the table in §4.2 with the child's schedule, `locked`, `locked_until`, `balance_seconds` and local time (`now() at time zone tz`). Day type: ISO weekday (`extract(isodow ...)`) in `schoolDays` → `school`, else `free`. Bedtime spans midnight: in bedtime if local time ≥ today's bedtime, or local time < wake (in which case the relevant bedtime is yesterday's, only the wake matters). Returns:
```json
{"can_play": false, "can_practice": true, "block": "after_window", "until": "2026-12-03T15:00:00Z"}
```
`until` is always when **play** can next start, as an absolute timestamptz: `after_window` = the next day's `playFrom`; `bedtime` = next wake. For `paused` = `locked_until` or null. For `before_window` = today's `playFrom`. For `empty` = null.
Not callable by clients directly (`revoke execute ... from authenticated, anon`); used inside `kid_state`, `today_overview`, `start_quest`, `request_time`.
The TypeScript mirror `src/logic/schedule.ts` exports `playState(input: {schedule, locked, lockedUntil, balanceSeconds, now: Date, timeZone: string}): PlayState` using `Intl.DateTimeFormat(..., {timeZone})` parts. Shared fixture file `src/logic/schedule.fixtures.json` (20 cases incl. DST change days and midnight spans) is used by the vitest suite; the pgTAP file repeats at least 8 of the same cases.

### 12.5 `quest_log` additions and `award_quest`
```sql
alter table public.quest_log
  add column passed boolean,
  add column detail jsonb check (detail is null or public.valid_quest_detail(detail));
update public.quest_log q set passed = q.correct >= least(4, q.total) where passed is null; -- backfill approximation
```
- `valid_quest_detail(d)`: array ≤ 20 of objects `{s: text ^[a-z0-9_.]{1,40}$, ok: boolean, q: text ≤ 140, a: text ≤ 80, c: text ≤ 80}`, no other keys, total ≤ 8 KB. Text fields must not contain `<` or `>`.
- New signature: `award_quest(p_quest uuid, p_correct int, p_detail jsonb default null) returns json`. Drop the 2-arg version in the same migration (the new one accepts 2-arg calls through the default). If `p_detail` is present, its length must equal `expected_total` and `count(ok = true)` must equal `p_correct`, else `invalid_input`. Stores `passed` and `detail`. Also inserts an `activity_events` row (kind `practice`, see 12.7). Also deletes this child's `activity_events` older than 120 days and `quest_log.detail` older than 120 days (set to null) with `limit`-style bounded deletes (`ctid in (select ... limit 200)`).
- Returned JSON adds `streak_days` (int) and `earned_today_seconds`.

### 12.6 `start_quest` changes
- Raise `bedtime` when `play_state(cid)->>'block' = 'bedtime'`.
- Raise `subject_off` when `p_subject <> 'lesson'` and the subject isn't in `settings.subjects` (when present).

### 12.7 `activity_events` (new)
```sql
create table public.activity_events (
  id bigserial primary key,
  child_id uuid not null references public.children (id) on delete cascade,
  at timestamptz not null default now(),
  ended_at timestamptz,                       -- play sessions only
  kind text not null check (kind in ('practice','play','bonus','request','decision','pause','resume',
                                     'pause_ended','rules','words','device_linked','device_unlinked')),
  actor text not null check (actor in ('child','parent','system')),
  actor_id uuid,                              -- parent profile id when actor = 'parent'
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 1500)
);
create index activity_events_child_at_idx on public.activity_events (child_id, at desc);
create index activity_events_play_idx on public.activity_events (child_id, kind, ended_at desc) where kind = 'play';
```
RLS: `activity_select` for select to authenticated using `owns_child(child_id)`. Restrictive no-device policy as for other tables. No insert/update/delete privileges for clients. Add to `supabase_realtime`.

`data` shapes (the client formats sentences from these; never store sentences):
| kind | data |
|---|---|
| practice | `{subject, lesson_id?, lesson_title?, correct, total, passed, seconds_awarded, capped, quest_log_id}` |
| play | `{type: 'video'|'game', ref: videoId|'pairs'|'toggle', title, seconds}` (+ `ended_at` column) |
| bonus | `{minutes}` |
| request | `{request_id, minutes, reason}` |
| decision | `{request_id, approved, minutes_requested, minutes_granted}` |
| pause | `{until: timestamptz|null, mode: 'hour'|'tomorrow'|'indefinite'}` |
| resume / pause_ended | `{}` |
| rules | `{changes: [{key, from, to}]}` (keys: minutesPerQuest, dailyMaxMinutes, questionsPerQuest, passMark, difficulty, subjects, schedule.enabled, schedule.school.playFrom, … flattened) |
| words | `{count}` |
| device_linked / device_unlinked | `{label}` |

Writers:
- `award_quest` → practice. `spend_time` → play (12.8). `add_bonus` → bonus (actor parent). `request_time` → request (child). `decide_request` → decision (parent). `set_pause` → pause/resume (parent). `pair_device` → device_linked (system). Devices delete trigger → device_unlinked.
- Trigger `children_audit` (after update on children, security definer): when `settings`, `schedule` differ → one `rules` event with the diff (computed by a helper `jsonb_diff_flat(old, new)`); when `word_list` differs → `words`; when `locked` flips by a direct update (not via `set_pause`, detected with a transaction-local setting `set_config('mj.via_rpc','1',true)` set by `set_pause`) → pause/resume with mode `indefinite`. `actor_id = auth.uid()`.
- `pause_ended`: written lazily: `play_state` cannot write (stable), so `kid_state` and `today_overview` check `locked and locked_until <= now()`, then `update children set locked = false, locked_until = null` and insert `pause_ended` (actor system).

### 12.8 `spend_time` change
New signature `spend_time(p_seconds int, p_batch uuid, p_kind text default null, p_ref text default null) returns int` (drop the old 2-arg one; defaults keep old callers working).
- `p_kind` in (`video`, `game`) or null; `p_ref` must be an 11-char video id present in the child's `videos` array, or `pairs` / `toggle`; otherwise ignored (still spends).
- Spending is always applied (time was actually used, even if it was synced late); blocking is the device's job using `play_state`.
- Play-session merge: find the latest `play` event for the child with the same `data->>'ref'` and `ended_at > now() - interval '120 seconds'`; if found, `ended_at = now()`, `data.seconds += spent`; else insert a new event with `at = now() - spent * interval '1 second'`, `ended_at = now()`, title from the child's `videos` (`'Pairs'`, `'Toggle'` for games).
- Client sends spend batches every 30 s while playing and on pause/exit (existing outbox), now with kind/ref.

### 12.9 `time_requests` (new)
```sql
create table public.time_requests (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  minutes int not null check (minutes in (5, 10, 15)),
  reason text not null check (reason in ('finish_video','finish_game','weekend','with_friend','something_else')),
  status text not null default 'pending' check (status in ('pending','approved','denied','expired','cancelled')),
  granted_minutes int check (granted_minutes between 1 and 60),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '10 minutes',
  decided_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null
);
create index time_requests_child_idx on public.time_requests (child_id, created_at desc);
create unique index time_requests_one_pending on public.time_requests (child_id) where status = 'pending';
```
RLS: select for `owns_child(child_id) or is_paired_child(child_id)`. No client writes. Add to `supabase_realtime`.
Helper `expire_requests(p_child)`: `update time_requests set status = 'expired' where child_id = p_child and status = 'pending' and expires_at <= now()`. Called at the start of every request RPC, `kid_state` and `today_overview`.

RPCs:
| RPC | Caller | Behaviour | Errors |
|---|---|---|---|
| `request_time(p_minutes int, p_reason text) → json {id, status, minutes, reason, created_at, expires_at}` | kid device | expire old; if a pending one exists, return it unchanged; requires `play_state` block in (`ok`,`empty`) and balance < 300 s; ≤ 5 requests per family-local day; inserts; logs `request` activity. | `invalid_input`, `not_now` (blocked or jar ≥ 5 min), `daily_limit` |
| `cancel_request(p_id uuid) → void` | kid device | own child's pending → `cancelled` | `not_found` |
| `decide_request(p_id uuid, p_approve boolean, p_minutes int default null) → json {status, granted_minutes, balance_seconds}` | owner | expire first; must be pending (else `not_pending`, returns current status in the error detail); approve: `granted = coalesce(p_minutes, minutes)` in 1..60, `balance = least(86400, balance + granted*60)`; sets status, `decided_at`, `decided_by`; logs `decision`. | `not_found`, `not_pending`, `invalid_input` |
| `list_requests(p_days int default 30) → setof json` | owner | all own children's requests in the window, newest first, with nickname | |

### 12.10 Pause
`set_pause(p_child uuid, p_mode text) returns json` (owner): `p_mode` in `hour` (until now + 1 h), `tomorrow` (next local wake time from the schedule, default 07:00), `indefinite` (until null), `off` (unlock). Sets `locked`, `locked_until`, logs pause/resume, returns the updated child row as json. The parent app uses this instead of updating `locked` directly.

### 12.11 Read models for the parent app
- `today_overview() returns json` (grown-up): expires requests and ended pauses for all own children, then returns `[{child: {id, nickname, avatar, settings, schedule, balance_seconds, locked, locked_until}, earned_today_seconds, sets_today, passed_today, correct_today, total_today, played_today_seconds, bonus_today_seconds, status: 'playing'|'practising'|'online'|'offline'|'no_device', status_detail: {title?, subject?}, last_seen, play_state, pending_request, streak_days, recent: [last 3 activity events]}]` ordered by `children.created_at` (new column, 12.13). One round trip for Today.
- `activity_feed(p_child uuid default null, p_day date default null) returns json` (grown-up): events for one or all own children for the family-local day (default today), newest first, max 300, each with `child_id`, `nickname`. Practice events include `detail` joined from `quest_log`.
- `weekly_summary(p_child uuid, p_week_start date) returns json` (owner; `p_week_start` must be a Monday else `invalid_input`):
```json
{ "week_start": "2026-11-30", "has_prev_data": true,
  "totals": {"sets": 14, "passed": 12, "correct": 61, "total": 70, "earned_s": 7200, "played_s": 6900, "given_s": 1200},
  "prev_totals": {"sets": 11, "passed": 9, "correct": 45, "total": 55, "earned_s": 5400, "played_s": 6000, "given_s": 600},
  "days": [{"date": "2026-11-30", "sets": 3, "passed": 3, "earned_s": 1800, "played_s": 1500}],   // 7 entries Mon..Sun
  "subjects": [{"subject": "math", "sets": 5, "correct": 22, "total": 25}],
  "skills": [{"skill": "math.sub100r", "correct": 4, "total": 9}],                                   // all with total ≥ 4, weakest first
  "videos": [{"id": "abc", "title": "…", "seconds": 1800}],                                          // top 3
  "requests": {"asked": 4, "approved": 3, "denied": 1},
  "streak_days": 6 }
```
- `child_insights(p_child uuid) returns json` (owner): `{subjects: [{subject, weeks: [{week_start, correct, total}] x4}], skills: [{skill, correct, total}] last 28 days total ≥ 4}`.

### 12.12 `kid_state` additions
Adds to `child`: `schedule`, `word_list`, `locked_until`. Adds top-level: `family: {timezone, parent_name}` (parent_name = owner's `display_name`, fallback "your grown-up"), `play_state`, `streak_days`, `earned_today_seconds` (family-local), `pending_request` (or null), `requests_today` (int), `server_now`. Runs `expire_requests` and the pause-ended check first.

### 12.13 Other
- `children.created_at timestamptz not null default now()` (missing today).
- `pair_device` logs `device_linked`; trigger `devices_after_delete` logs `device_unlinked`.
- Realtime publication: add `time_requests`, `activity_events`, `devices`.
- Edge function `delete-account` (Deno): `POST` with the caller's JWT; rejects anonymous users and device users (`403`); uses the service-role client (`SUPABASE_SERVICE_ROLE_KEY`, available to edge functions by default) to `auth.admin.deleteUser(uid)`; CORS via existing `_shared/cors.ts`; 3 calls/hour/user via `consume_rate`.
- `ALLOWED_ORIGINS` must include the GitHub Pages origin.

### 12.14 pgTAP coverage required (`07_family.sql`)
Time zone day split; `play_state` 8 fixture cases; `request_time` limits (one pending, 5/day, `not_now` when paused / bedtime / jar ≥ 5 min); `decide_request` only by owner, not by another parent or a device, idempotent `not_pending`; expiry; `set_pause` modes and lazy `pause_ended`; `spend_time` merge rule; `award_quest` detail validation (length, ok-count mismatch, html in text); `weekly_summary` totals on a fixture week; RLS: device can read its own requests but not `activity_events`; another parent can read nothing.

---

## 13. Client architecture (shared contracts: build first)

### 13.1 Files
```
src/shared/contracts.ts        ← all types below (no runtime code)
src/shared/api/parentApi.ts    ← interface ParentApi + createSupabaseParentApi()
src/shared/api/kidApi.ts       ← interface KidApi + createSupabaseKidApi()
src/shared/demo/seed.ts        ← deterministic seed document
src/shared/demo/demoStore.ts   ← localStorage document + BroadcastChannel
src/shared/demo/demoParentApi.ts, demoKidApi.ts   ← implement the same interfaces using src/logic/**
src/shared/ui/**               ← design-system components (DESIGN §13), used by both apps
src/shared/sound.ts            ← WebAudio sound kit (DESIGN §10), used by the kid app only
src/shared/icons.ts            ← lucide wrapper
src/logic/schedule.ts          ← playState() mirror + fixtures
src/logic/bank/**              ← question banks (section 14)
src/logic/videoLibrary.ts      ← curated library (section 15)
```
Rule: UI code never imports `supabase-js` directly; it receives a `ParentApi` or `KidApi`. `isDemo()` in `src/shared/demo/demoStore.ts` decides which implementation `main.ts` creates.

### 13.2 Contract types (`src/shared/contracts.ts`)
```ts
export type Subject = 'math' | 'spelling' | 'reading' | 'patterns'   // DB ids; UI names: Math, Words, Reading, Logic
export type GradeBand = 1 | 2 | 3                                     // K–1, 2–3, 4–5 (= settings.difficulty)
export type AvatarColor = 'blue' | 'purple' | 'teal' | 'green' | 'gold' | 'red'
export type HHMM = string                                             // "15:30"

export interface DayWindow { readonly playFrom: HHMM; readonly playUntil: HHMM; readonly bedtime: HHMM }
export interface Schedule {
  readonly v: 1; readonly enabled: boolean; readonly schoolDays: readonly number[]  // ISO 1..7
  readonly school: DayWindow; readonly free: DayWindow; readonly wake: HHMM
}
export interface Rules {            // = children.settings
  readonly minutesPerQuest: number; readonly dailyMaxMinutes: number
  readonly questionsPerQuest: number; readonly passMark: number
  readonly difficulty: GradeBand; readonly subjects: readonly Subject[]
}
export type PlayBlock = 'ok' | 'paused' | 'bedtime' | 'before_window' | 'after_window' | 'empty'
export interface PlayState { readonly canPlay: boolean; readonly canPractice: boolean; readonly block: PlayBlock; readonly until: string | null }

export type RequestReason = 'finish_video' | 'finish_game' | 'weekend' | 'with_friend' | 'something_else'
export type RequestStatus = 'pending' | 'approved' | 'denied' | 'expired' | 'cancelled'
export interface TimeRequest {
  readonly id: string; readonly childId: string; readonly minutes: 5 | 10 | 15; readonly reason: RequestReason
  readonly status: RequestStatus; readonly grantedMinutes: number | null
  readonly createdAt: string; readonly expiresAt: string; readonly decidedAt: string | null
}

export type ChildStatus = 'playing' | 'practising' | 'online' | 'offline' | 'no_device'
export interface ChildToday {
  readonly id: string; readonly nickname: string; readonly avatar: AvatarColor
  readonly rules: Rules; readonly schedule: Schedule
  readonly balanceSeconds: number; readonly locked: boolean; readonly lockedUntil: string | null
  readonly earnedTodaySeconds: number; readonly setsToday: number; readonly passedToday: number
  readonly correctToday: number; readonly totalToday: number
  readonly playedTodaySeconds: number; readonly bonusTodaySeconds: number
  readonly status: ChildStatus; readonly statusDetail: { readonly title?: string; readonly subject?: Subject }
  readonly lastSeen: string | null; readonly playState: PlayState
  readonly pendingRequest: TimeRequest | null; readonly streakDays: number
  readonly recent: readonly ActivityItem[]
}

export interface QuestionDetail { readonly s: string; readonly ok: boolean; readonly q: string; readonly a: string; readonly c: string }
export type ActivityItem = { readonly id: string; readonly childId: string; readonly nickname: string; readonly at: string } & (
  | { kind: 'practice'; actor: 'child'; data: { subject: Subject | 'lesson'; lessonTitle?: string; correct: number; total: number; passed: boolean; secondsAwarded: number; capped: boolean; detail: readonly QuestionDetail[] | null } }
  | { kind: 'play'; actor: 'child'; endedAt: string; data: { type: 'video' | 'game'; ref: string; title: string; seconds: number } }
  | { kind: 'bonus'; actor: 'parent'; data: { minutes: number } }
  | { kind: 'request'; actor: 'child'; data: { requestId: string; minutes: number; reason: RequestReason } }
  | { kind: 'decision'; actor: 'parent'; data: { requestId: string; approved: boolean; minutesRequested: number; minutesGranted: number } }
  | { kind: 'pause'; actor: 'parent'; data: { until: string | null; mode: 'hour' | 'tomorrow' | 'indefinite' } }
  | { kind: 'resume' | 'pause_ended'; actor: 'parent' | 'system'; data: Record<string, never> }
  | { kind: 'rules'; actor: 'parent'; data: { changes: readonly { key: string; from: unknown; to: unknown }[] } }
  | { kind: 'words'; actor: 'parent'; data: { count: number } }
  | { kind: 'device_linked' | 'device_unlinked'; actor: 'system'; data: { label: string } })

export interface WeeklySummary { /* mirrors weekly_summary JSON in camelCase */ }
export interface ChildInsights { /* mirrors child_insights JSON in camelCase */ }

export type Result<T> = { ok: true; data: T } | { ok: false; error: string; code: string | null }

export interface ParentApi {
  readonly mode: 'live' | 'demo'
  today(): Promise<Result<ChildToday[]>>
  activity(childId: string | null, day: string): Promise<Result<ActivityItem[]>>
  week(childId: string, weekStart: string): Promise<Result<WeeklySummary>>
  insights(childId: string): Promise<Result<ChildInsights>>
  requests(days?: number): Promise<Result<(TimeRequest & { nickname: string })[]>>
  decide(requestId: string, approve: boolean, minutes?: number): Promise<Result<{ status: RequestStatus; grantedMinutes: number | null }>>
  addBonus(childId: string, minutes: number): Promise<Result<number>>
  setPause(childId: string, mode: 'hour' | 'tomorrow' | 'indefinite' | 'off'): Promise<Result<void>>
  saveRules(childId: string, rules: Rules, schedule: Schedule): Promise<Result<void>>
  saveWords(childId: string, words: readonly string[]): Promise<Result<void>>
  /* existing: children CRUD, videos, devices, pairing codes, classes, lessons, profile */
  subscribe(onChange: (what: 'children' | 'requests' | 'activity' | 'devices') => void): () => void
}
export interface KidApi {
  readonly mode: 'live' | 'demo'
  /* existing KidStore surface (model, startQuest, completeQuest(with detail), spend(seconds, kind, ref), flush, refresh, onChange, stop) plus: */
  requestTime(minutes: 5 | 10 | 15, reason: RequestReason): Promise<Result<TimeRequest>>
  cancelRequest(id: string): Promise<Result<void>>
}
```
The existing `KidModel` gains: `playState`, `schedule`, `timeZone`, `parentName`, `streakDays`, `streakWeek: boolean[7]` (Mon–Sun this week, computed client-side from cached activity of passed sets), `wordList`, `pendingRequest`, `requestsToday`, `serverOffsetMs`. `stars` stays in the model but is unused by UI.

---

## 14. Practice content (curated banks)

All banks live in `src/logic/bank/` as pure TypeScript (no DOM), seeded-RNG friendly, unit-tested. Replace `content.ts` emoji content entirely.

### 14.1 Question shape (client-only fields added)
```ts
interface Question {
  prompt: string; choices: string[]; answer: string     // unchanged; lessons stay compatible with valid_question
  skill?: string                                        // e.g. 'math.sub100r'
  explain?: string                                      // ≤ 120 chars, shown after a wrong answer
  visual?: Visual                                       // typed, rendered as SVG by the kid app
  passage?: string                                      // reading
  speak?: string                                        // text for "Read to me" / spelling audio
  level?: 1 | 2 | 3                                     // within band
}
type Visual =
  | { kind: 'dots'; groups: number[] }                  // ten-frame style rows of dots, max 20
  | { kind: 'tenframe'; filled: number }                // make-10
  | { kind: 'clock'; h: number; m: number }             // analog clock face
  | { kind: 'fraction'; shape: 'bar' | 'circle'; parts: number; shaded: number }
  | { kind: 'array'; rows: number; cols: number }       // multiplication arrays
  | { kind: 'numberline'; from: number; to: number; step: number; mark?: number }
  | { kind: 'shapes'; items: ShapeToken[]; blank?: number }   // patterns; ShapeToken = {shape:'circle'|'square'|'triangle'|'diamond'|'hexagon', tone: 'math'|'words'|'reading'|'logic'|'ink', filled: boolean}
  | { kind: 'grid'; cells: (ShapeToken | null)[]; size: 3 }  // complete-the-grid
  | { kind: 'rect'; w: number; h: number; unit: 'cm' | 'm' | 'in' | 'ft' }  // area/perimeter
```

### 14.2 Skill catalogue (ids, plain names shown to parents, bands)
| Skill id | Parent-facing name | Band |
|---|---|---|
| math.count | Counting to 20 | 1 |
| math.add10 / math.sub10 | Adding within 10 / Subtracting within 10 | 1 |
| math.make10 | Making 10 | 1 |
| math.compare | Comparing numbers | 1 |
| math.beforeafter | Numbers before and after | 1 |
| math.add20 | Adding within 20 | 1 |
| math.shapes | Naming shapes | 1 |
| math.add100 / math.add100r | Adding 2-digit numbers / … with regrouping | 2 |
| math.sub100 / math.sub100r | Subtracting 2-digit numbers / … with regrouping | 2 |
| math.place | Place value (tens and ones, hundreds) | 2 |
| math.skip | Skip counting by 2s, 5s, 10s | 2 |
| math.time | Telling time to 5 minutes | 2 |
| math.mult5 | Multiplying by 2, 5 and 10 | 2 |
| math.mult10 | Multiplication facts to 10 × 10 | 2 |
| math.frac1 | Halves, thirds and fourths | 2 |
| math.evenodd | Even and odd | 2 |
| math.word1 | One-step word problems | 2 |
| math.mult12 | Multiplication facts to 12 × 12 | 3 |
| math.mult2x1 | 2-digit × 1-digit | 3 |
| math.div | Division facts | 3 |
| math.fracequiv | Equivalent fractions | 3 |
| math.fraccomp | Comparing fractions | 3 |
| math.decimal | Tenths and hundredths | 3 |
| math.round | Rounding to 10 and 100 | 3 |
| math.area | Area and perimeter | 3 |
| math.word2 | Two-step word problems | 3 |
| words.sight | Sight words | 1 |
| words.spell | Spelling | 1–3 |
| words.list | Word list from home | 1–3 |
| words.rhyme | Rhyming words | 1 |
| words.plural | Plurals | 2 |
| words.synonym / words.antonym | Words that mean the same / the opposite | 2–3 |
| words.homophone | Sound-alike words (there/their) | 2–3 |
| words.prefix | Prefixes and suffixes | 3 |
| words.context | Word meaning from a sentence | 3 |
| read.detail | Finding details | 1–3 |
| read.sequence | Order of events | 1–3 |
| read.feel | How characters feel | 1–2 |
| read.infer | Reading between the lines | 2–3 |
| read.vocab | Words in context | 2–3 |
| read.main | Main idea | 2–3 |
| read.fact | Facts from nonfiction | 2–3 |
| logic.pattern | Shape patterns | 1–3 |
| logic.numseq | Number patterns | 1–3 |
| logic.odd | Odd one out | 1–3 |
| logic.grid | Completing a grid | 2–3 |
| logic.balance | Balance puzzles | 2–3 |
| logic.deduce | If–then reasoning | 3 |
| lesson | Teacher lesson | all |

The parent-facing names live in `src/logic/bank/skills.ts` (`SKILL_NAMES: Record<string, string>`); unknown ids display as "Other practice". The same file exports `SKILL_HINTS: Record<string, string>`: one concrete at-home tip per skill (≤ 120 chars, e.g. `math.sub100r`: "Try it with real objects: 52 − 17 is easier with 5 bundles of ten and 2 singles."), shown on the weekly summary under "Worth practising".

### 14.3 Minimum bank sizes (unit tests enforce them)
| Bank | K–1 | 2–3 | 4–5 |
|---|---|---|---|
| Math | generators for every band-1 skill, ≥ 3 levels each | every band-2 skill | every band-3 skill |
| Word problems (templates) | n/a | ≥ 30 templates | ≥ 30 templates (two-step) |
| Spelling words (each with 3 hand-written misspellings) | 100 sight/CVC words | 150 | 150 |
| Synonym/antonym/homophone/plural/prefix items | 30 (rhyme) | 80 | 80 |
| Reading passages | 24 × 2 questions | 24 × 3 questions | 24 × 3 questions (≥ 12 nonfiction) |
| Logic items/generators | pattern, numseq, odd: generators | + grid, balance | + deduce (≥ 40 hand-written) |

### 14.4 Wrong-answer rules (the most important content rule)
Every distractor must be an answer a real child would give. Never random numbers, never absurd options.

Math distractor recipes (generators pick 3 distinct, non-negative, ≠ answer; fall back to ±1/±2 only if a recipe yields nothing):
| Skill | Distractors |
|---|---|
| add10, add20, add100 | answer ± 1 (counting error), a − b (wrong operation), the larger addend + 10 when b < 10 (tens confusion) |
| add100r | sum without carrying (52 + 29 → 71), carry added twice (91), answer ± 10 |
| sub100r | the regrouping bug: subtracting smaller-from-larger in the ones column, or borrowing without reducing the tens (both give 52 − 17 → 45; dedupe), then answer − 10 (25), then answer ± 1 |
| place | swapped digits (47 ↔ 74), digit value vs place (the 4 in 347 → "4" vs "40" vs "400") |
| mult5, mult10, mult12 | a × (b ± 1), a + b, neighbouring fact (a ± 1) × b |
| mult2x1 | for 23 × 4 (= 92): ones not multiplied (80 + 3 = 83), ones product dropped (80), digit products written side by side (8 and 12 → 812), answer ± 10 |
| div | answer ± 1, divisor × dividend confusion (the product), remainder-ignorance variant |
| frac1, fracequiv, fraccomp | counted unshaded parts (2/4 shaded → "2/2"), larger denominator = larger fraction (1/8 > 1/3), added numerators and denominators (1/2 + 1/4 → 2/6) |
| decimal | 0.5 vs 0.05 place confusion, longer decimal = bigger (0.25 > 0.3) |
| round | rounded the wrong way at 5, rounded to the wrong place |
| time | swapped hands (3:45 vs 9:15), read minute hand as the number it points to (3:09 for 3:45) |
| area | gave perimeter for area and vice versa, added only two sides |
| word1, word2 | used the wrong operation, did only the first step, used a number from the story that isn't needed |

Every math item carries `explain`, written as one concrete line, e.g.:
- add100r 47 + 38: "7 + 8 = 15, so write 5 and carry 1 ten. 4 + 3 + 1 = 8 tens. 85."
- sub100r 52 − 17: "You can't take 7 from 2, so trade a ten: 12 − 7 = 5, then 4 − 1 = 3. 35."
- mult10 6 × 7: "6 × 7 is 6 groups of 7: 7, 14, 21, 28, 35, 42. 42."
- fraccomp 1/3 vs 1/8: "Cutting into 8 pieces makes smaller pieces than cutting into 3. 1/3 is bigger."

Words:
- Spelling misspellings are hand-written per word from real error types: vowel teams (rain → rane, rayn), silent letters (knife → nife), doubled consonants (rabbit → rabit), schwa (pencil → pencel), -tion/-sion, ie/ei, homophone confusion. Example entries: `because: ['becuase', 'becaus', 'becoz']`, `friend: ['freind', 'frend', 'friennd']`, `said: ['sed', 'siad', 'sayd']`, `which: ['wich', 'whitch', 'whech']`, `beautiful: ['beatiful', 'beautifull', 'butiful']`.
- K–1 sight words use audio: prompt "Which word is this?" with "Hear it" auto-played; choices are 3 visually similar real-or-near words (was / saw / was → was, saw, wos).
- Word-list words (parent supplied) get generated misspellings with the existing `misspell()` plus a vowel-team swap rule; filtered so no misspelling is itself a real word in the bank.
- Meaning items: the prompt uses the word in a sentence. "Which word means almost the same as **huge** in: 'The whale was huge.'" Choices: enormous (answer), heavy (related but wrong), wet (from the sentence world), tiny (antonym; only as a distractor in synonym items, never in antonym items).

Reading:
- Lengths: K–1 2–4 sentences, 20–40 words, decodable vocabulary; 2–3 50–90 words; 4–5 100–160 words.
- Question mix per passage: at least one literal (`read.detail`), one sequence or feeling (K–1, 2–3) or inference/main idea (2–3, 4–5).
- Distractors: one detail that is in the passage but answers a different question; one plausible-but-not-stated option; one partially right option. Similar length to the answer (±40%). Never "All of the above".
- Content rules: everyday settings, diverse first names from a fixed pool of 40 (no famous people, no brands, no holidays tied to one religion, no scary/violent content, no food shaming, no gender-role stereotypes). Nonfiction (2–3, 4–5): animals, weather, space, how things work, maps, body; facts must be correct and boring-true (no "fun facts" that are myths).
- Bar-setting example (band 2):
  > Passage: "Ana planted three bean seeds in a cup of soil. She put the cup on the windowsill and watered it every morning. After six days, two small green shoots pushed up through the soil. The third seed never came up."
  > Q1 (read.detail) "Where did Ana put the cup?" — **On the windowsill** / In the garden / Under her bed / Next to the sink
  > Q2 (read.sequence) "What happened after six days?" — **Two shoots came up** / Ana planted the seeds / Ana watered the cup / All three seeds grew
  > Q3 (read.infer) "Why did Ana water the cup every morning?" — **Seeds need water to grow** / The cup was dirty / She liked the sound / The soil was too wet

Logic:
- Shape patterns (AB, AAB, ABB, ABC, AABB, growing patterns for band 3) rendered as `shapes` visuals; the answer and distractors are shape tokens; choices render as the shape (with an accessible label, e.g. "blue circle").
- Number patterns: +n, −n (band 1: steps 1, 2, 5, 10); band 2 adds steps to 25 and alternating +a/+b; band 3 adds ×2, ×3 and squares.
- Odd one out: by shape, colour, fill, number property (even/odd, multiple of 5).
- Balance (band 2–3): "2 circles weigh the same as 1 square. How many circles weigh the same as 3 squares?" with an SVG balance.
- If–then (band 3), hand-written: "All the red boxes have a ball inside. This box has no ball. What colour can it NOT be?" — **Red** / Blue / Green / Yellow.

### 14.5 Selection and adaptivity
- A set of N questions picks skills round-robin across the band's skills for that subject, but 40% of slots go to the weakest skill (lowest accuracy over this device's last 20 answers in that subject, stored in `localStorage['mj.skillstats.{childId}']`).
- Level within band: per subject; starts at 1; after a set ≥ 90% correct, level + 1 (max 3); after a set < 60%, level − 1 (min 1). Stored per child on the device.
- No question repeats within a set; reading never repeats a passage within the last 5 sets (stored order, existing approach).

### 14.6 Teacher lessons
Keep `generateLessonQuestions` (fill-in-the-blank). Lesson questions get `skill: 'lesson'` and no explanation field (teachers don't write explanations); a wrong answer shows "The answer is {correct}."

---

## 15. Curated video library

`src/logic/videoLibrary.ts` exports `LIBRARY: { id, title, category, bands: GradeBand[], minutes }[]` with **at least 36 videos**, 6 per category: Science, Nature & animals, Math, Stories & reading, Art & making, How things work. Channels to draw from (all long-standing, child-appropriate, embeddable): SciShow Kids, Crash Course Kids, National Geographic Kids, Numberblocks (K–1 math), Art for Kids Hub, Storyline Online, PBS KIDS (e.g. Wild Kratts clips), Peekaboo Kidz (Dr. Binocs), TED-Ed (band 3 only).
- **Do not hand-type video ids from memory.** The engineer collects ids from the channels, then a script `scripts/verify-videos.mjs` calls `https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v={id}` for every entry; it fails (exit 1) on any non-200, writes the real title back, and is run in CI before build (`npm run verify:videos`, network allowed in CI; skip with a warning when offline locally).
- Default videos for a new child: 8 from the library matching the band. Replace the `children.videos` column default in the migration with an empty array and let the client add defaults at child creation (so the SQL never hard-codes ids).

---

## 16. iPhone / iPad deployment (free)

1. GitHub Pages (existing workflow). Supabase free project. Set repository variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Add the Pages origin to Supabase Auth redirect URLs and to `ALLOWED_ORIGINS`.
2. Separate manifests so each Home Screen icon opens the right app: `kid/manifest.webmanifest` (`name: "Minute Jar"`, `short_name: "Minute Jar"`, `start_url: "./"`, `scope: "./"` relative to `/kid/`, `display: "standalone"`, `background_color: "#F5F6F3"`, `theme_color: "#F5F6F3"`) and `parent/manifest.webmanifest` (`name: "Minute Jar for parents"`, `short_name: "MJ Parents"`, same pattern, `theme_color` `#FFFFFF`). Remove `fullscreen` (iOS ignores it).
3. iOS needs PNG icons: `apple-touch-icon` 180×180 PNG per app (`kid/apple-touch-icon.png`, `parent/apple-touch-icon.png`), plus 192 and 512 PNG in manifests (generate from the SVG sources in DESIGN §1 with a one-off script using `sharp` as a devDependency; commit the PNGs).
4. In each `index.html`: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, `<meta name="apple-mobile-web-app-capable" content="yes">`, `<meta name="apple-mobile-web-app-status-bar-style" content="default">`, `<meta name="apple-mobile-web-app-title" content="Minute Jar">` (parent: "MJ Parents"), `<meta name="theme-color" ...>`, `<link rel="apple-touch-icon" href="./apple-touch-icon.png">`.
5. Service worker: bump cache to `minutejar-v1`, add fonts and icons to the precache list, keep the network-first rule.
6. Supabase free projects pause after a week with no activity; the README must say so and how to resume (dashboard → Restore). The demo mode keeps the public site useful regardless.
7. Lock-down: Guided Access (iOS) and App pinning (Android) instructions in the Devices screen (DESIGN copy).

---

## 17. Build order and definition of done

1. **Contracts + logic** (shared): `contracts.ts`, `schedule.ts` + fixtures, bank skeleton + skill catalogue, `sanitizeSettings` with subjects. Tests first.
2. **Backend**: migration + pgTAP. `npm run db:test` green.
3. **Design system** (`src/shared/ui`, tokens CSS, fonts, icons, sound kit). Both app engineers start screens only after tokens and core components exist; until then they build against the contracts with the demo adapter.
4. **Demo adapter + seed** (both APIs).
5. In parallel: **Parent app** screens in this order: Today → requests → pause → rules & schedule → activity → week → child detail → onboarding → devices → videos → word list → family/settings → teaching. **Child app**: link/install/PIN → Learn → practice + results → play hub → player → Pairs → Toggle → ask for time → locked/bedtime → offline.
6. **Content**: banks to the minimum sizes; video library + verify script.
7. **Deploy**: manifests, PNG icons, SW, README.

Done means: `npm test` (≥ 80% coverage on `src/logic/**` and `src/shared/api/**`), `npm run build`, `npm run db:test` all green; Playwright E2E for P2, P4/K8 (demo mode, two pages), K3; every screen passes the DESIGN §17 slop checklist and the §16 accessibility rules on a 390×844 viewport and on a 1280×800 viewport; the deployed demo works on an iPhone from the Home Screen.
