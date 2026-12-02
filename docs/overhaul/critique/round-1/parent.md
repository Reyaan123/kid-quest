# Round 1 critique: parent experience

Critic: parent-experience seat (4-critic council). Build reviewed: live GitHub Pages demo, https://reyaan123.github.io/kid-quest/ (no backend, demo mode), Wed Dec 2 2026, 07:04 to 07:32 local time.

Method: Chrome DevTools MCP. Parent app on an emulated iPhone (390x844, iOS Safari UA, system dark scheme; onboarding in light). Child app on an emulated iPad (820x1180, iPad Safari UA) in the same browser context so the two tabs share the demo family. A separate clean context was used for sign-up and onboarding so the seeded family stayed intact. Desktop check at 1280x800. I did real tasks as three parents and counted every tap. Times are estimated human times built from the counted steps plus reading load, not automation time. Screenshots: `shots/parent-*.png`.

Personas:
- **(a) Busy working parent** of a 7-year-old. Gives setup 2 minutes, then checks once a day from the phone.
- **(b) Skeptical, privacy-conscious parent** of two (7 and 10). Has used Screen Time and Family Link and hates nagging apps.
- **(c) Less tech-savvy grandparent** who looks after a child after school.

---

## 1. Score

| | Score | One-line reason |
|---|---|---|
| **Overall** | **3.5 / 10** | The parent screens are much better than before: plain words, honest logs, one-tap actions. But a real parent hits four blockers in the first ten minutes. They can't start a real setup. Requests die unseen. Every child's video shelf is Baby Shark. And the child can walk out of the app. |
| (a) Busy parent, 7-year-old | 4 / 10 | Today answers "how much time, anything waiting?" at a glance. A request takes 1 tap and a pause takes 2. Onboarding steps 1–2 take under a minute and have sane defaults. But "Set up as a parent" drops them into a stranger's family, and at work the app is closed, so every request expires. The 7-year-old gets CoComelon and Baby Shark. |
| (b) Skeptical parent of two | 3 / 10 | The privacy posture beats Family Link, and the question-by-question activity log is the most trustworthy thing in the product. But the privacy page contradicts itself about YouTube and names no operator, no contact and no export. The 10-year-old gets "Baby Shark Dance" and "Phonics Song – A for Apple". The child can beat the system in 2 seconds. Child 2 silently has no bedtime. After a pause, the status still says "Playing". Minutes can be hoarded for a weekend binge. |
| (c) Grandparent | 3 / 10 | The request card and Pause are big and clear. But there is no login of their own (they must borrow the parent's password) and no help anywhere. The labels are jargon ("set", "2–3 level", "No play hours set", "Live"). The landing example buttons do nothing. Linking means typing a 40-character URL on the iPad. Adding a video means copying links from YouTube. One wrong tap on "No" or "+10" can't be undone. |

What is genuinely good and should be kept:
- The activity log shows each set's questions with the child's answer and the correct one (`parent-17`).
- The rule-change diff reads "Bedtime on school nights 8:00 pm → 7:45 pm" (`parent-16`).
- The schedule preview sentence and inline validation ("Play on school days has to end by bedtime (8:00 pm).", `parent-15`).
- "Worth practising" tips are concrete, e.g. "After a page, ask one who, where or when question."
- The offline banner ("You're offline. Showing what we had at 7:31 am.").
- Typed confirmations for removing a child or deleting the account, the Undo toast when a video is removed, and the forgiving link-code field (accepted `8mtn-7xg3`).
- Realtime between the two tabs: the toast plus the badge, and "Alex gave you 15 minutes" on the child side.

---

## 2. Task table

Taps are counted on the phone; "kid" taps are on the child device.

| # | Task | Persona | Time | Taps | Success? | Friction notes |
|---|---|---|---|---|---|---|
| 1 | Understand the product from the landing page | a | 40 s | 0 | Partial | The headline lands. Still unanswered: is it free, what ages, does it lock the iPad or only itself, how long does setup take, what does my child see. |
| 1b | Same | b | 2 min | 1 | Partial | Reads Privacy. "No third-party scripts" contradicts the YouTube player. Example card: the jar "holds 24 of today's 60" yet the child "asks for 10 more minutes" (the product only allows asking under 5 min). |
| 1c | Same | c | 1.5 min | 2 | Partial | Taps "Give 10 min" on the example card. Nothing happens: the buttons are inert (`pointer-events: none`). Unsure whether to tap "Set up as a parent" or "Set up a child's device" first. |
| 2 | Start a real setup from the landing page | a | 1 min | 3 | **Fail** | "Set up as a parent" opens Alex's sample family (Maya, Theo, a pending request). "Exit demo" goes back to the landing page. That is a loop. "Set up a child's device" shows "Hi, Maya" on the kid tablet (`parent-23`). |
| 3 | Onboard the first child and link a device (demo sign-up path) | a | about 4.5 min (phone 90 s, kid iPad 3 min) | 11 + typing; kid 5 + 40-char URL + 8-char code | Success (demo only) | The entry point is hidden (Family → Settings → Sign out → Create an account). Steps 1–2 are fast and clear. Step 3 has no QR code and no share link. It says "Linked: iPad. You're all set." with no lock-down step. Toddler videos are assigned silently (`parent-25..29`). |
| 4 | Add a second child | b | 40 s | 5 | Partial | The new grade-5 child gets **no play hours or bedtime** (onboarding turned them on for child 1) and the same five toddler videos (`parent-34`). There is no "same rules as Maya?" option. |
| 5 | Set a school-night schedule and bedtime | a | 75 s | 9 | Success | Bedtime only appears after turning on "Play hours". It must be repeated per child. Saving at 7:15 am silently closed play until 3 pm with no warning. The 133 px sticky save bar covers the preview sentence (`parent-14`). |
| 6 | Daily check-in: what did they do, how much time, anything for me? | a | 25 s | 0–1 (scroll) | Partial | Time and requests are clear. "What did they do" shows one line per set. The status line was wrong 3 times (see M1). The second child is 1.5 screens down. 2 of 3 "recent" rows are the same request twice. |
| 7 | What did she get wrong yesterday? | b | 45 s | 3 | Success | Activity → previous day → expand the set. Best screen in the app. Missing: how long the set took (to spot rushing). |
| 8 | Answer a time request sent from the kid app | a | 5 s | 1 on Today, 2 from the toast | Success only with the app open | Toast, badge and card arrived within a second. With the app closed there is no notification and the request expires in 10 minutes. For a once-a-day parent this always fails. No undo after "No". No way to say "do a set first". |
| 9 | Pause for dinner | a | 6 s per child (2 kids: about 15 s) | 2 per child | Success | Afterwards the panel shows a green "Playing · Pairs" next to "Paused until 8:13 am" (`parent-10`). No "pause everyone", no 30 min, no "until 7 pm". The parent sheet said 8:12 and the child was told 8:13. |
| 10 | Review the week | a, b | 1–2 min | 1–2 | Partial | On Wednesday it says "5 fewer than last week", "45 min less", "55 min less", comparing 2 days with 7 (`parent-07`). "Nothing given" is unclear. "Most watched: Wheels on the Bus 27 min" for an 8-year-old. |
| 11 | Add this week's spelling list | a | 45 s | 4 + paste | Partial | A realistic pasted list saved "week", "spelling", "ice", "cream" and "wednesday" (lowercased). A red error listed "1.", "2.", "words:" (`parent-19`). "Clear list" deletes instantly with no confirm and no undo (`parent-20`). |
| 12 | Manage videos | b | 3+ min per video | 4 in app + leave the app | Partial; (c) **Fail** | There is no library at all, only "Paste a YouTube link" (`parent-21`). Remove plus Undo works. Bad links get a good error message. |
| 13 | Find privacy info | b | 60 s | 3 | Partial | Family → Settings → "What Minute Jar stores". Clear bullets, but they contradict each other. No operator, no contact, no data export, no data location (`parent-22`). |
| 14 | Remove a child | b | 30 s | 5 + type name | Success | The confirmation is good. The child device kept showing "Hi, Leo" for over 40 s after removal, with no "unlinked" message. |
| 15 | Delete my account and all data | b | 30 s | 5 + type "delete" | Partial | No "deleted" confirmation. It landed on "This browser is linked as a child's device. Use a different browser…" (`parent-32`). |
| 16 | Recover from mistakes (wrong "No", stray "+10", cleared list, wrong rule) | a, c | — | — | **Mostly fail** | No undo on No, Give, +10 or Clear list. No way to take minutes back. These worked: Pause → Resume (1 tap), Discard on unsaved rules, Undo on video removal. |
| 17 | Get help, or give Grandma her own access | c | 2 min searching | about 6 | **Fail** | No help, FAQ, glossary or contact anywhere in the parent app. No "invite a grown-up". |

---

## 3. Issues

Severity: **blocker** (a parent gives up or is misled about safety), **major** (a core job fails or trust breaks), **minor**, **polish**.

### Blockers

**B1. The public site cannot be set up for real; every "set up" path loops into a stranger's family.**
- **Where:** landing "Set up as a parent" → `/parent/#signup` redirects to `#today` signed in as Alex. "Exit demo" → landing. "Set up a child's device" → kid app "Hi, Maya" (`parent-23`).
- **What happened:** three taps, then back where I started. The real sign-up form is reachable only via Family → Settings → Sign out → Create an account.
- **Why a parent cares:** they came to set up *their* child. Instead they see someone else's child asking for time, and conclude the product is fake or broken. A grandparent setting up the iPad sees another child's name.
- **Fix:**
  - In a demo-only build, show one primary CTA, "Try it with a sample family", and one secondary, "Set up your own family (stays in this browser)".
  - Make `#signup` create an empty family directly instead of auto-signing in as Alex. A kid app opened without `?demo=1` and with no linked device should show "Link this device", not Maya.
  - Add a landing line: "This preview runs only in your browser. Nothing is sent anywhere."
  - When the backend exists, keep the current CTAs (and deploy the backend; the README already describes it).

**B2. Time requests only reach a parent who is staring at the app.**
- **Where:** request flow. Child side: "Asks run out after 10 minutes" and then "No answer yet. Try asking in person."
- **What happened:** the toast and badge only exist while the parent tab is open. The toast was gone within about 15 s. There is no notification channel at all.
- **Why a parent cares:** "say yes or no from my phone while busy" (J2) is the headline promise on the landing page ("answer requests from your phone"). Persona (a) checks once a day, so 100% of requests expire, and the child learns asking is pointless. PRODUCT §11 cut push; that decision is wrong for parents.
- **Fix:**
  1. Web Push for the Home Screen parent app (iOS 16.4+, Android), with Approve 10 / No actions in the notification.
  2. Until then, a per-family "If I don't answer in 10 minutes:" rule (Say no / Give 5 / Give what they asked if they passed a set today).
  3. A Today line for missed requests: "While you were away: Maya asked twice (both ran out)."
  4. A one-time "Add Minute Jar to your Home Screen so requests can reach you" card on Today.

**B3. Every child's video shelf is toddler content, and there is no library to pick from.**
- **Where:**
  - Kid Play tab (`parent-05`).
  - Parent Videos for Maya (8), new Leo (7) and new Ava (10) (`parent-21`, `parent-34`): "Baby Shark Dance" (Pinkfong "Most Viewed on YouTube" thumbnail), CoComelon "Wheels on the Bus", "Five Little Ducks", "Phonics Song – A for Apple", "The Very Hungry Caterpillar".
  - Week "Most watched" shows "Wheels on the Bus".
- **Root cause:** `src/logic/videoLibrary.ts` does not exist. `LIBRARY` in `src/parent/lib/videos.ts` is therefore empty, so the Library tab is hidden and `defaultVideos()` falls back to `STARTER_VIDEOS`.
- **Why a parent cares:** videos are the reward half of the product. A 10-year-old will refuse a shelf of Baby Shark. A parent buying "learning screen time" sees CoComelon, the channel many of them ban. PRODUCT §11 explicitly cut exactly this. Adding anything else means leaving the app to hunt for YouTube URLs, which a grandparent cannot do.
- **Fix:**
  - Ship the curated, oEmbed-verified library from PRODUCT §15 (at least 36 videos, 6 categories, tagged by grade band), with 8 band-matched defaults per child.
  - Show the Library tab first. Each tile gets "+ Add", channel and length, plus a "Show all levels" toggle.
  - Reseed the demo with library titles (Maya: science and nature).
  - Add a short onboarding step: "Pick videos Leo can watch", with band defaults pre-ticked.
  - Delete `STARTER_VIDEOS` from the defaults path.

**B4. Setup implies the child is contained, when they can leave the app in 2 seconds.**
- **Where:**
  - Onboarding step 3 ends "Linked: iPad. You're all set." (`parent-28`).
  - Lock-down lives in a collapsed row at Family → child → Devices → "Lock it down" (`parent-30`).
  - The landing page never says Minute Jar only controls itself.
- **What happened:** nothing in the first-run flow mentions that swiping home opens YouTube or Safari.
- **Why a parent cares:** the skeptical parent's first test is "can my kid beat it?", and the answer is yes, immediately. "You're all set" is false comfort. The Guided Access steps as written need a triple-click plus passcode every time the child picks up the device, which no parent keeps up.
- **Fix:**
  - Add onboarding step 4, "Keep Leo inside Minute Jar (2 min)", with two paths:
    - (A) iOS Screen Time → Content & Privacy → Web Content → "Allowed Websites Only", listing the exact domains to allow (app origin, `www.youtube-nocookie.com`, `i.ytimg.com`), plus App Limits on other apps. This is persistent, with no daily triple-click.
    - (B) Guided Access, for a shared device.
  - Change the success copy to "Linked. One more step: lock it down."
  - Show "Locked down: yes / not yet" on the Devices row and a quiet Today hint ("Leo's iPad isn't locked down").
  - Landing: "Minute Jar is its own space. Use Screen Time or Guided Access so other apps stay closed."

### Major

**M1. The status line contradicts reality.**
- **What I saw:**
  - Right after pausing: a green "Playing · Pairs" next to "Paused until 8:13 am" (`parent-10`).
  - While Maya was answering a Math set: still "Playing · Pairs".
  - Two minutes after the set ended: "Practising Math".
- **Where:** `statusText()` in `src/parent/lib/today.ts` ignores `playState`, and the server's "played in the last 90 s" heuristic lags.
- **Why a parent cares:** "did my pause work?" is answered "Playing", so they walk over to check. This is the single most trust-damaging line on Today.
- **Fix:** never print "Playing" when `playState.block !== 'ok'`; show "Paused · was on Pairs" or the block reason. End the playing status when a pause or block applies or a quest starts. Clear "practising" when the set is awarded.

**M2. The activity log shows play during blocked hours.**
- **What I saw:** "Maya played Pairs · 7:26 am · 1 min" after I had set play hours that close play until 3:00 pm. The game was still open behind the "Play opens at 3:00 pm" sheet, and its batch was charged later.
- **Why a parent cares:** it reads as "the schedule doesn't work" or "she got around it".
- **Fix:** stop the spend clock at the moment a block applies and flush immediately. Never write a play row inside a blocked window; a late batch is stamped with the time it actually happened.

**M3. Nothing involving minutes can be undone, and minutes can never be taken away.**
- **What I saw:**
  - "No" on a request (left of "Give 5") is final: "Told Maya not this time."
  - "+10 min" adds instantly.
  - "Clear list" wipes the word list with no confirm.
  - There is no control to remove minutes.
- **Why a parent cares:** mis-taps on a phone are constant. "Ten minutes off for hitting your brother" is a basic parenting move the product can't express.
- **Fix:**
  - A 5-second "Undo" on every confirmation line (No, Give, +10, Clear list). The Videos screen already does this.
  - "Adjust jar" on the child page: −5, −10, or set to a value, with an optional reason. Log it as "You took 10 minutes".
  - Undo of a "No" re-opens the request on the child device.

**M4. There is no second grown-up.**
- **What I saw:** one account per family. Grandma or a co-parent must share the parent's email and password.
- **Why a parent cares:** persona (c) exists every school day. Two-parent homes need two phones answering requests.
- **Fix:**
  - Family → "Grown-ups" → "Invite a grown-up" (link or code), with roles: full, or "requests and pause only".
  - The activity log names the actor ("Grandma gave 10 minutes").
  - The child's "Send to" goes to whoever is on duty, or "any grown-up".

**M5. The second child silently gets no schedule.**
- **What I saw:** onboarding turns play hours and bedtime on by default. "Add a child" (grade-5 Ava) creates "10 min per set · 60 min a day · no play hours", then jumps to Devices.
- **Why a parent cares:** they assume the bedtime they set applies to both kids, so the 10-year-old can play until midnight.
- **Fix:** after "Add child", run the same "Set the deal" step as onboarding, starting with "Use Maya's rules and schedule?" (default yes).

**M6. The weekly comparison punishes a week in progress.**
- **What I saw:** on Wednesday 7 am, Maya's week read "5 fewer than last week", "45 min less than last week", "55 min less than last week" (`parent-07`).
- **Why a parent cares:** the child looks like she's slipping, and the parent nags for nothing.
- **Fix:** compare to the same days of last week ("vs Mon–Tue last week"), or hide the deltas until the week is over. Label partial totals "so far (Mon–Tue)".

**M7. Word-list parsing mangles real school lists.**
- **What I pasted:** "Week 14 spelling words:" followed by "1. because … 7. ice cream 8. Wednesday …".
- **What was saved:** "week", "spelling", "ice", "cream" and "wednesday", with a red error about "1.", "2.", "words:" (`parent-19`).
- **Root cause:** `parseWords()` in `src/parent/lib/words.ts` splits on spaces and lowercases everything.
- **Why a parent cares:** the app will now mark "wednesday" as the correct spelling, and junk words dilute the practice the parent asked for.
- **Fix:**
  - Split on new lines, commas and semicolons only.
  - Strip leading list markers `^\s*(\d+[.)]|[-•*])\s*`.
  - Drop lines ending in ":" or matching /spelling|week \d+/i.
  - Keep capitalised words as typed ("Wednesday") and compare case-insensitively.
  - Accept two-word items or ask "Practise 'ice cream' as one item?".
  - Show skipped numbering in grey, not red.
  - Make "Clear list" undoable.

**M8. The privacy copy contradicts itself and doesn't say who runs the service.**
- **What it says:**
  - "No ads, no analytics, no tracking and no third-party scripts" sits beside "the YouTube player after your child taps a video". That player is Google's third-party script.
  - "Your family's Minute Jar server" (parents don't have servers).
  - Nothing on the operator, a contact, the data location, an export, or children's-privacy law.
- **Why a parent cares:** for the privacy-conscious parent, one contradiction means "they're hiding something".
- **Fix:**
  - Reword the YouTube line: "Videos play in YouTube's privacy-enhanced player. When your child starts a video, YouTube (Google) receives that request and the device's internet address. Nothing about your child is sent."
  - Name the operator and a contact email, and state where data is stored.
  - Add "Download my data" next to "Delete my account".
  - Add one line on parental consent and that children never create accounts.
  - Use the same text on the landing Privacy section.

**M9. There is no help, and the parent app speaks jargon.**
- **What I saw:**
  - No How it works, FAQ, glossary or contact on any parent screen.
  - "set" is never defined. "2–3 level" means grade band. "No play hours set" can be read as "can't play".
  - "Live" is unexplained. "Earned 15 / 60" sits next to "30 min in the jar" with no explanation of the difference. "America/New York" is shown raw.
- **Why a parent cares:** the grandparent stops at the first unknown word, and nobody can be asked.
- **Fix:**
  - Settings → "How Minute Jar works", with 6 Q&As: What's a set? Earned vs jar? What happens at bedtime? Why did a request disappear? How do I lock the iPad? Who sees my data?
  - A "?" next to Earned and the jar.
  - Rename "No play hours set" to "Can play any time (no schedule)", "2–3 level" to "Grades 2–3", and the time zone to "Eastern Time (New York)".

**M10. With two kids, Today takes 2+ screens, and Pause is buried.**
- **What I saw:**
  - Each child panel is about 700 px tall.
  - With a request card showing, Maya's Pause is below the fold, and Theo starts 1.5 screens down (`parent-03`).
  - Pausing both kids for dinner is two rounds of scroll + tap + choose.
  - 2–3 of the 3 "recent" rows are one request logged twice ("Asked for 15 more minutes … You gave 15 minutes" plus "You gave 15 minutes · Asked for 15 min").
- **Why a parent cares:** PRODUCT §6 requires Today to answer its question in the first viewport, and the dinner pause should take 3 seconds.
- **Fix:**
  - A compact family strip at the top: "Maya 30 min · practising | Theo 35 min · play opens 3 pm".
  - "Pause everyone" next to the date.
  - Move "+10" and "Pause" into each panel's header row.
  - Merge request and decision into one row: "Asked 15 min → you gave 15".

**M11. A request can't be answered with what the product is for.**
- **What I saw:** the only options are No / Give 5 / Give n. There is no "Give 10" when 15 is asked, and no reason can be attached.
- **Why a parent cares:** in an earn-it system the natural answer is "do a set first". As it is, the child only hears "Alex said not this time."
- **Fix:**
  - Add a "Do a set first" button. It denies the request, tells the child "Alex says: do a set first", and opens Learn.
  - Add the middle amount (Give 10).
  - Add optional quick reasons ("Dinner soon", "Homework first").

**M12. The demo, which is the sales pitch, is incoherent and off-persona.**
- **What I saw:**
  - 8-year-old Maya watched "Wheels on the Bus" twice in a row.
  - Her live request at 7:05 am says "To finish my video" with "Played 0 min today".
  - Theo asked "to finish my video" on a day he played 0 min.
  - The landing example shows a child with 24 minutes in the jar asking for 10 more.
- **Why a parent cares:** the skeptical parent spots the fakery, and "AI slop" is exactly the owner's complaint.
- **Fix:**
  - Seed requests only right after a play session, with under 5 min left and a reason that matches it.
  - Landing example: "Played 42 min today · 3 min left in the jar".
  - Seed history from library titles.

**M13. Activity time ranges don't add up.**
- **What I saw:** "5:52–6:06 pm · 12 min" and "5:23–5:38 pm · 14 min" (`parent-03`). The spans are 14 and 15 minutes.
- **Why a parent cares:** an "honest log" that fails subtraction loses the trust it exists to build.
- **Fix:** "12 min of play (5:52–6:06, paused 2 min)", or show the start time plus played minutes only.

**M14. Requests history is unreachable.**
- **What I saw:** `#requests` works (30 days, with outcomes), but no screen links to it. I checked Today, Activity, Week, Family, the child page and Settings.
- **Fix:** add "All requests" under the request area on Today, and link Week's "Requests" line to it.

**M15. Deletion has no proof, and the child device doesn't notice.**
- **What I saw:**
  - After "Delete everything" there is no confirmation. The next screen says "This browser is linked as a child's device…" (`parent-32`).
  - After "Remove Leo", the child tablet kept showing "Hi, Leo" for over 40 s.
- **Why a parent cares:** the privacy-minded parent wants proof that their data is gone.
- **Fix:**
  - A full-screen "Deleted" summary: "Removed your account, 1 child, 14 days of activity and 1 linked device."
  - The child app listens for its child row being deleted and shows "This device isn't linked any more. Ask a grown-up for a new code."

### Minor

1. **Landing example buttons look live but are inert.** Either make it a 3-second interactive demo (Give 10 → the jar fills) or drop the button styling and caption it "This is what a request looks like on your phone."
2. **The landing page is missing parent basics:** price ("Free"), ages ("5–11, K–5"), devices ("iPad, iPhone, Android, any browser, no App Store"), setup time ("about 3 minutes"), one screenshot of the child's screen, and "it doesn't control other apps".
3. **Pause options are too coarse, and times disagree.** There is no 30 min and no "until a time". "Until tomorrow morning · Until 7:00 am" has no day, so add "Thu". The parent sheet said "Until 8:12 am" and the child was told "until 8:13 am"; round both the same way.
4. **The device label is generic.** "Linked: iPad" means two iPads look identical. Ask "Name this device (Leo's iPad)" on link.
5. **Week copy:** "Nothing given" should read "You gave 0 min". "1 went unanswered or was cancelled" should split into "1 ran out · 0 cancelled".
6. **"Worth practising" flags 4 of 5 (80%) as weak.** Use a threshold under 70% so you don't worry parents for nothing.
7. **Child page "Subjects · Last 4 weeks · 100%"** reads as a 4-week average but is the latest week. Use "This week 100% · trend over 4 weeks".
8. **Spelling items in the log read "Spell the word: pencil · Answered pencil"**, which looks like the answer was shown. Use "Picked the right spelling of 'pencil' (choices: pencel, pensil, pencil)".
9. **The practice log has no time taken.** Add "4 of 5 right · 2 min 10 s" so parents can spot rushing.
10. **Rules screen:**
    - Bedtime is only reachable through the "Play hours" switch. Split it into its own "Bedtime" switch.
    - After saving, say what happens now: "Right now Maya can't play until 3:00 pm."
    - Add "No school this week" for holidays.
11. **Onboarding:**
    - Step 1 handles one child only. Add "+ Add another child".
    - Step 2 never says what a "set" is ("a set = 5 questions, about 3 minutes").
    - Step 3 has no QR code or share link (PRODUCT §7 asks for a QR code), so the parent types a 40-character URL on the child's iPad.
    - After linking, "I'll do this later" is still shown.
    - The onboarding defaults are logged as "You changed the rules · Play hours off → on". Log them as "You set up Leo's rules" instead.
12. **There is no prompt to add the parent app to the Home Screen**, which is also the prerequisite for B2.
13. **The child's jar lagged after an approval.** The kid dialog said "17 minutes in the jar", but the Play tab chip still read 2:20 and offered "Ask for more time" for about 25 s (`parent-08`). This was observed in a background tab; verify it in the foreground, because "you gave me time but it still says 2" is a guaranteed argument.
14. **Minutes can be hoarded.** Leftover minutes carry over (up to the 24 h jar cap), and there is no daily *play* cap. A child can bank a week and binge on Saturday. Add "Most play per day: 90 min" and "Carry over: up to 30 min".

### Polish

1. When the "Paused until" pill shows, "16 min" wraps to two lines. At 1280 px, "15 / 60 min" collides with the column divider (`parent-10`, `parent-33`).
2. "Told Maya not this time." / "You said not this time" is child-facing wording in the parent's log. Use "You said no".
3. The sticky "Unsaved changes" bar is 133 px tall on a phone. Make it a single 56 px row.
4. The demo strip on a phone truncates to "saved only in …". The half that matters ("this browser") is cut off.
5. The parent log prints "80 - 61 = ?" with a hyphen while the child app uses "−".
6. The incoming-request toast vanishes in about 15 s. Keep it until it is tapped or dismissed (the badge remains as a fallback).
7. The "Live" dot needs a tooltip or a word: "Live: updates as it happens".

---

## 4. Missing features and answers parents need, ranked

1. **Notifications for requests** (Web Push from the Home Screen parent app), plus an "if I don't answer" rule and a "while you were away" summary (B2).
2. **A curated, age-appropriate video library inside the app**, with channel and length on each tile, and pick-to-add (B3).
3. **Containment that actually holds:** a lock-down step during setup, the Screen Time allowed-websites recipe, and a visible "locked down" status (B4).
4. **A daily play cap and carry-over limit**, so minutes can't be hoarded for a binge (minor 14; persona b will ask on day one).
5. **A second grown-up** (co-parent or grandparent invite, roles, named actors in the log) (M4).
6. **Undo everywhere, plus taking minutes away with a reason** (M3).
7. **Family-wide actions:** pause everyone, same rules for all kids, copy a schedule (M5, M10).
8. **Answering with intent:** "do a set first", a middle amount, quick reasons (M11).
9. **Holiday and one-off overrides:** "no school this week", "tonight bedtime 9:00" (minor 10).
10. **A help centre and contact**, plus plain-word labels (M9).
11. **A weekly digest** (Sunday notification or email) for the once-a-week parent, with a practice-vs-play ratio ("practised 18 min, played 61 min").
12. **Data export, operator identity and a parental-consent statement** (M8).
13. **Rushing detection:** time per set, plus a flag when answers come in under 3 s (minor 9).
14. **Word-list history and per-word results** ("missed 'because' twice"), and reusing last week's list before a test (M7).

---

## 5. Top 5 changes that would raise the score most

1. **Make the public site honest and usable.** In demo-only builds, rewrite the landing CTAs. Make `#signup` start an empty family instead of signing in as Alex. A kid app with no linked device opens "Link this device", not Maya. Then deploy the real backend. (B1; on its own this takes persona (a) from "broken" to "tryable".)
2. **Ship the curated video library and remove the Baby Shark defaults.** Write `src/logic/videoLibrary.ts` (verified, banded, at least 36 videos). Use band defaults for new children. Show the Library tab first. Reseed the demo. Add a "pick videos" onboarding step. (B3 + M12.)
3. **Get requests to the parent.** Web Push with Approve/No actions in the notification, an "if I don't answer in 10 min" rule, a "missed while away" line, and an Add-to-Home-Screen card. (B2; the product's headline job.)
4. **Make containment part of setup.** Add an onboarding step 4, "Keep Leo inside Minute Jar", with the Screen Time recipe and Guided Access. Replace "You're all set" with an honest next step, and show the lock-down status per device. (B4.)
5. **Fix trust on Today.** The status line never says "Playing" while play is blocked. Play is never logged inside blocked hours. Add Undo on No, Give, +10 and Clear list, and "Adjust jar" to take minutes away. Add a compact family strip with "Pause everyone". Give the second child the same rules by default. (M1, M2, M3, M5, M10.)
