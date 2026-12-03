# Round 2 critique: child experience

Critic: child-experience seat (elementary teacher, children's UX researcher, game designer).

**How I tested**
- **Live demo.** I used `reyaan123.github.io/kid-quest`, with `/kid/?demo=1` and `/parent/?demo=1` open in one isolated browser context. I emulated an iPhone 390×844 with touch, an iPad 820×1180 with touch, and an iPhone in landscape (844×390).
- **Personas:**
  - Theo (K–1) played the 5-year-old who can't read yet.
  - Maya (grades 2–3) played the 7-year-old.
  - Maya, switched to grades 4–5, played the 10-year-old cheater.
- **What I did:**
  - Finished more than a dozen sets across every subject and band.
  - Watched videos.
  - Asked for time: an approval, a denial with a note, and the 5-a-day limit.
  - Paused play from the parent app while a video was running.
  - Changed the play rules.
  - Tried the cheats: reloaded mid-set, tapped too fast, used two tabs, and shifted the clock 9 hours to reach bedtime.
  - Went offline.
  - Played Pairs and Toggle.
- **Static audit.** I re-ran it with a read-only bundle of `src/logic/bank`. It sampled 3,000 items per generator and level, plus every reading passage and the spelling-list generator.
- **Ground rules.** I changed no source code and created no cloud accounts.

Screenshots are in `shots/child-01…28-*.png`.

---

## 1. Scores

| | Round 1 | **Round 2** | One-line verdict |
|---|---|---|---|
| **Overall** | 4.5 | **6.5 / 10** | A real step up. The video shelf fits each age, the player is sealed, K–1 hears its questions, and most round-1 content errors are gone. It is held back by four things: a two-tab trick that turns any set into an answer key, passages a pre-reader never hears, machine-made spelling choices, and copy that keeps promising minutes after the daily maximum. |
| (a) 5-year-old pre-reader (Theo, K–1) | 4 | **6 / 10** | Questions, choices, feedback and results are spoken, zeros are open, and the shelf is Numberblocks and Storyline Online. But the story in a reading question is silent unless he finds "Read it to me". The Play hub, locked tiles, game rules and the offline banner say nothing aloud. "Play opens in 3 hours" means nothing at 5. |
| (b) 7-year-old, 2nd grade (Maya, grades 2–3) | 5 | **7 / 10** | Play is quick, the jar is clear, and videos are SciShow Kids and Wild Kratts. Asking for time and hearing "Alex says: Do a set first." feels fair. Three things grate: explanations say "1 tens" and "1 ones"; the spelling choices include "ggarden"; and on a phone the reading choices sit below the fold. |
| (c) 10-year-old cheater (Maya, grades 4–5) | 4 | **5.5 / 10** | Most old cheats are closed: the YouTube escape, re-rolls by reloading, tap-spamming and ask-spamming. But two tabs give 5 of 5 and the full 15 minutes with no thinking. Band-3 reading can be passed by picking the longest answer (60% of items), and in logic "No" is always right. |

---

## 2. What is genuinely good

- **The reward shelf fits each age.**
  - Theo gets Numberblocks, Alphablocks, Storyline Online and SciShow Kids.
  - Maya gets SciShow Kids, Wild Kratts, Mini Math Movies and Art for Kids Hub.
  - Every title matches its YouTube video, and there are no toddler or mascot videos (`child-11`, `child-24`).
- **The player is sealed.**
  - There is no YouTube title, logo, channel link or suggestion grid.
  - The frame can't be tapped through (an inert iframe under a shield), and the play and pause buttons are the app's own.
  - The pause cover hides YouTube's suggestions.
  - The jar stops counting the moment the video pauses (`child-12`, `child-13`).
- **A parent pause works instantly.** The video stopped within about a second and showed "Play is paused / Alex paused play. It opens again at 12:15 pm. You can still practice." The sheet can't be dismissed. Resume closes it (`child-14`).
- **K–1 audio is real now.**
  - The prompt and the choices are read on arrival, for example "4 minus 1 equals what? Is it 2, 5, 4, or 3?".
  - Every choice has its own speaker button.
  - Feedback and results are spoken.
  - Home has a "Hear this" button.
  - Zeros are open, with no Ø (`child-20`–`child-22`).
- **Answers from grown-ups feel personal.**
  - A denial reads "Not this time / Alex says: Do a set first." (`child-16`).
  - An approval reads "Alex gave you 10 minutes / Now you have 12 minutes in your jar." and the jar fills (`child-17`).
- **Several anti-gaming basics hold:**
  - The too-fast guard: "That was too quick to count. Take your time and try another set."
  - Reloading mid-set shows "Your last set stopped. Start again any time." and brings the unanswered questions back first.
  - One ask at a time, 5 a day.
- **Home answers "what can I do?" in the first screen** on both the phone and the iPad.
  - Every subject shows its level.
  - Once the daily maximum is reached, Home says "You added all 60 minutes today.".
  - A pass after that says "That's a pass. You already added all your minutes today. It still counts for your streak." This is exactly the right tone (`child-01`, `child-08`, `child-18`).
- **Offline is honest.** The subject chips say "Practice only", and results say (and speak) "This set was practice only, so it doesn't add minutes." (`child-26`).
- **Bedtime is calm and correct:**
  - A dark screen, a moon, "It's bedtime / Minute Jar opens again at 7:00 am." and the current time.
  - No practice, no sound (`child-25`).
- **The games improved.**
  - Toggle explains its rule ("Tap a square. It flips, and so do the squares next to it. Turn every square off."), starts with 1-tap boards, offers a hint and shows the fewest taps (`child-27`).
  - Pairs has 12, 16 and 20 card boards.
- **The bank is much cleaner.**
  - Nearly every round-1 content error is fixed (section 3).
  - Logic is band-aware.
  - Odd-one-out sets are checked by a validator.
  - Take-away dots are crossed out.
  - Capitals and two-word items survive in spelling lists ("February", "New York", "ice cream").

---

## 3. Round-1 findings status

Fixed = I checked it live or in the code and the problem is gone. Partly = better, but the core problem remains. Not re-checked = I did not get to it this round.

### 3.1 Content (C, A, S, B, G)

| # | Status | Note |
|---|---|---|
| C1 square offered rectangle or rhombus | Fixed | |
| C2 forest-oxygen myth | Fixed | |
| C3 tides contradiction | Fixed | |
| C4 blood distractors that are true | Fixed | |
| C5 lowercase months and days | Fixed | "February" and "Wednesday" are capitalized in lists and in the bank. |
| C6 plums "does" vs "did" | Fixed | |
| C7 frog "starts as an egg" | Fixed | |
| C8 Wason "on the back" | Fixed | |
| C9 "Trapezium" | Fixed | |
| C10 "may not" | Fixed | |
| C11 "0" offered for doubles | Fixed | |
| C12 fractions always 1/2 | Partly | Answers vary now, but the wrong answers are weak: "1/5" for 1/4, and "4/10, 4/9, 4/7" for 4/8 (section 4.5). |
| C13 unlike denominators missing | Fixed | |
| C14 ambiguous odd-one-out | Fixed | Validator in `logic.ts:241`. |
| C15 take-away picture shows the start | Fixed | Crossed-out dots (`math1.ts:77`). |
| C16 explanation names a missing ten-frame | Fixed | The version with a ten-frame now has grammar errors ("1 spaces are full", "1 more fill"); see N7. |
| A1 logic ignores the band | Fixed | |
| A2 "rhombus" and unspoken shape names | Fixed | |
| A3 rhyme choices not spoken | Fixed | |
| A4 "Which word is this?" with no word | Fixed | |
| A5 homophones in audio-only items | Fixed | |
| A6 band 3 reuses grade-3 work | Partly | Better overall. Rounding still offers non-round wrong answers (911, 491), and the ×12 level 1 is all ×11 facts. |
| A7 no "Read to me" on band-2 word problems | Fixed | `practiceView.ts:22`. |
| A8 band-1 passage size | Fixed | 22/34 (`--k-passage-b1`). |
| S1–S4 unsafe words, tank tapping | Fixed | |
| B1–B3 true distractors | Fixed | |
| B4 title gives away the main idea | **Partly** | Fixed for "title", "main idea" and "mostly about", but not for "mainly about". That covers 7 band-3 items; see N5. |
| B5 too few pattern repeats | Fixed | |
| B6 "pays 100 cents for" | Fixed | "pays with". |
| B7 machine-made misspellings | **Partly** | The first two letters are no longer swapped, but any letter is now doubled, including the first ("ffriend", "ssaid", "ggarden"); see N3. |
| B8 3-choice shape items | Fixed | |
| B9 "orange" drawn brown | Fixed | Orange is orange now. "Green" is drawn teal instead; see N11. |
| G1 "a orange" | Fixed | |
| G2 "1 minutes" | Fixed | |
| G3 capitalized clause in feedback | Fixed | The answer is quoted. |
| G4 restates without units | Fixed | |
| G5 US and UK English mixed | Fixed | British forms remain only in comments and the lint list. |
| G6 same topics in every band | Partly | |
| G7 explanations recompute instead of naming the mistake | Partly | Some distractors explain the error; most still recompute. |

### 3.2 UX (1–30)

| # | Status | Note |
|---|---|---|
| 1 toddler video shelf | Fixed | Curated by band. |
| 2 player leaks to YouTube | Fixed | |
| 3 K–1 audio missing | **Partly** | The practice loop is spoken. The passages, the Play hub, locked tiles, game rules and the offline banner are not (N2, N9). |
| 4 slashed zeros | Fixed | |
| 5 band-blind logic | Fixed | |
| 6 level system easy to game | Mostly fixed | Re-rolls and tap-spamming are closed. The two-tab answer key is a new hole (N1). |
| 7 jar stale after an approval | Partly | It updates when the sheet closes, but stays stale behind the sheet (N14). |
| 8 Home action below the fold | Fixed | |
| 9 "1 minutes" | Fixed | |
| 10 "Practise" over "Practice" | Fixed | |
| 11 jargon ("Cap reached") | Fixed | But "Done for today" is now shown on subjects the child never did (N4), and "in 3 hours" is still abstract at 5 (N9). |
| 12 audio item with no word, homophone traps | Fixed | |
| 13 ambiguous odd-one-out | Fixed | |
| 14 feedback ignores the misconception | Partly | |
| 15 passage collapses on phones | Fixed | 2 lines with "Show all", and the label is "Read it to me" (`child-07`). |
| 16 results after a fail | Partly | "Try again" and "Choose a subject" are there. When play is closed, there is no reason given and no "Go play" (N12). |
| 17 "+10 min" chips offline | Fixed | "Practice only" (`child-26`). |
| 18 "0 days in a row" | Fixed | But the streak number didn't go up after Maya's pass (N8). |
| 19 Toggle unexplained | Fixed | Rule, hint and fewest taps. The rule is not spoken for K–1 (N9). |
| 20 Pairs one board | Partly | Three sizes. No "fact pairs", so it still teaches nothing. |
| 21 restates without units | Fixed | |
| 22 capitalized clause | Fixed | |
| 23 chip "1:01:55" | Fixed (code) | `jarKit.ts` always shows minutes; not watched past an hour live. |
| 24 two taps to start a video | Partly | Still needed a second tap in my test (N15). |
| 25 screen-reader labels give the answer | Fixed | |
| 26 phone landscape | Partly | Two columns now, but only 1 of 4 choices is on screen (N10, `child-28`). |
| 27 iPad landscape | Not re-checked | I tested iPad portrait. |
| 28 silent drop on reload | Fixed | Toast. |
| 29 "3 from your list" | Fixed | "3 from your spelling list". It is not kept, though; see N17. |
| 30 confusing jar label | Fixed | |

---

## 4. New findings

### 4.0 The four new features in this round

| Feature | Verdict | Evidence |
|---|---|---|
| **Play stops instantly when blocked** | Pause: **yes**, live. Bedtime: **yes** for the screen; the switch during play follows the same 500 ms check (code). Daily play limit: **code only**. | A parent pause stopped the video within about 1 s (`child-14`). The bedtime screen at 8:47 pm was correct, with no practice and no sound (`child-25`). `funShell.ts` `check()` runs every 500 ms and on every store change. The limit is counted on the device during play (`syncCore.ts` `queueSpend`), so it should stop on time. I could not watch the limit stop live: the smallest limit is 15 minutes of real play. |
| **Word lists keep capitals and two-word items** | **Yes** | "February", "Wednesday", "New York" and "ice cream" are kept and taught as written. The wrong spellings around them are machine-made: "New Yyork", "Newe York", "ice ccream" (N3). |
| **Parent notes appear on answers** | **Yes** | "Not this time / Alex says: Do a set first. / You can still practice to add minutes." (`child-16`). After the daily maximum, that line is untrue (N4). |
| **Fewer spurious "unlinked" screens** | **None seen** | No unlinked screen across reloads, offline, two tabs and a clock shift. The code needs two `not_paired` answers in a row (`syncCore.ts:212`). I could not test real pairing, because the brief rules out cloud accounts. |

Severity:
- **BLOCKER**: breaks the product's promise and should stop a release.
- **HIGH**: a core flow is wrong for an age group, or the answer is given away.
- **MEDIUM**: real friction or confusion.
- **LOW**: polish.

### BLOCKER

**N1. Two tabs turn any set into an answer key (5 of 5, +15 minutes, no thinking).**
- **Steps** (Maya, grades 4–5, iPad):
  1. In tab A, open Learn and then Math. Question 1 is "How do you write 2 tenths as a decimal?".
  2. Open the kid app in a second tab and go to Learn, then Math. It shows the **same five questions in the same order** ("1 of 5"). On launch, tab B finds tab A's open set in `mj.activeSet.<childId>`, treats it as abandoned (`settleStoppedSet` in `src/kid/practiceMemoryBridge.ts`), and carries all its unanswered questions into its own new set. Tab A keeps running with the same questions.
  3. In tab B, tap any answer on each question. The feedback reveals the right one: 0.2, 15, 20, 23, 88.
  4. Back in tab A, answer all five correctly, about 3 seconds each, so the too-fast guard doesn't trigger.
- **Result:** "5 of 5 right · +15 min · Every one right. 15 minutes added to your jar." (`child-19`).
- **Why it matters:**
  - This is the jackpot for the child who games the system. It needs no technical skill and repeats until the daily maximum.
  - The server can't notice, because the award trusts the correct count the client sends.
  - It works anywhere two tabs are possible: iPad Safari split view, Android, Chromebooks and laptops. An iOS Home Screen app keeps its own storage, so the risk is lower there, but it isn't zero.
- **Fix:**
  - `src/kid/practiceMemoryBridge.ts` `settleStoppedSet`: before treating a set as abandoned, ask its owner tab (the saved `owner` is already the other tab's `PAGE_TOKEN`) over a `BroadcastChannel('mj.set')`. If the owner answers, the set is still live: do not carry it over. `src/kid/practice.ts`: refuse a second live set ("A set is already open on another screen"), or end the first ("This set moved to another screen").
  - The `start_quest` server RPC (and the demo `src/shared/demo/rpcKid.ts` `startQuest`): starting a set cancels any open token for that child, so tab A's award is refused.
  - `src/logic/bank/select.ts`: shuffle carried-over questions in with new ones instead of dealing them in their old order. Put any question whose answer was revealed (answered wrong in any tab, or shown in "See my answers") on a same-day cooldown.
  - Longer term: grade on the server. Send questions without answers, or with a salted hash, and have `award_quest` check the answers instead of trusting `p_correct`.

### HIGH

**N2. K–1 reading passages are never read aloud unless the child finds the button.**
- **Steps:** Theo, Learn → Reading, on iPad or phone. The app says only "What does Isla do last? Is it Gets a push, Jumps off, Goes up, or Runs to it?". The story "On the swing" is silent (`child-23`). In phone landscape the "Read it to me" link is below the fold (`child-28`).
- **Why it matters:**
  - A pre-reader is asked about a story they never heard, right after hearing the question and all four choices.
  - The natural move is to guess. Reading is a quarter of the subjects.
- **Fix:**
  - `src/kid/practice.ts` `show()`: in band 1, the first time a passage appears in a set, speak the title and the passage, then the prompt and choices.
  - `src/kid/practiceView.ts` `readAloudText`: include the passage for band 1 on first show.
  - Add a large "Hear the story" button above the question in band 1 that replays only the story.

**N3. Spelling-list wrong answers are machine-made, and some are real words.**
- **Steps:** the parent adds words to the list; the child plays Words.
  - Live I saw ggarden, gardene, plaent, plinet, plaet, plannet, plante, **plant** (a real word, offered as a misspelling of "planet"), penicl, pncil, thudner and thunedr (`child-05`).
  - In a 99-item sample over 33 list words, **29% of items had a wrong answer starting with a doubled letter**: ffriend, ssaid, wwhich, tthey, bbusy, ppencil, iisland.
  - Others double the last letter (saidd, theyy, busyy, Wednesdayy, New Yorkk). Some are real words: "fried" for friend, "thy" for they.
- **Why it matters:**
  - No child writes "ggarden". A test-wise child crosses out the doubled-first-letter option for free and is left with fewer real choices.
  - A real word marked as a misspelling ("plant") teaches that the word is wrong.
- **Fix:** in `src/logic/bank/wordList.ts`:
  - Never double the first letter, a vowel pair that doesn't occur (ii, uu, aa), or y, k, h or w.
  - Double only consonants that English doubles, and only after a short vowel (b, d, f, g, l, m, n, p, r, s, t, z).
  - Prefer real error patterns: ai/ay and ee/ea swaps, a dropped or added silent e, c/k/s swaps, the schwa vowel, dropped silent letters (b in climb).
  - Reject any form that is a real word (ship a small list of common words) or another word in the child's list.
  - Add these rules as tests in `wordList.test.ts`.

**N4. After the daily maximum, the app keeps promising minutes it won't give.**
- **Steps:**
  1. Maya earns her 60 minutes. Home says "You added all 60 minutes today."
  2. But every subject chip says **"Done for today"**, including Logic, which she hadn't done that day, and the help line still says "Practice adds minutes to your jar" (`child-08`).
  3. She asks for time and the parent denies with the note "Do a set first". The sheet then reads "Not this time / Alex says: Do a set first. / **You can still practice to add minutes.** / Practice" (`child-16`).
- **Same problem in the empty-jar sheet:** it always says "Practice to add more minutes." (`funShell.ts:89`), with no check for the cap.
- **Why it matters:**
  - The child does the set the app asked for, gets nothing, and learns that the app says untrue things.
  - "Done for today" on a subject she never touched reads as "you already did this".
- **Fix:**
  - `src/kid/home.ts:97`: when capped, show "No minutes left today" (or "Practice only") on every subject, and hide the "adds minutes" help line.
  - `src/kid/askTime.ts:106` and `src/kid/funShell.ts:89`: use a capped line: "You've added all your minutes today. Practice still counts for your streak."
  - The parent app should not offer "Do a set first" while the child is capped (parent seat).

**N5. "Mainly about" questions show the answer above the question.**
- **Steps:** band-3 reading, "What is this passage mainly about?" (5 items) or "What is this story mainly about?" (2 items). The passage title stays on screen and paraphrases the right choice:
  - "Tides" → "What tides are and what causes them"
  - "How seeds travel" → "Ways that seeds get carried to new places"
  - "Sink or float" → "Why some things float and others sink"
  - "How a fridge works" → "A fridge moves heat out of the box"
  - "The paper bridge" → "Two friends testing ways to build a bridge"
  - "The yellow leaves" → "Finding out why a plant looked unwell"
  - "Layers of the sea" → "How light changes with ocean depth"
- **Cause:** `src/kid/practiceView.ts:49` hides the title only for "title", "main idea" and "mostly about". Found in code and the bank; no screenshot.
- **Why it matters:** these are the main-idea items, the hardest reading skill in grades 4–5, and the answer is printed.
- **Fix:** hide the title for every `read.main` question by skill, not by wording: `q.skill === 'read.main' || asksForTitle(q)`. Add a bank test that no `read.main` answer shares two or more content words with its passage title.

**N6. Test-wise cues let a child score without reading or thinking** (static audit of 3,000 samples per generator).
- **Longest answer:** in band-3 reading, the right answer is the single longest choice **60%** of the time (band 2: 28%; band 1: 15%; chance: about 25%).
- **Deduce (logic):** "No" is offered in 9 items and is right in **all 9**. "Can't tell" is offered in 26 and is right in only 2. "Yes…" is right in 2 of 14.
- **Rounding:** wrong answers that can't be rounded numbers. "Round 913 to the nearest 10." offers 911; "Round 489 to the nearest 10." offers 491.
- **"Together" word problems** offer the parts as wrong answers. "A pencil costs 46 cents and an eraser costs 40 cents. How many cents do they cost together?" offers 40 and 46. "Two sticks, 24 cm and 23 cm…" offers 23, 24 and 1.
- **Homophones** pad with non-words, leaving a 50/50. "We go to the library each ___." offers week, weak, **wek** and **weke**. "I ___ my friend Ana very well." offers know, no, **noe** and **kno**.
- **Synonyms** offer a noun from the scene plus the opposite. "Which word means almost the same as 'shiny'? The coin was shiny." offers bright, **pocket**, **dull** and smooth, so only two choices are real.
- **Why it matters:** a 10-year-old learns "pick the longest", "always No" and "it ends in 0" within a week and gets 4 of 5 without reading.
- **Fix:**
  - `src/logic/bank/passages3a.ts` and `passages3b.ts`: rewrite choices to similar lengths. Add a bank test: in each band, the answer is the unique longest choice in at most 30% of items.
  - `src/logic/bank/deduce.ts`: balance Yes, No and Can't tell so each is right about a third of the time.
  - `src/logic/bank/math3.ts` rounding: every wrong answer is a multiple of 10 (900, 920, 1000).
  - `src/logic/bank/wordProblems.ts`: "together" wrong answers come from real errors (subtracting: 6; off by ten: 76, 96; tens only: 80), never the given parts.
  - `src/logic/bank/meaning2.ts`: homophone items use two real homophones and two real near-words. Synonym items use three words of the same kind as the answer.

### MEDIUM

**N7. Grammar errors in explanations the child reads and hears.**
- **What happens:** "1 tens", "1 ones", "1 tenths", "1 hundredths", "1 spaces", "1 more fill", "1 batches".
- **Where:** these come from place value, subtraction, make-10, decimals and word-problem templates, which are among the most common items in grades 1–4. The full list is in section 4.5.
- **Why it matters:** this is a literacy app, and it models "1 tens" thousands of times.
- **Fix:**
  - Add one `plural(n, 'ten')` helper in `src/logic/bank/util.ts` and use it in `math1.ts` (make-10: "1 space is full. 9 more fill…" / "9 spaces are full. 1 more fills…"), `math2.ts` (place, sub100, sub100r), `math3.ts` (decimals) and `wordProblems.ts` (batches).
  - Add a bank test that scans every generated explanation for `\b1 (tens|ones|tenths|hundredths|spaces|batches)\b` and "1 more fill ".

**N8. The streak number didn't go up after Maya's pass.**
- **Steps:**
  1. Before Maya's first set of the day, Home said "9 days in a row" with Thursday shown as "today, not yet" (`child-01`).
  2. After she passed ("That's a pass. 15 minutes added to your jar. 9 days in a row", `child-04`), Thursday turned "done", but the number stayed at 9 for the rest of the session, through reloads and a demo reset (`child-08`).
  3. Theo's number did go up after his pass (10 to 11).
- **Likely cause:** either the demo seed and the demo streak math disagree (`src/shared/demo/rules.ts` `streakDaysAt` against the seeded history), or the count misses today in some cases. Separately, `src/kid/sync.ts:105` hard-codes `passedToday: false`, so the week row depends entirely on the server's `pass_days`. A pass made offline, or before the next pull, never lights today's dot.
- **Why it matters:** the streak is the only long-term reason to come back. "Thursday done" next to an unchanged number looks like the work didn't count.
- **Fix:**
  - `src/kid/sync.ts`: set `passedToday` from the device's own record of a set passed today.
  - `src/logic/streak.ts`: when `passedToday` is true and the server's count doesn't include today yet, show count + 1.
  - Add a demo test that a pass today raises `streak_days` by one, and check the seed in `src/shared/demo/` against `streakDaysAt`.

**N9. On the Play side, K–1 hears nothing, and times are abstract.**
- **Steps** (Theo before play hours):
  - The Play card says play opens later, and tapping a locked video shows a toast. Neither is spoken, and there is no speaker button (`child-24`).
  - Home "Hear this" says "You have 25 minutes in your jar. Play opens in 3 hours." "3 hours" means nothing to a 5-year-old.
  - Offline, "Hear this" says only "You have 32 minutes in your jar." and skips "Offline. Minutes can only be added when you're online." (`child-26`).
  - Toggle's rule and Pairs' sizes are text only (`child-27`).
- **Bedtime** is silent by design; that is fine at night.
- **Why it matters:** the Play tab is where a 5-year-old spends most taps. A silent locked tile gets tapped again and again, and the child goes to a parent.
- **Fix:**
  - `src/kid/play.ts` `stateCard`: add the same "Hear this" speaker as Home, and in band 1 speak the toast when a locked tile is tapped.
  - `src/kid/home.ts`: include the offline line in the "Hear this" text.
  - `src/kid/copy.ts`: for band 1, add a small clock face with the opening time and a familiar anchor ("after lunch", "after school"). Keep "in 3 hours" for ages 8 and up.
  - `src/kid/toggle.ts`: put a speaker on the rule line in band 1.

**N10. On phones, the choices are pushed off the first screen.**
- **Steps:**
  - iPhone 390×844, the first reading question: the full passage, "Read it to me", the prompt and "Read to me" push all four choices below the fold (`child-06`).
  - The logic 2×2 grid is cut off at the bottom (`child-10`).
  - In landscape (844×390), only 1 of 4 choices is visible; they sit at 274–598 px in a 390 px screen (`child-28`).
- **Why it matters:** the child answers from the first choices they see, or scrolls back and forth between the text and the answers.
- **Fix:** in `src/kid/css/practice.css`:
  - On short screens, cap the passage at about 40% of the viewport height with its own scroll, and keep the choices in view.
  - In landscape, lay the choices out 2×2 in the right column.
  - Size the logic grid to `min(100vw - 32px, 42vh)`.

**N11. "Green" shapes are drawn teal.**
- **What happens:** `src/kid/shapes.ts` paints the word "green" with `--words` (#08707e), a dark teal. Logic items and explanations say "green" ("The other three are all green.") (`child-09`, `child-10`).
- **Why it matters:** a 5- to 7-year-old calls #08707e "blue", especially next to the blue math shapes, and then argues with the answer.
- **Fix:** add a true green to the content palette (distinct from the right-answer green) and use it in `WORD_PAINT`. Or change `TONE_WORD.words` in `src/logic/bank/logic.ts` to a color the drawing really is and that a 5-year-old can name (pink, purple).

**N12. When play is closed, results don't say why there is no "Go play".**
- **Steps:** Theo finishes a set before play hours. The results show "Try again / Choose a subject / See my answers" and nothing about when play opens (play state seen in `child-24`).
- **Why it matters:** a child who just earned minutes wants to spend them. The missing button looks like a bug.
- **Fix:** in `src/kid/results.ts`, when `playState.canPlay` is false, add the block line from `blockCopy` ("You can play at 3:00 pm") and speak it in band 1.

### LOW

**N13. The ask sheet offers "It's the weekend" on a Thursday, and the Ask row stays after the 5-ask limit.**
- **What happens:** the child fills in the amount and reason, taps Send, and only then sees "That's 5 asks today" (`child-15`).
- **Fix:**
  - `src/kid/askTime.ts` `formMarkup`: filter out `weekend` unless the family's local day is a Saturday, Sunday or holiday.
  - `canAsk`: also require `m.requestsToday < 5`.
  - `src/kid/play.ts` `askRow`: show "You've asked 5 times today" with no button.

**N14. After an approval, the jar chip behind the sheet is stale.**
- **What happens:** the sheet says "Now you have 12 minutes in your jar" while the chip behind it shows the old number until the sheet closes (`child-17`).
- **Fix:** in `src/kid/play.ts`, update the hub chip and tab label on every store change, even while a sheet is open. `main.ts` currently skips re-rendering while `.sheet-layer` exists, so patch the chip in place.

**N15. A video still needed a second tap to start in my test** (`child-12`, `child-13`).
- **What happens:** the autoplay grace period (`AUTOPLAY_GRACE_MS = 2500`) ran out and the start cover came back.
- **Fix:** test on a real iPhone and iPad Home Screen app. If iOS blocks autoplay with sound, start muted on the tile tap and unmute on the first tap in the player (`src/kid/player.ts`).

**N16. "See my answers" leaves out the sentence for fill-in items.**
- **What happens:** "Which word fits the sentence?" shows only "You picked no. The answer is know." without "I ___ my friend Ana very well.", so the child can't tell which question it was.
- **Fix:** in `src/kid/results.ts:57`, include `q.sentence` under the prompt.

**N17. A Words set had 4 spelling-list items, though Home promises "3 from your spelling list"** (`child-05` set).
- **Fix:** in `src/logic/bank/select.ts`, cap list items at the promised count, or change the copy to "Up to 3…".

**N18. Two read buttons on one reading screen.**
- **What happens:** "Read it to me" under the story and "Read to me" under the question (`child-07`, `child-28`). A child doesn't know which does what.
- **Fix:** in `src/kid/practiceView.ts`, label them "Read the story" and "Read the question".

**N19. Spoken questions run together.**
- **What happens:**
  - The voice says "7 plus what equals 10 Is it 7, 3, 4, or 2?" with no pause before "Is it".
  - Gaps are read as the word "blank" ("I blank my friend Ana very well."), which a 5-year-old hears as a word.
- **Fix:** in `src/kid/practiceView.ts` `readAloudText`, add a full stop when the base text doesn't end in `.?!`, and speak a gap as a short pause followed by "what word?".

**N20. Logic explanations use letter-pattern jargon.**
- **What happens:** "The pattern repeats A B. Next comes a blue circle." A 7-year-old doesn't know A B notation (`src/logic/bank/logic.ts:72`, `child-09`).
- **Fix:** name the real items: "It goes circle, square, circle, square. Next comes a circle."

**N21. Grade 3 starts on grade-2 basics.**
- **What happens:** Maya, set to grades 2–3, started band 2 at level 1, which serves grade-2 basics. "Which number has 1 tens and 2 ones?" is a level-1 item in this band. An 8-year-old in grade 3 finds that babyish for the first several sets (`child-02`).
- **Fix:** in `src/logic/bank/adaptivity.ts`, start the upper grade of each band at level 2.

**N22. Orange shapes use the minutes color.**
- **What happens:** `WORD_PAINT.orange` is `--jar`, and the token comment says "minutes, and nothing else". An orange shape looks like "minutes".
- **Fix:** add a separate content orange in `src/kid/shapes.ts`.

**N23. Clock changes (note only).**
- **What happens:** in the demo, the "server" is the device clock, so shifting the clock 9 hours forward simply produced bedtime (`child-25`). In production, the play state uses `serverNow` (device time plus an offset that refreshes on focus, on visibility, and every 60 s), so a child who changes the clock in Settings is corrected when they come back.
- **What's left:** the risk is only the gap between refreshes.
- **Fix:** nothing urgent. Optionally, also refresh on `pageshow` in `src/kid/pairedRuntime.ts`, so a page restored from the back-forward cache corrects its clock at once.

### 4.5 Every incorrect or bad question I found (verbatim)

| # | Item (verbatim) | Where | Problem | Fix |
|---|---|---|---|---|
| Q1 | "Which number has 1 tens and 3 ones?" / "1 tens is 10, and 3 ones more makes 13." | `math2.ts` place, L1 | "1 tens" | "1 ten" |
| Q2 | "Which number is 8 hundreds, 0 tens and 1 ones?" / "Then 1 ones: 801." | `math2.ts` place, L3 | "1 ones" | "1 one" |
| Q3 | "24 take away 3: 4 − 3 = 1 ones, and the tens stay. 21." | `math2.ts` sub100, L1 | "1 ones" | `plural()` |
| Q4 | "7 tens − 1 tens = 6 tens, and the 1 ones stay. 61." | `math2.ts` sub100, L2 | "1 tens", "1 ones" | `plural()` |
| Q5 | "Not enough ones to take 9, so trade a ten: 14 − 9 = 5, and 1 tens are left. 15." | `math2.ts` sub100r | "1 tens are left" | "1 ten is left" |
| Q6 | "How do you write 1 tenths as a decimal?" / "1 tenths is 0.1." | `math3.ts` decimals | "1 tenths" | "1 tenth" |
| Q7 | "How do you write 1 hundredths as a decimal?" / "1 hundredths is 0.01." | `math3.ts` decimals | "1 hundredths" | "1 hundredth" |
| Q8 | "9 spaces are full. 1 more fill the ten-frame: 9 + 1 = 10." | `math1.ts` make10 | "1 more fill" | "1 more fills" |
| Q9 | "1 spaces are full. 9 more fill the ten-frame: 1 + 9 = 10." | `math1.ts` make10 | "1 spaces are" | "1 space is" |
| Q10 | "Quinn uses 250 grams of flour for each batch of cookies. A bag has 1000 grams. After 1 batches, how many grams are left?" Wrong answers 1250, 250, **751** | `wordProblems.ts` (band 3 word2, L1) | "1 batches". 751 comes from no real mistake. The template yields only 3 different problems. | Use 2–3 batches, `plural()`, and wrong answers from real errors (forgot to multiply, added instead of subtracting). |
| Q11 | "541 + 14 = ?" / "Ones: 1 + 4 = 5. Tens: 4 + 1 = 5. 555." | `math2.ts` add100, L3 (band 2) | A level-3 item with no regrouping; the explanation skips the hundreds. | Require a regroup at L3; explain all three places. |
| Q12 | "Round 913 to the nearest 10." with 911; "Round 489 to the nearest 10." with 491 | `math3.ts` round, L1 | Non-round wrong answers are free eliminations. | Wrong answers must be multiples of 10. |
| Q13 | "A pencil costs 46 cents and an eraser costs 40 cents. How many cents do they cost together?" with 40, 6, 46 | `wordProblems.ts` (band 2 word1, L1) | Two wrong answers are the given parts. "Together" can't be smaller than a part. | Use real errors: off by ten (76, 96), tens only (80); keep 6 (subtracted). |
| Q14 | "Two sticks, 24 cm and 23 cm, are laid end to end. How many cm long are they together?" with 23, 24, 1 | `wordProblems.ts` | Same as Q13. | Same as Q13. |
| Q15 | "What fraction is shaded?" (4 equal parts, 1 shaded) with 1/3, 3/4, **1/5** | `math2.ts` fractions | 1/5 matches no way of seeing the picture. | Use 1/3 (shaded to unshaded), 3/4 (the unshaded part), 4/1 (flipped). |
| Q16 | "What fraction is shaded?" (8 parts, 4 shaded) with **4/10, 4/9, 4/7** | `math2.ts` fractions | All keep the numerator; none is a real error. Never offer 1/2 here, since it equals 4/8. | Use 4/4 (shaded to unshaded), 8/4 (flipped), 3/8 (miscount). |
| Q17 | "Which word means almost the same as 'shiny'?" / "Shiny and bright both mean giving off light." | `meaning2.ts` | Wrong: a coin reflects light; it doesn't give off light. | "Shiny and bright both describe something that gleams in the light." |
| Q18 | "I ___ my friend Ana very well." / "Know means to be sure of." | `meaning2.ts` | Wrong sense: here "know" means to be familiar with a person. | "Know here means you have met and understand someone. No means not any." |
| Q19 | "We go to the library each ___." with week, weak, wek, weke | `meaning2.ts` | Non-words pad a 50/50. | Use two real homophones and two real words that look close but don't fit (wake, weed). |
| Q20 | "Which word means almost the same as 'shiny'? The coin was shiny." with bright, pocket, dull, smooth; "…'sick'? Uma was sick on Monday." with ill, sleepy, bed, healthy | `meaning2.ts` | A noun from the scene and the opposite are free eliminations. | Three wrong words of the same kind as the answer. |
| Q21 | "How late was the library book?" → "Two days" (due Friday, found Sunday evening, returned "the next morning") | `passages3a.ts` r3-overdue | A careful child counts Saturday, Sunday and Monday: 3 days. | Make it due on Saturday (then Monday is 2 days late), or ask "How late did Ben say the book was?". |
| Q22 | "Which place has the most similar weather all year?" | `passages2.ts` r2-seasons | The passage is about seasons and sunlight, not weather (equatorial places have big wet and dry seasons). The distractor "A place that tilts away" isn't a place. | "Which place has the smallest change in seasons?" |
| Q23 | "What is this passage mainly about?" under the title "Tides" → "What tides are and what causes them" (and 6 more, N5) | `passages3a.ts`, `passages3b.ts` + `practiceView.ts:49` | The title shows the answer. | Hide the title for `read.main`. |
| Q24 | Spelling-list wrong answers: ggarden, gardene, plaent, plinet, plaet, plannet, plante, **plant**, penicl, pncil, thudner, thunedr (live); ffriend, ssaid, wwhich, tthey, bbusy, ppencil, iisland, saidd, theyy, New Yyork, Newe York, ice ccream, **fried** (friend), **thy** (they) (sample) | `wordList.ts` | Impossible forms and real words (N3). | N3 rules. |
| Q25 | "light: liyt, ligt, lihgt"; "climb: clim, climm, clib" | spelling bank | "liyt" and "clib" are not errors children make. | lite, lyte; clime, clymb. |
| Q26 | Spelling sentence "The sand castle fell in the tide." | spelling bank (castle) | Odd English: the tide washes a sand castle away. | "The tide washed the sand castle away." |
| Q27 | Deduce: "No" offered 9 times, right 9 times; "Can't tell" right 2 of 26; "Yes…" right 2 of 14 | `deduce.ts` | The answer can be learned without reasoning (N6). | Balance the answers. |
| Q28 | Band-3 reading: the right answer is the unique longest choice in 60% of items | `passages3a.ts`, `passages3b.ts` | "Pick the longest" works (N6). | Match the lengths; add a bank test. |
| Q29 | Tiny or skewed pools: add-within-10 level 1 answer is "5" 52.5% of the time; balance level 1 answer is "6" 52.1%; decimal pools have only 9 and 7 different items; ×12 level 1 is all ×11 facts | `math1.ts`, `logic.ts`, `math3.ts` | Children memorize the answer, not the skill. | Spread answers evenly; at least 30 items per pool and level; mix the facts. |
| Q30 | Pattern explanation "The pattern repeats A B. Next comes a blue circle." | `logic.ts:72` | Jargon (N20). | Name the items. |

---

## 5. To reach 9+

1. **Make the score impossible to fake.**
   - One live set per child, enforced by a tab lock and by the server cancelling older tokens.
   - Same-day cooldown for any question whose answer was shown.
   - Grading on the server, so `p_correct` is never trusted.
   - Remove the test-wise cues (longest answer, "No" always right, non-round rounding answers, parts as "together" answers, non-word padding) and keep them out with bank tests.
2. **Make K–1 fully audio-first.**
   - Read passages aloud on arrival.
   - Speak every message on the Play side: the state card, locked-tile toasts, game rules, the offline line and results when play is closed.
   - Show times as a clock face plus a familiar anchor.
   - A 5-year-old should never meet text they have to read to continue.
3. **Put a content gate in CI.** Every generated item passes automated checks:
   - plural agreement ("1 ten");
   - no misspelling that starts with a double letter or is a real word;
   - the title hidden for every main-idea item;
   - color words that match the paint;
   - wrong answers of the same kind and similar length as the right one;
   - at least 30 different items per pool and level.
4. **Make the cap and the streak honest.**
   - Once the daily maximum is reached, no screen promises minutes.
   - Untouched subjects never say "Done".
   - The streak dot and count update the moment a set passes.
5. **Keep the choices on the first screen on every phone layout,** in portrait and landscape, for reading and logic.
6. **Give children a reason to come back that isn't YouTube** (still largely open from round 1):
   - pay a little more for harder levels;
   - add a second answer format per set (drag clock hands, place a point on a number line, build a word from letter tiles);
   - fact pairs in Pairs, drawn from the child's weakest skill;
   - new passages each week.
7. **Run a real-device pass** on an iPhone and an iPad Home Screen app with Guided Access:
   - video starting on the first tap;
   - speech with the silent switch on;
   - leaving and returning to the app;
   - a changed clock;
   - offline;
   - the daily play limit stopping a video on the dot.
