# Round 2 critique: parent experience

Critic: parent-experience seat (4-critic council). Build reviewed: the live GitHub Pages site deployed today, https://reyaan123.github.io/kid-quest/ (landing, `/parent/?demo=1`, `/kid/?demo=1`), Thu Dec 3 2026, about 10:40 am to 11:50 am local time. Repo HEAD `edd38fa` (clean tree).

Method:
- Chrome DevTools MCP. Parent app on an emulated iPhone (390x844, iOS Safari UA, light scheme). Child app on an emulated iPad (820x1180, iPad Safari UA) in the same browser context, so both share the demo family.
- I did real tasks as three parents and counted every tap. Times are estimated human times, built from the counted steps plus reading load, not automation time.
- No account was created on the cloud backend. Three flows need sign-up or sign-in details typed into a form: the invited grandparent, the clean first-run onboarding and the second child. I ran those in demo mode (in-browser fake backend) on a local build of the same commit, `localhost:5195`. Every screen I compared against the live site matched. Everything else ran on the live site.
- Not exercised: real email confirmation, a real invite link opened on a second phone, push (there is none), and deleting a real cloud account.
- Screenshots: `shots/parent-*.png`.

Personas:
- **(a) Busy working parent** of a 7-year-old. Gives setup 2 minutes, then checks once a day from the phone.
- **(b) Skeptical, privacy-conscious parent** of two (7 and 10). Has used Screen Time and Family Link.
- **(c) Less tech-savvy grandparent**, invited as a second grown-up with "Requests only".

---

## 1. Score

| | Round 1 | Round 2 | One-line reason |
|---|---|---|---|
| **Overall** | 3.5 | **5.5 / 10** | Big real progress: setup is real, the video shelf is right, lock-down is part of setup, and most round-1 majors are fixed. But the headline job, answering requests from your phone, still fails by default. The two most trust-sensitive new features don't do what they say: "Undo" after Give, and "Requests only can't see practice details". |
| (a) Busy parent, 7-year-old | 4 | 5.5 / 10 | Setup works end to end with good defaults and a clear lock-down step. But it takes about 7 minutes plus Screen Time, against "about 3 minutes" on the landing page. New children default to "let requests run out", so a once-a-day parent still misses every request unless they find a per-child setting. Today then hides what happened to those requests. |
| (b) Skeptical parent of two | 3 | 5 / 10 | The second child now gets the same rules and grade-matched videos. There is a play limit, carry-over, holidays and an export. But: the privacy page still names no operator and no private contact. "Requests only" grown-ups can read every question and answer. "Undo" after Give shows the child a gift and then silently takes it. Undone gifts still count as "given". Defaults allow unlimited play per day. Every family-wide setting has to be set twice. |
| (c) Grandparent, Requests only | 3 | 5.5 / 10 | The invite-and-join path is genuinely good: 5 taps for the parent, about 2 minutes for Grandma, and a clear "You joined Alex's family" with the role explained. But Grandma gets no Undo at all after a mis-tap on Give. The child is told "Alex gave you 10 minutes" when Grandma did. Her own screen falsely says "Your kids see your name". The Week tab is a dead end. "Delete my account" says it removes "your children's profiles". |

---

## 2. What is genuinely good (keep it)

- **The landing page is honest now.**
  - "Set up as a parent" opens the real "Create your account" form. "Try the demo" is separate and says it lives only in this browser (`parent-01`, `parent-03`).
  - The facts row answers price, ages and devices, and the page says Minute Jar doesn't control other apps.
- **Onboarding is a real, guided path** (`parent-47`..`parent-50`):
  - Name and grade, then a deal preset with a plain schedule sentence: "On school days, Leo can play 3:00–7:30 pm. Bedtime 8:00 pm…".
  - 8 grade-matched videos pre-ticked.
  - A live "Linked: iPad. One more step: keep Leo inside Minute Jar."
  - A lock-down step with the exact Screen Time domains to allow. Round-1 B1, B3 and B4 were all addressed here.
- **The curated library.** Grade-banded, 1-tap add, "Show all grades". A grade-5 second child automatically gets 8 grade 4–5 titles: Crash Course Kids, NASA Space Place, mathantics, TED-Ed (`parent-32`, Ava's Videos page).
- **"No" is a true hold-back.** The child never sees a No that you undo. The toast says "Maya's request is back." This is the model the rest of the app should copy.
- **Answer with a note works end to end.** The child sees "Alex says: Do a set first. You can still practice to add minutes." with a Practice button (`parent-19`, `parent-20`).
- **Rules** (`parent-24`..`parent-28`):
  - Bedtime is its own switch.
  - "Minutes you give don't lift the limit" is stated next to the play limit.
  - No-school days use a date-range sheet that shows "12 days".
  - "When you don't answer in 10 minutes" offers three clear choices.
  - The save bar is one row, and saving says what happens now: "Saved. Right now: Play opens 3:00 pm."
- **Second grown-up.**
  - The parent creates an invite in 4 taps: role, code, Share.
  - The invitee path goes link → account → join, then "You joined Alex's family · Requests only · Can answer requests, give minutes and pause play" (`parent-41`).
  - Locked controls explain themselves in place: "Rules, words, videos and devices are changed by a grown-up with full access."
  - The parent's Activity names the actor: "Grandma gave 10 minutes" (`parent-46`).
- **Honest numbers where round 1 failed.**
  - Week compares the same days of last week (M6).
  - Activity time ranges add up (M13).
  - Play stops at a pause. "Played Pairs · 11:44–11:45" was followed by "You paused play" and no further play row (M2).
  - After a pause, Today says "Online, not playing" next to "Paused until…" (M1).
- **Deletion and export.**
  - Deleting the account ends on "Everything is deleted", listing "2 children and all of their history" and "2 linked devices (they go back to the link screen)" (`parent-54`).
  - Download my data produces one complete file: profile, children with settings, devices, 46 sets with every question, requests, 133 activity rows and members.
- **Word list.** The "Will be saved as" chip preview, and "Numbering and headings were left out." "Wednesday" keeps its capital and "ice cream" stays one item (`parent-31`).
- **Help exists.** Settings → "How Minute Jar works" has the six Q&As round 1 asked for.

---

## 3. Task table

Taps are counted on the phone; "kid" taps are on the child's device.

| # | Task | Persona | Time | Taps | Result | Friction notes |
|---|---|---|---|---|---|---|
| 1 | Understand the product from the landing page | a | 40 s | 0 | Success | The facts row and the "doesn't control other apps" note answer the round-1 questions. "Setup: about 3 minutes" is not true (task 3). The example card's "Earned 45 of 60 · 4 sets" sits next to "+10 min" sets. |
| 2 | Start a real setup | a | 10 s | 1 | Success | Opens the real sign-up form (`parent-03`). Not submitted, because no cloud accounts were allowed. There is no privacy or terms link on the form. |
| 3 | First setup: account, child, deal, videos, link device, lock down | a | about 7 min (phone 2 min, kid iPad 3 min, reading 2 min); +5 min to do the Screen Time recipe | phone 8 + typing; kid 5 + 34-character URL + 8-character code | Success, but over budget | 5 steps (PRODUCT §7 planned 3). No QR code, although §7 specifies one. The parent types `reyaan123.github.io/kid-quest/kid/` on the child's iPad or uses the Share button. The code auto-submits and the parent screen flips to "Linked" by itself, which is good. Onboarding never asks "if you don't answer", and never mentions a play limit or carry-over. |
| 4 | Add a second child (grade 5) | b | 30 s | 4 + name | Success | "Same rules and schedule as Leo" is on by default (M5 fixed). It lands on her Devices page. 8 grade 4–5 videos are already added. |
| 5 | Answer a request: Give, then Undo | a | 3 s | 1 + 1 | **Misleading** | Undo is a take-back. The child already got "Alex gave you 10 minutes" and then loses them silently. History still says "Gave 10 min" (H2). |
| 6 | Say no with a note, then undo a No | a | 5 s | 2 (+1 Undo) | Success | "No · Do a set first" reaches the child with a Practice button. Undo of No really restores the request. |
| 7 | Take 10 minutes back for a consequence | a | 15 s | 5 from Today | Partial | Today → child → Take minutes back → 10 → Consequence → Take back. No Undo. The child gets no message and the jar just drops (H5). |
| 8 | Set bedtime, a daily play limit and holidays | a | about 2 min | about 12 | Success | Clear. But per child only: with two kids, every holiday is entered twice. "Daily limit 60 min" and "Daily play limit" sit on the same screen and mean different things (M11). |
| 9 | Add this week's spelling words | a | 45 s | 3 + paste | Partial | Numbering and headings are stripped well. The note line "Test on Friday!" saved "Test" and "on" as spelling words (M13). |
| 10 | Add a video | b | 20 s | 3 | Success | Library tile, one tap. |
| 11 | Invite Grandma as Requests only | a | 40 s | 5 + share sheet | Success | Family → Invite a grown-up → Requests only → Create invite code → Share invite. The code has a 24-hour expiry and a "Cancel this code" option. |
| 12 | Grandma joins and helps | c | about 2–3 min | 3 + name, email and password | Success (demo) | Link → "You're invited to help with a family" (whose family isn't named) → Create account → Join family → "You joined Alex's family". A real backend may add an email-confirmation hop (not tested). |
| 13 | What can Grandma do? | c | — | — | Mixed | She can answer requests, give minutes (no Undo), add +10 any number of times, pause, resume and see Today and Activity. She can't take back, edit rules, link devices, or see Week ("The week summary is private"). She **can** open every practice set and read each question and answer (H3, `parent-56`). |
| 14 | Find what the child practiced this week | a | 20 s | 1–2 | Success | Week: same-days comparison, subjects, "Worth practising", most watched. |
| 15 | Rename a device | b | 20 s | 4 + typing | Success | Child → Devices → Rename → Save. |
| 16 | Pause for dinner (2 kids) | a | 5 s | 2 ("Pause all") | Success | The card says "Paused until 12:46 pm", the row says "until 12:45 pm" and the child is told 12:45 (M16). |
| 17 | Get help | c | 30 s | 3 | Partial | Family → Settings → How Minute Jar works. The questions are good. "Ask a question" points to a public GitHub repo. |
| 18 | Export my data | b | 15 s | 3 | Success | `minute-jar-2026-12-03.json`, 107 KB, complete. Raw JSON only, and the email address the privacy page says is kept is missing (L18). |
| 19 | Delete my account | b | 30 s | 4 + type "delete" | Success, with a caveat | Good receipt screen. Changing the hash afterwards (Safari Back) re-renders the deleted family from memory until a reload (M14). |

---

## 4. Round-1 findings: status

| Round 1 | Status | Evidence / what's left |
|---|---|---|
| B1 Setup loops into the demo | **Fixed** | Separate real sign-up and "Try the demo" (`parent-01`, `parent-03`). |
| B2 Requests only reach a parent staring at the app | **Still broken** (mitigation only) | No push and no Home Screen card. Auto-answer exists, but it is per child, off by default ("Let it run out") and not offered in onboarding. The child is still told "ask in person" (new B1). |
| B3 Toddler videos, no library | **Fixed** | Curated, grade-banded library, an onboarding pick step and band defaults per child (`parent-32`). |
| B4 Containment implied | **Mostly fixed** | Onboarding step 5 with the Screen Time recipe and Guided Access, and "Not yet" on Devices (`parent-50`). The status is self-reported, there is no Today hint, and "add www.youtube.com too" reopens YouTube in Safari (L21). |
| M1 Status line contradicts reality | **Fixed** (as tested) | After a pause: "Online, not playing" plus "Paused until…" (`parent-52`). |
| M2 Play logged in blocked hours | **Fixed** (as tested) | Pairs 11:44–11:45, pause at 11:45, no later play row. |
| M3 No undo, no take-back | **Partly fixed** | Undo on No, +10 and Clear list. A take-back exists. But Give's "Undo" is a take-back (H2), the take-back has no undo (H5), and Grandma has no undo at all. |
| M4 No second grown-up | **Fixed, with defects** | Invites, roles, named actors in the parent log. But the role leaks practice details (H3), the child names the wrong grown-up (M8), and roles can't be changed (M9). |
| M5 Second child gets no schedule | **Fixed** | "Same rules and schedule as Leo" on by default (`parent-51`). |
| M6 Week punishes a week in progress | **Fixed** | "So far this week (Mon–Thu)", compared with the same days. |
| M7 Word parsing mangles lists | **Mostly fixed** | Numbering, headings, capitals and two-word items are handled. Sentence lines still become words (M13). |
| M8 Privacy copy contradicts itself, no operator | **Partly fixed** | The YouTube line is honest, and export and a consent line were added. Still no operator, private contact or data region. "Supabase database (hosted Postgres)" is jargon (H6). |
| M9 No help, jargon | **Mostly fixed** | Help page; "Grades 2–3", "Any time, no schedule", "Eastern Time · New York". There is no "?" next to Earned or the jar, the contact is GitHub, and there is new jargon (two "daily limits"). |
| M10 Today too long, Pause buried | **Mostly fixed** | "Pause all", +10 and Pause in each panel, merged request rows. |
| M11 Can't answer with intent | **Partly fixed** | Notes including "Do a set first". No middle amount, and only one give-with-note (M12). |
| M12 Incoherent demo | **Mostly fixed** | The seeded request follows real play ("Played 29 min today"). The landing example's arithmetic is off (L19). |
| M13 Time ranges don't add up | **Fixed** | "18 min played · 10:58–11:16 am". |
| M14 Requests history unreachable | **Fixed** | "All requests · Last 30 days" on Today (`parent-16`). |
| M15 Deletion has no proof | **Partly fixed** | Receipt screen (`parent-54`). Stale family on Back (M14). The child device can't be verified in the demo (it reseeds). |
| Minor 1 Inert landing buttons | Fixed | Captioned "Example." and the buttons are muted. |
| Minor 2 Landing basics | Mostly fixed | Facts row added; "Setup about 3 minutes" is inaccurate (M10). |
| Minor 3 Pause options and times | **Still broken** | Still no 30 min or "until a time". The card and the log disagree by 1 minute. The day label was added ("Until 7:00 am Fri morning"). |
| Minor 4 Generic device label | Fixed | Rename on Devices. Still no naming prompt at link time. |
| Minor 5 Week copy | Partly fixed | "You gave 35 min" is fixed. "1 ran out or was cancelled" remains. |
| Minor 6 "Worth practising" threshold | Not re-checked | — |
| Minor 7 Subjects window label | Not re-checked | — |
| Minor 8 Spelling log wording | **Still broken** | "Spell the word: whisper · Picked whisper" (`parent-56`). |
| Minor 9 No time per set | Partly fixed | New sets carry a duration; seeded sets show none. |
| Minor 10 Rules: bedtime switch, "right now", holidays | Fixed | `parent-25`..`parent-28`. |
| Minor 11 Onboarding gaps | Partly fixed | "A set is 5 questions…" is explained. Still no QR code and no "+ Add another child" in step 1. |
| Minor 12 No Home Screen prompt | **Still missing** | Nothing in the parent app asks for it. |
| Minor 13 Child jar lags after approval | Still seen (background tab) | The dialog said "12 minutes" while the chip read 2:20. It caught up once dismissed (`parent-35`). |
| Minor 14 Hoarding | Partly fixed | A play limit and carry-over exist, but both are off by default (H4). |
| Polish 1 Pill wrapping | Not re-checked | — |
| Polish 2 Child-facing words in the log | Fixed | "You said no to Maya." |
| Polish 3 Tall save bar | Fixed | One row. |
| Polish 4 Demo strip truncation | Fixed | "Demo · sample family · Reset · Exit demo". |
| Polish 5 Hyphen vs minus | Not re-checked | — |
| Polish 6 Request toast vanishes | Partly fixed | 15 s on Today, 20 s elsewhere, with a "View" action; the badge remains. |
| Polish 7 "Live" dot | Fixed | Replaced by "Online, not playing". |

---

## 5. New findings

Severity: **BLOCKER** (a parent gives up or is misled about safety), **HIGH** (a core job fails or trust breaks), **MEDIUM**, **LOW**. Fix paths are under `src/parent/` unless stated.

### BLOCKER

**B1. Requests still die unseen by default (round-1 B2, now only partly mitigated).**
- **Screen:** Today; Rules › "When you don't answer in 10 minutes"; the child's "Ask for more time".
- **Steps:**
  1. Create a new family and finish onboarding (`parent-47`..`parent-50`).
  2. Open the new child's Rules: "Let it run out" is selected, there's no daily play limit, and nothing limits carry-over.
  3. Leave the parent app closed and have the child ask.
- **Saw:**
  - No notification and no Home Screen prompt. The request expires after 10 minutes.
  - The child's waiting sheet says "If Alex doesn't answer in 10 minutes, ask in person", even when auto-answer is set (`src/kid/askTime.ts:47`).
  - Auto-answer offers only "Give up to 10 min", though the API accepts 5/10/15.
  - It is per child, so a parent of two sets it twice.
- **Why it matters:** "Answer requests from your phone" is the landing promise. Persona (a) checks once a day, so a new family's default is the round-1 failure. The fix that exists is buried four screens deep, and only on the child you happen to open.
- **Fix:**
  1. In `screens/onboardingDeal.ts`, add "If you can't answer in 10 minutes" to the deal, preselecting "Give up to 10 min if a set was passed today". Make it family-wide by default.
  2. In `screens/today.ts`, show a one-time card: "Add Minute Jar to your Home Screen so requests can reach you".
  3. Make the child's copy follow the rule ("If Alex is busy, you'll get up to 10 minutes because you did a set today").
  4. Offer 5/10/15 in `screens/childRules.ts`.
  5. Then ship Web Push from the Home Screen parent app, with Give 10 / No actions.
- **Shot:** `parent-48` (deal step without it), `parent-28` (where it hides), `parent-13` (child waiting copy).

### HIGH

**H2. "Undo" after Give is not an undo: the child gets the gift, then silently loses it, and the records keep it.**
- **Screen:** Today request card → toast "10 minutes are in Maya's jar. Undo".
- **Steps:**
  1. Child asks for 10.
  2. Parent taps Give 10, then Undo within 8 s.
- **Saw:**
  - The child already heard the bell and saw "Alex gave you 10 minutes. Now you have 12 minutes in your jar". Then the jar drops back to 2:20 with no message. The dialog still says 12 (`parent-17`, `parent-18`).
  - The request is not re-opened. Requests history and Activity keep "Gave 10 min" plus a separate "You took 10 minutes back · Undo" row (`parent-15`, `parent-16`).
  - Week's "You gave 35 min" and "you gave time 3 times" both count the undone gift (`parent-23`).
  - The toast says "10 minutes are in Maya's jar" when the jar holds 12.
  - A Requests-only grown-up gets **no Undo at all**, because `offerUndoGive` requires `can(child, 'adjust')`.
- **Why it matters:** this is the opposite of what "Undo" means, and it is inconsistent with No and +10, which really are held back. The child sees a gift taken away for no reason, and the parent's totals are wrong. The person most likely to mis-tap, Grandma, can't fix it at all.
- **Fix:**
  - In `screens/parts/requestCards.ts`, make `give()` work like `sayNo()`: resolve the card visually, `session.store.hold(id)`, then commit `api.decide(…, true, minutes, note)` inside `undoable()` (`app/undo.ts`, 5 s). On undo, release the card back to pending.
  - Delete the `adjustJar(…, 'undo')` path in `offerUndoGive`.
  - This needs no adjust permission, so it works for Requests-only too.
  - Name the toast after the gift: "Gave Maya 10 minutes."

**H3. "Requests only" grown-ups can read every question and answer, despite being told they can't.**
- **Screen:** Activity, for a Requests-only member.
- **Steps:**
  1. Alex invites Grandma with "Requests only". The sheet says "Can't change rules or see practice details" (`parent-36`).
  2. Grandma joins.
  3. Grandma opens Activity → "Finished Words · 4 of 5 right".
- **Saw:**
  - The set expands to every question, the child's pick and the right answer: "We went to ___ house… Picked there · Right answer their" (`parent-56`).
  - Meanwhile her Week tab and child page say "Practice details are shared with full-access grown-ups only" (`parent-43`).
  - Root cause: the server's `activity_json` embeds `quest_log.detail` for practice events, and `activity_feed` serves it to the `requests` role. See `supabase/migrations/20261205000000_family2.sql`: `activity_json` attaches the detail at lines 439–440, and `activity_feed` checks only `assert_child_access(uid, p_child, 'requests')` at line 1263. API.md §14.7 says that role cannot read `quest_log`.
- **Why it matters:** this is an explicit privacy promise, made at the exact moment the parent decides what a sitter or ex-partner may see. Persona (b) will test it.
- **Fix:**
  - In `activity_json` / `activity_feed`, drop `data.detail` (and keep only pass or fail, if anything) when the caller's role for that child is `requests`. Do the same in the demo copy, `src/shared/demo/views.ts` (around line 21, where the `quest_log` row is attached; used by `activity_feed` in `readModels.ts`).
  - In `screens/parts/activityRows.ts`, don't render the expander when `!can(child, 'insights')`.
  - Add a test in `src/shared/demo/family2.test.ts`.

**H4. The deal says "up to 60 min a day", but play per day is unlimited by default.**
- **Screen:** onboarding step 2 "Set the deal" (`parent-48`); the new child's Rules.
- **Steps:**
  1. Finish onboarding with "Standard (recommended) 10 min per set · up to 60 min a day".
  2. Open Rules.
- **Saw:**
  - "Daily play limit: Leo can spend everything in the jar."
  - "Limit what carries over: Minutes left in the jar stay there for tomorrow."
  - Both are off. The 60 is an earning cap. A week of practice banks up to 7 hours, and a Saturday binge of all of it is allowed.
- **Why it matters:** almost every parent reads "up to 60 min a day" as a screen-time limit. It's the core control, and it is misdescribed at the moment they choose it. That is "misled", round-1 minor 14 in a new form.
- **Fix:**
  - Reword `presetLine` in `lib/rules.ts` to "10 min per set · earn up to 60 min a day".
  - Give new children sensible defaults: `dailyPlayMaxMinutes` equal to the earning cap, or 90, and `carryOverMaxMinutes` 30.
  - Show both in the deal summary sentence.
  - In `screens/childRules.ts`, rename "Daily limit" to "Most earned per day".

**H5. Taking minutes back has no undo, doesn't tell the child, and lives only on the child page.**
- **Screen:** Child page → "Take minutes back" sheet (5/10/15/30, Consequence or Fixing a mistake) (`parent-10`).
- **Steps:**
  1. Today → Maya → Take minutes back → 30 → Consequence → Take back.
- **Saw:**
  - The toast "Took 30 back from Maya. 0 left." has no Undo (`parent-11`).
  - The only repair is three "+10" taps, which then count as "given" in Week.
  - The child's jar just drops, with no message and no reason (`parent-12`). The kid app has no handler for `adjust` events.
  - There is no "set to a value" option.
- **Why it matters:** a consequence the child isn't told about isn't a consequence. A minute count that drops for no visible reason is the "the app stole my time" argument. And a mis-tap of 30 for 10 can't be cleanly fixed.
- **Fix:**
  - In `screens/parts/takeBack.ts`, wrap `adjustJar` in `undoable()`.
  - The child app shows "Alex took 10 minutes back: consequence" (the kid store handles `adjust`).
  - Add "Take back" to the Today panel (`screens/parts/childPanel.ts`).
  - Offer "Set the jar to…".

**H6. The privacy page still doesn't say who runs the service or how to reach them privately.**
- **Screen:** Settings → Privacy; Settings → How Minute Jar works; the sign-up form.
- **Steps:**
  1. Family → Settings → Privacy (`parent-38`).
- **Saw:**
  - There is no operator name, no email and no data region. "Questions about privacy" links to a public GitHub repo.
  - "Your family's data is stored in a Supabase database (hosted Postgres)" is jargon.
  - Help says "Who can see my family's data? Only you, and any grown-up you invite", which ignores the operator.
  - "Only a parent sets up a child, so a parent gives consent" is self-asserted, and there is no consent step.
  - The sign-up form has no privacy or terms link (`parent-03`).
- **Why it matters:** this is a children's product. A privacy-conscious parent (and children's privacy law) expects a named operator and a private contact. A public issue tracker is not a place to ask about your child's data.
- **Fix:**
  - In `lib/privacy.ts`, add the operator's name, a contact email, the data region ("stored by Supabase, a cloud database provider, in {region}"), retention, and how to make a deletion request.
  - Add "Privacy" and "By creating an account you agree…" links on the sign-up form (`screens/auth.ts`).
  - Fix the help answer in `screens/settings.ts`.

**H7. Today hides what happened to requests while you were away.**
- **Screen:** Today, the "latest" row in each child panel.
- **Steps:**
  1. Set "Give up to 10 min if a set was passed today".
  2. Child asks for 15 at 10:57.
  3. Parent edits the word list at 11:04.
  4. Auto-answer gives 10 at 11:07.
  5. Open Today.
- **Saw:**
  - Maya's row says "You updated the word list 11:04 am". The 11:07 "Answered for you: gave 10 minutes" is only visible on Activity, below seven word-list rows (`parent-34`).
  - When Grandma answered, Today's row read just "Asked for 10 more minutes", with no outcome.
  - Root cause: `latest()` in `screens/parts/childPanel.ts` skips `decision` events, and request rows are dated at ask time.
- **Why it matters:** the once-a-day parent needs to see "the app gave Maya 10 minutes for you" or "Grandma said yes". Otherwise auto-answer is invisible, and the jar looks wrong.
- **Fix:**
  - Fold the decision into the request row with its outcome ("Asked 15 → answered for you: gave 10"), and sort it by the decision time.
  - Add a "While you were away" line at the top of Today (`screens/today.ts`), e.g. "Maya asked twice: 1 answered for you, 1 ran out".

### MEDIUM

**M8. The child is told the wrong grown-up.**
- **Screen:** child approval, note and pause messages; Grandma's Family page.
- **Steps:**
  1. Grandma gives 10, or auto-answer gives 10.
  2. Look at the child device.
- **Saw:**
  - The child sees "Alex gave you 10 minutes" (`parent-35`).
  - Notes read "Alex says…" and pauses "Alex paused play". All kid copy uses the owner's name (`src/kid/askTime.ts:83–88`, `src/kid/copy.ts:163`).
  - Grandma's own Family page says "Your kids see your name when they ask for time", which is false for her (`parent-45`).
- **Why it matters:** "Mom said no" when Grandma said no, and "thanks for the 10 minutes" when the parent was in a meeting, create exactly the family arguments the activity names were built to avoid.
- **Fix:**
  - The kid app should use the decider's display name, which the API already resolves (`actor_name`). For the system, say "Your jar rule gave you 10 minutes".
  - In `screens/family.ts`, make the footer role-aware.

**M9. "Requests only" is softer than the invite says, and roles can't be changed.**
- **Screen:** Invite sheet; member sheet.
- **Steps:**
  1. Invite as Requests only.
  2. As that member, tap "+10" repeatedly, and resume a pause the owner set.
- **Saw:**
  - API.md §14.7 allows up to 120 minutes per `add_bonus` call with no daily cap, and allows lifting any pause. The sheet only says "give minutes and pause play" (`parent-36`).
  - Tapping a member offers only "Remove Grandma?". Changing a role means removing her and sending a new invite.
- **Why it matters:** a parent who pauses play as a consequence assumes the sitter can't quietly undo it.
- **Fix:**
  - In `screens/parts/grownups.ts`, say it plainly: "Can give any amount and lift your pauses".
  - Add an owner setting, "Helpers can give up to {30} min a day" and "Helpers can lift my pauses".
  - Add "Change to Full access" in the member sheet.

**M10. Setup takes 2–3 times the promised time, and the QR code from the spec is missing.**
- **Screen:** onboarding step 4 and the Devices "Link a device" sheet (`parent-49`).
- **Steps:**
  1. Onboard.
  2. Link the child's iPad.
- **Saw:**
  - Five steps; about 7 minutes including the child's device, against "Setup: about 3 minutes" in `src/landing.ts` FACTS.
  - No QR code (PRODUCT §7: "Show the URL as copyable text plus a QR code of the URL").
  - The parent types a 34-character URL on the iPad, then Share → Add to Home Screen → Add → open → code (`parent-44` is the child's link screen).
- **Fix:**
  - In `screens/parts/linkDevice.ts`, render the QR code with the `qrcode` package as specified.
  - Ask "Name this device" on link.
  - Use a short custom domain.
  - Change the landing fact to an honest "about 5 minutes, plus your child's device".

**M11. Family-wide rules must be set per child, and two "daily limits" share one screen.**
- **Screen:** Rules (`parent-24`..`parent-28`).
- **Steps:**
  1. With two children, add a holiday week and an auto-answer rule.
- **Saw:**
  - Holidays, auto-answer, play limit and carry-over are all per child, so each is repeated.
  - "Earning · Daily limit 60 min" and "Play time · Daily play limit" are on the same page. Grandma or a co-parent can't tell them apart.
- **Fix:**
  - In `screens/childRules.ts`, add an "Also apply to Theo" checkbox on save. Make holidays family-level (`lib/holidays.ts`).
  - Rename "Daily limit" to "Most earned per day" (see H4).

**M12. The request card can't give a middle amount or say why with a yes, and doesn't show what you already gave.**
- **Screen:** Today request card; note sheet (`parent-19`, `parent-04`).
- **Steps:**
  1. Child asks for 15.
- **Saw:**
  - The choices are No / Give 5 / Give 15.
  - The notes are three "No · …" choices plus a single "Give 5 · Bedtime soon".
  - The context line says "Played 42 min · Earned 45 of 60 · 4 sets", but not "you gave 25 today".
- **Fix:**
  - In `screens/parts/requestCards.ts`, add a middle amount (10), and let every note pair with Give.
  - Add "Given today: 25 min" to the context in `lib/today.ts`.

**M13. The word parser turns a sentence line into spelling words.**
- **Screen:** Child → Word list (`parent-31`).
- **Steps:**
  1. Paste a school list ending with "Test on Friday!".
- **Saw:** "Test" and "on" are saved as words (12 of 30). "Friday!" is rejected.
- **Fix:**
  - In `lib/words.ts`, treat each line as one item.
  - Put any line with more than two words, or with sentence punctuation, under "Left out" with the headings.
  - Never split a line into separate words.

**M14. After "Everything is deleted", the deleted family comes back on Back.**
- **Screen:** Settings → Delete → receipt (`parent-54`).
- **Steps:**
  1. Delete the account.
  2. Without tapping Done, change the hash: Safari Back, or a link to `#today`.
- **Saw:** Today re-rendered Maya with "12 min in the jar · Paused until 12:39 pm" from memory. Only a full reload showed the truth.
- **Why it matters:** the deletion receipt is the proof moment for persona (b). Seeing their child again right after "Nothing about your family is left" breaks it.
- **Fix:** in `screens/settings.ts` `deletedScreen()`:
  - Sign out and clear the store cache before rendering.
  - Then `location.replace()` to a static "Deleted" page, or block route changes.

**M15. Grandma's screens talk to a parent.**
- **Screen:** invite sign-up, Week, Settings (`parent-39`, `parent-43`, `parent-45`, `parent-38`).
- **Saw:**
  - The sign-up hint says "What your kids will see, like Alex or Mom."
  - The invite screen says "help with a family" without saying whose.
  - The Week tab only says "The week summary is private".
  - Settings tells a member "Delete my account and all data: Removes your account, your children's profiles and all their history".
  - Risk, not tested: on the real backend, an email-confirmation link that opens in another browser loses the remembered invite (`app/invite.ts` stores it in that browser's `localStorage`).
- **Fix:**
  - Make `screens/auth.ts` invite-aware: "What the children call you, like Grandma or Nana".
  - In `screens/join.ts`, show "Alex invited you · Requests only" before Join.
  - For members without insights, hide Week or show play and requests only (`app/shell.ts`).
  - Use role-aware delete copy in `screens/settings.ts`: "Alex's family is not affected".

**M16. Pause times disagree, and the options are still coarse.**
- **Screen:** Today after a pause (`parent-52`).
- **Steps:**
  1. Pause Maya "For 1 hour" at 11:45.
- **Saw:** the card says "Paused until 12:46 pm", the log row "until 12:45 pm" and the child "opens again at 12:45 pm". Reproduced twice (12:39 vs 12:38 earlier). There is still no 30 minutes and no "until a time".
- **Fix:**
  - Use one rounding helper (floor, as the server does) in `lib/today.ts` and `lib/activityText.ts`.
  - In `screens/parts/actions.ts`, add "30 minutes" and "Until…".

### LOW

**L17. Activity noise and leftover wording.**
- Each Clear plus Undo writes two rows ("You updated the word list · 0 words", then "· 10 words"). `parent-34` shows seven in a row.
- Spelling rows still read "Spell the word: whisper · Picked whisper" (`parent-56`).
- Week says "1 ran out or was cancelled".
- **Fix:** in `lib/activityText.ts`, coalesce word-list events within a minute, use "Picked the right spelling of 'whisper'", and split "ran out" from "cancelled".

**L18. Export is machine-only.**
- The file is raw JSON with no readable summary.
- It omits the email address the privacy page says is kept.
- The toast says "Downloaded" even if the browser blocked the save. Behaviour in an iOS Home Screen app is untested.
- **Fix:** in `screens/settings.ts` `downloadData()`, add a readable HTML or CSV summary, include the email, and use `navigator.share({ files })` on iOS.

**L19. The landing example doesn't add up.**
- "Earned 45 of 60 · 4 sets" sits beside a child screen whose sets are "+10 min" (`src/landing.ts:46`).
- **Fix:** "Played 37 min today · Earned 40 of 60 · 4 sets" with 3 min left.

**L20. Demo-only rough edges.**
- The invite "Copy link" drops `?demo=1`, because `inviteLink()` clears `search` in `app/invite.ts`. A demo tester's link therefore opens the real sign-up.
- The demo sign-in note contradicts itself: "Any email and password opens the sample family; a new email starts an empty one."
- **Fix:** keep the demo flag in demo links, and split the note into sign-in and create-account versions in `screens/auth.ts`.

**L21. Clutter and containment caveats.**
- A "Teaching tools" switch ("Adds a Classes tab") sits in every parent's Settings, and the child page has a "Classes" row.
- The lock-down recipe's fallback "If a video won't start, add www.youtube.com too" lets the child open YouTube in Safari.
- The lock-down status is self-reported ("I've done this").
- **Fix:** move teaching tools under "More" in `screens/settings.ts`. In `screens/parts/lockdown.ts`, explain the YouTube trade-off or drop it, and add a quiet Today hint while the status is "Not yet".

---

## 6. To reach 9+

1. **Get every request answered.** Web Push from the Home Screen parent app (Give 10 / No in the notification). Until then:
   - onboarding sets a family-wide "if I can't answer" rule, defaulting to "give up to 10 if a set was passed";
   - a Home Screen card on Today;
   - child copy that matches the rule (B1).
2. **Make "Undo" mean undo everywhere.**
   - Hold Give behind the same 5-second window as No, so the child is told only once it sticks.
   - Add an undo to take-backs.
   - Tell the child about take-backs, with the reason.
   - Never count an undone gift as "given" (H2, H5).
3. **Make roles true.**
   - Strip practice details for Requests only, on the server and in the UI.
   - Show the real decider's name on the child device.
   - Let the owner cap helper gifts and decide whether helpers can lift pauses.
   - Allow role changes (H3, M8, M9).
4. **Make the deal mean what parents think.** "Earn up to 60 a day", and a play limit plus a carry-over limit on by default, both shown in the deal sentence (H4).
5. **Show what happened while you were away.** Today folds decisions into requests with their outcome, and adds a "while you were away" line (H7).
6. **A real privacy notice.** Operator, private email, data region, retention, a deletion request route, a privacy link on sign-up, and a correct "who can see" answer (H6).
7. **Hit the 3-minute setup.** A QR code for the child URL, a short domain, device naming at link time, and an honest landing estimate (M10).
8. **Family-wide settings.** Holidays, auto-answer, play limit and carry-over set once for all children, and one clear name for each limit (M11).
9. **Answer with intent.** A middle amount, give-with-note, and "given today" in the request context (M12).
10. **Trust nits.** One rounding rule for pause times, 30-minute and "until" pauses, sentence lines rejected from word lists, a final deletion screen, a readable export, and correct landing arithmetic (M13, M14, M16, L17–L19).
