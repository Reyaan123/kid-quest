# Round 1 critique: child experience

Critic: child-experience seat. This seat combines an elementary teacher (K–5 curriculum, reading levels, misconceptions), a children's UX researcher and a game designer.
Method: I used the live demo (`/kid/` and `/parent/` in one isolated browser context) on an iPhone 390×844, an iPad 1024×768 landscape and an iPhone in landscape. I played as Maya (grades 2–3, then switched to grades 4–5 in the parent rules) and as Theo (K–1). I finished 18 practice sets and abandoned 4 more partway, across every subject and band, played Pairs and Toggle up to level 8, and walked through: a video, ask-for-time with approval, pause mid-game, before play hours, bedtime (clock shifted to 8:36 pm), offline mid-set, leaving mid-set, reloading, fast tapping and the idle prompt. I read every file in `src/logic/bank/` and checked items by hand. Then I sampled 4,000 questions per generator and level with a read-only script (`esbuild` bundle of the banks, no code changed) to measure how often each problem shows up.
Screenshots: `shots/child-01…44-*.png`.

---

## 1. Scores

| | Score | One-line verdict |
|---|---|---|
| **Overall** | **4.5 / 10** | The core loop and state handling work and look calm and well made. But the app fails the three things that decide whether children use it: content that fits their age, access for children who can't read yet, and a reason to come back that isn't YouTube. |
| Age 6 (K–1, Theo, early reader) | **4 / 10** | Big targets and good dots and ten-frames. But answer choices, feedback, results and Home lines are never spoken. Zeros are slashed (Ø). Logic gives him "102, 77, 52, 27, ?". "Which word is this?" shows no word. |
| Age 8 (grades 2–3, Maya, wants YouTube now) | **5 / 10** | Play is two taps away and the jar is clear. Then the video shelf is Baby Shark, CoComelon and Five Little Ducks. The jar doesn't update after a parent says yes. Logic is kindergarten-level. "1 minutes". |
| Age 10 (grades 4–5, hates babyish, games the system) | **4 / 10** | The band-3 reading and if-then items are genuinely good. But the toddler videos, AB shape patterns and "17, 27, 37, 47, ?" are insulting. The level system can be pinned at "easy" forever with full pay. Free re-rolls, memorizable passages and the YouTube embed's links let a child beat the rules. |

What works and should be kept: instant feedback with no Check button; real misconception distractors in arithmetic (66 − 7 offered 61 / 69 / 49); the too-fast guard ("That was too quick to count…"); a pause sheet that can't be dismissed (Escape and taps underneath do nothing, and the clock freezes); the idle prompt at 60 s; the calm bedtime screen; read-aloud of passages at rate 0.85 that works; `spokenMath` ("5 plus what equals 10"); a leave-set confirmation; double taps that are ignored after the first; the iPad two-column Home.

---

## 2. Content audit (bank and generator items)

The rates come from 4,000 samples per generator and level. A "fix" is the exact change I'd make.

### 2.1 Factually or mathematically wrong

| # | Item (quote) | Where | Problem | Fix |
|---|---|---|---|---|
| C1 | "What is this shape called?" (square) with **rectangle** and **rhombus** offered as wrong answers | `math1.ts:155–161` | A square *is* a rectangle and a rhombus (CCSS 3.G.1). The item teaches a misconception children have to unlearn in grade 3. It shows up in **32.5% of band-1 level-1 shape items**. | For a square, never use rectangle or rhombus as distractors. Use triangle, circle or hexagon, or ask "Which shape has 4 equal sides and 4 square corners?". |
| C2 | "Because plants release oxygen, the air near a healthy forest is rich in it." | `passages3a.ts:52` (r3-roots) | This is a myth. Atmospheric oxygen is well mixed at about 21% everywhere. It breaks PRODUCT 14.4 ("no fun facts that are myths"). | Delete the sentence, or use "Plants release oxygen, the gas people and animals breathe." |
| C3 | Tides: "the ocean… bulges toward the moon… Most places have two high tides… each day" | `passages3a.ts:6–9` (r3-tides) | One bulge and one spin per day gives one high tide, so the passage contradicts itself. A thinking 10-year-old will notice. The explanation also cites "the first paragraph", but the passage has only one paragraph. | Add "A second bulge forms on the far side of Earth, so a beach passes through two bulges a day." Change the explanation to "The passage says…". |
| C4 | "What does blood carry to every part of you?" — **Oxygen**; wrong: **Sugar**, **Water**, Pulse | `passages2.ts:82` (r2-heart) | Blood does carry sugar and water, so two distractors are true. | Use the distractors "Air bubbles" and "Bone", or ask "What does blood carry from your lungs?". |
| C5 | "It often snows here in **february**." / "art class on **wednesday**" | `spelling3.ts:15–16` | The correct answer is taught in lowercase. Months and days are proper nouns. | Capitalize them (allow proper nouns in the bank and compare case-sensitively), or remove the two words. |
| C6 | "How many plums **does** Kofi have?" — **Two** | `passages1.ts:121` (r1-plums) | He ate one and gave one away, so he now has none. A careful child is marked wrong. | Ask "How many plums did Kofi have at the start?". |
| C7 | "Where does a frog start?" — **In a pond**; wrong: **As an egg** | `passages1.ts:57` (r1-tadpole) | The first sentence is "A frog starts as an egg". A 6-year-old who picks the literal text is told they are wrong. | Ask "Where are the frog eggs?", or replace that distractor with "In a tree". |
| C8 | "Rule: a card with a vowel on one side has an even number **on the back**." | `deduce.ts:62` | "On the back" is ambiguous when the vowel is on the hidden side, so "Only A" becomes defensible. (This Wason item is also too hard for most 9-year-olds.) | Write "…on the other side." Show it only at level 3. |
| C9 | Distractor "**Trapezium**" | `deduce.ts:86` | That is UK usage. In US English a "trapezium" has no parallel sides. | Use "Trapezoid". |
| C10 | "Xavi **may** play. Xavi **may not** play." | `deduce.ts:48` | "May not" can mean permission or possibility. | Write "Xavi is not allowed to play." |
| C11 | "8 + 8 = ?" with the choice **0** | `math1.ts:134` (`Math.abs(a - b)`) | No child answers 0 for 8 + 8, so this is an absurd distractor (PRODUCT 14.4). It appears in **49.7% of add20 level-2 items** and 15.5% at level 3. I saw it live. | When `a === b`, drop `|a−b|` and use sum ± 2 or `a + 10`. |
| C12 | "What fraction is shaded?" — the answer is always **1/2** at level 1 | `math2.ts:210–217` | The answer is 1/2 in 100% of level-1 and 50.5% of level-2 items, so children learn "it's always 1/2". The distractors "1/1" and "2/1" aren't plausible in grade 2. | At level 1, mix halves, fourths and non-examples with unequal parts ("Is this cut into halves?"). Use the distractors 1/4, 2/2 and 2/4. |
| C13 | Grades 4–5 "Comparing fractions" never compares unlike denominators with non-unit numerators | `math3.ts:72–96` | The sample shows 0% at every level. 4.NF.2 (2/3 vs 3/4) is missing. Level 3, "closest to 1", is the same-denominator task in new words. | Level 2: unlike denominators where one is a multiple of the other (3/4 vs 5/8). Level 3: compare to 1/2 (5/8 vs 3/7) with an explanation. |
| C14 | Odd one out: filled diamond / outlined diamond / **outlined circle** / outlined hexagon, answer "filled diamond" | `logic.ts:126–149` | The circle is the only shape without corners, so a second answer is defensible. **19–33% of shape odd-one-out items** have exactly one circle among cornered shapes while the answer is something else. I picked the circle and was told "Not this one" (`child-19`). | When the rule is colour or fill, use only cornered shapes, or put at least 2 circles in the set. Add a validator that rejects a set where any non-answer item is unique on another attribute (shape, roundness, count). |
| C15 | "4 − 2 = ?" shows **4 dots**, none taken away | `math1.ts:49` (sub10 visual) | The picture invites the child to count to 4 (`child-29`). | Draw `b` dots hollow or crossed out, labelled "4 dots, take away 2". |
| C16 | Level-3 make-10 explanation: "7 spaces are full. 3 more fill the ten-frame" with no ten-frame shown | `math1.ts:64` | The explanation refers to a picture that isn't on screen. | Use a different explanation when there's no visual: "7 + 3 = 10. 3 more make 10." |

### 2.2 Wrong for the child's age or reading level

| # | Item | Where | Problem | Fix |
|---|---|---|---|---|
| A1 | Logic difficulty ignores the grade band. K–1 Theo at level 2–3 got "**102, 77, 52, 27, ?**" (−25), "8, 13, 19, 24, 30, ?" and "7, 8, 18, 19, 29, ?" (`child-32`). **39.9% of level-3 number patterns are square numbers or ×3**, and those go to 6-year-olds too. Grades 4–5 Maya at level 1 got an AB shape pattern and "17, 27, 37, 47, ?". | `select.ts:37–41`, `logic.ts:104–124` | The same `LOGIC` generators run for every band, and the band only adds skills. That is age-inappropriate in both directions. | Pass `band` into every logic generator. Band 1: steps of 1, 2, 5 or 10 within 30; AB, AAB and ABB only; colour or shape odd-one-out. Band 2: steps up to 25 and alternating steps. Band 3: ×2, ×3, squares, growing patterns, two-rule grids and balance with 3 kinds of shape. |
| A2 | K–1 shape names: choices "square / **rhombus** / hexagon / circle" are never read aloud | `math1.ts:150–165`, `practiceView.ts:64` | "Rhombus" isn't K–1 vocabulary (K.G.2 lists circle, square, triangle, rectangle and hexagon). Theo also can't decode "circle", so the shape item becomes a reading test (`child-28`). | Band 1: speak every text choice and remove "rhombus". |
| A3 | Rhymes ("Which word rhymes with 'fish'?": cup / fox / fin / dish): only the prompt is spoken | `meaning1.ts`, `practice.ts:109` | Rhyming is a listening skill. If the choices aren't spoken, a pre-reader is tested on decoding instead. | Speak the choices ("fish… cup, fox, fin, dish") and give each choice a hear-it affordance. |
| A4 | "**Which word is this?**" with only "Time for ___ now." on screen | `words.ts:59` | No word is shown. If audio fails (silent switch, no voice) the item can't be answered (`child-30`). | Write "Tap the word you hear." and add a large replay button next to the sentence. |
| A5 | Audio-only sight words whose distractors are **homophones**: one/**won**, two/**too**, here/**hear**, there/**their**, sun/**son** | `spelling1.ts:12, 56, 57, 65, 66` | The audio says "sun" and "son" sounds exactly the same. I picked "son" live and was told "This word is 'sun'". That is unfair at K–1. | Use look-alikes that don't sound the same: one → once / on / oen; two → tow / twe / tw; here → hare / her / hree; there → three / these / thore; sun → sin / sum / nus. |
| A6 | Grades 4–5 band uses grade-3 content: "Which fraction is the biggest? 5/6, 2/6, 4/6, 3/6", "Round 40 to the nearest 10", and levels 1–2 of rounding are identical | `math3.ts` | A 10-year-old calls it babyish, and the levels don't climb. | Start band 3 where band 2 ends. Remove degenerate items (n % 10 === 0). Make levels 1, 2 and 3 differ. |
| A7 | Long word problems with no "Read to me" in band 2 ("Isla has 45 library books and returns 12…") | `practiceView.ts:64–67` | Struggling grade-2 readers fail the reading rather than the math. | Offer Read to me on word problems and balance items in band 2. |
| A8 | Band-1 passage text is 20/32 | CSS vs DESIGN 4.4 | The spec says 22/34 for early readers. | Use 22/34. |

### 2.3 Unsafe or inappropriate words shown to children

| # | Item | Where | Fix |
|---|---|---|---|
| S1 | "**bussy**" as a misspelling of "busy" (an explicit slang term) shown to 7- and 8-year-olds | `spelling2.ts:149` | Replace it with "bizzy" or "buisy". Add a blocklist test over every distractor and generated misspelling. |
| S2 | "**god**" offered as the wrong answer for "dog" (to 5-year-olds) | `spelling1.ts:30` | Use "dgo" or "dot". |
| S3 | "**drug**", "**dram**" (a measure of whisky) for "drum"; "**hemp**" for "help"; "**flog**" for "flag"; "**urn**", "**unto**", "**nav**", "**awry**", "**sin**" | `spelling1.ts:93, 78, 96, 35, 74, 51, 80, 12` | Use neutral visual non-words ("drun", "hepl", "flaq") or common CVC words. |
| S4 | Tapping on the fish tank ("Femi taps the glass and Pip swims off") | `passages1.ts:63, 66` | It models stressing a pet. Use "Femi waves and Pip swims off." |

### 2.4 Ambiguous or loose items (a child can argue another answer)

| # | Item | Where | Fix |
|---|---|---|---|
| B1 | "Why does the moon's shape seem to change?"; the distractor "It travels around Earth every month" is the actual cause | `passages2.ts:47` | Replace the distractor with "Clouds cover part of it". |
| B2 | "Why can the back of a fridge feel warm?"; the distractor "The compressor squeezes the gas" is a valid cause | `passages3a.ts:46` | Replace it with "The light inside is hot". |
| B3 | "What does the sun give us?"; the distractor "Day and night" is arguably true. The second question is tagged `read.sequence` but tests cause and effect | `passages1.ts:89–90` | Use the distractor "Rain and snow". Tag the second question `read.detail`. |
| B4 | "What is the best title for this passage?" — "How to read a map", while the passage shown on screen is titled "Reading a map" | `passages2.ts:65`, `practiceView.ts:46` | The title gives the answer away. Hide the title for main-idea and title questions. |
| B5 | Level-3 patterns AABBC with only 6–8 items shown (fewer than two full repeats) | `logic.ts:36, 49` | Show at least 2 full units (10 or more items, or 2 rows). |
| B6 | "Pays 100 cents **for** a toy that costs 47 cents" | `wordProblems.ts:41–42` | Write "pays with 100 cents". Also make "45 library books" smaller and write out "how many **grams**". |
| B7 | "Which spelling is right?" with generated swaps of the first two letters ("**epncil**", "**siland**", "**pecnil**") | `wordList.ts:133` | No child writes these. Don't transpose at position 0; prefer the vowel-team and double-letter rules. |
| B8 | Shape-name items with only 3 choices (13.3% at level 1, 7.6% at level 3) | `math1.ts:161` | The list is sliced before duplicates are removed. Dedupe first, then slice. |
| B9 | "orange diamond / orange hexagon" are drawn in the reading tone, which looks **brown** | `logic.ts:10` | Call that tone "brown" or use a real orange. |

### 2.5 Copy and grammar in kid-facing text

| # | Text | Where | Fix |
|---|---|---|---|
| G1 | "The gap needs **a orange** hexagon." (about 25% of level-1 and level-2 grid explanations) | `logic.ts:188` | Choose "a" or "an" from the first sound of the word. |
| G2 | "1 **minutes**" under the jar | `shared/ui/jar.ts:131` (the visible unit is hard-coded) | Pluralize, as `jar.ts:37` already does for the label. |
| G3 | "Not this one. The answer is **The** flag was hanging limp." | `shared/ui/quiz.ts:120` | Write "Not this one. The answer: the flag was hanging limp." (lowercase the first letter, or quote it). |
| G4 | "**Three in a row: 3**" and "**Correct: 33**" | restates in `math1.ts` count and `wordProblems` | Restate with the unit or the equation: "Three in a row: 3 dots", "Correct: 45 − 12 = 33". |
| G5 | Mixed US and UK English **in a spelling app**. The UI says "Practise now…" right above a **Practice** button (`child-23`), and also "You can still practise", "Have another go" and "Cross" (meaning angry). The passages use "colours", "metres", "kilometre", "vapour", "pedalled", "biscuits" and "Gran", while the bank teaches US spellings (color, favorite, practice). One band says "vapor" and the next "vapour" in two passages both titled "Where rain comes from". | `kid/copy.ts:75, 80`, `kid/askTime.ts:88`, `kid/results.ts:33`, `passages*.ts`, `wordProblems.ts:99–151`, `logic.ts:187–188`, `deduce.ts:16` | Choose US English, as the bank comment says, and add a test that lints every kid-facing string against a list of British forms. |
| G6 | The same topics repeat across bands: "The octopus" (with the same "How many hearts?" question and the same distractors), "Your heart", "Where rain comes from", moon, maps, and the glasses story ending ("The leaves… separate") | `passages2.ts` vs `passages3a.ts` / `passages3b.ts` | Use different topics in each band. A child who moves up a band shouldn't recognize the passages. |
| G7 | Wrong-answer explanations recompute the answer instead of naming the child's mistake. "Ones: 5 − 5 = 0. Tens: 4 − 0 = 4. 40." puzzles a grade-2 child ("where did 0 come from?"). "You can't take 7 from 6" builds the "you can't subtract a bigger number" misconception. | `math2.ts:69, 85` | Use "45 take away 5: the 5 ones are gone, 4 tens stay. 40." and "There aren't enough ones to take 7, so regroup a ten." |

---

## 3. UX issues

Severity: **Critical**, the child abandons or the product loses trust; **High**, a core flow is broken for an age group; **Medium**, real friction; **Low**, polish.

1. **Critical. Play hub, both demo children (`child-04`, `child-05`).**
   - What happened: the only videos are *Baby Shark Dance* (Pinkfong, "Most Viewed on YouTube"), *Wheels on the Bus* (CoComelon), *Five Little Ducks*, *Phonics Song – A for Apple* and *The Very Hungry Caterpillar*. They come from `STARTER_VIDEOS` (`logic/content.ts`), which is copied into the demo seed.
   - Why a child cares: the first thing an 8- or 10-year-old sees in the reward area says "this is a toddler app". PRODUCT §11 explicitly cut these videos. The thumbnails are loud cartoons with mascots, which breaks the no-mascot rule on the most-viewed screen.
   - Fix: seed the demo from the curated `LIBRARY` and filter by band. Maya gets SciShow Kids, Wild Kratts and Crash Course Kids; Theo gets Numberblocks and Storyline Online. Delete `STARTER_VIDEOS`. Add a test that no seeded or default video is on a toddler blocklist.

2. **High. The video player leaves the app (seen in the accessibility tree after pausing).**
   - What happened: the embed exposes the title link to youtube.com, a channel link, "Watch on YouTube", "More videos" and pause-screen suggestions such as "The Very Quiet Cricket…".
   - Why a child cares: one tap in a Home Screen app opens Safari or the YouTube app, which means unlimited, unmetered, unfiltered YouTube. A 10-year-old will find it within a day.
   - Fix: use `controls=0` with your own play, pause and seek buttons. Overlay a transparent hit-blocker on the top title bar and the bottom-right logo. On pause, show your own overlay so YouTube's suggestion grid never shows. Make Guided Access step 1 of linking a device, not a collapsible extra.

3. **High. K–1 audio is missing everywhere except the prompt and passage (`child-28`, `child-30`).**
   - What happened: answer choices, the feedback headline and explanation ("Fish and dish both end with -ish."), the results line ("You need 4 right to add minutes"), and the Home lines ("Play opens at 3:00 pm", "Cap reached", "Start a streak today") are never spoken.
   - Why a child cares: Theo can't read them, so he guesses and never learns why he was wrong.
   - Fix: for band 1, auto-speak the feedback after every answer and the results line. Give each text choice a 40 px speaker button (or make the first tap preview by voice and the second tap answer). Put a speaker on the Home status line.

4. **High. Slashed zeros in every number (`child-08`, `child-25`, `child-26`).**
   - What happened: Atkinson Hyperlegible draws a slashed zero, so the child sees "5Ø", "1Ø", "3:ØØ pm", "Earned Ø of 6Ø" and a choice "Ø" as the answer to "Which number is the smallest?".
   - Why a child cares: children learning numerals don't recognize Ø as zero, and teachers never write it. In a K–2 math app this is a correctness problem, not a style choice.
   - Fix: use an open-zero glyph for kid-facing numerals, either the font's stylistic alternate if it has one, or a subset of digits from an early-literacy face such as Andika (SIL OFL). Apply it at least to prompts, choices, the jar number, chips and times.

5. **High. Logic is band-blind (`child-32`, content A1).**
   - What happened: a 6-year-old gets subtracting 25 and square numbers; a 10-year-old gets kindergarten AB patterns.
   - Why a child cares: one is impossible and the other is insulting, and both break trust in "the questions fit me".
   - Fix: see A1.

6. **High. The level system is easy to game.**
   - What happened: a pass (4/5, 80%) pays full minutes, but going up a level needs 90% (5/5 in a 5-question set) and going down needs under 60% (`select.ts:62–68`). A child who misses exactly one question per set stays on level 1 forever at full pay, and one deliberately failed set drops a level. Leaving mid-set costs nothing, so the child re-rolls until the set is easy (I verified a new question set after leaving). Reading items are static and the cooldown is only 5 sets (band 1 uses 3 passages per set), so answers repeat within about 8 sets and get memorized.
   - Why a child cares: the 10-year-old optimizes for minutes and stops learning; the honest child gets the harder work for the same pay.
   - Fix:
     - Base the level on rolling accuracy over the last 10 answers: ≥ 80% moves up, ≤ 50% moves down, and a move needs 2 sets.
     - Pay a premium for higher levels (for example +20% minutes at level 3) so challenge pays.
     - Count an abandoned set as an attempt, and allow at most one re-roll per subject per 30 minutes.
     - Shuffle the order of reading questions and add a paraphrased second form of each question.
     - Don't repeat a passage until all passages in the band have been used.

7. **High. The jar is stale after an approval (`child-39`).**
   - What happened: the sheet says "Alex gave you 10 minutes. 12 minutes", but the Play hub chip stays at **2:20** and the tab at "Play · 2 min" even 6 seconds later. It only updated after I moved to Learn and back.
   - Why a child cares: "They said yes but I didn't get it" is the fastest way to lose a child's trust in the jar.
   - Fix: re-render the hub chip, the tab label and the tiles' lock state on every balance change, not only on navigation.

8. **High. On Home, the action is below the fold at 390×844 (`child-01`, `child-03`).**
   - What happened: with the "How it works" card, no subject row is visible. After dismissing it, three rows show and Logic is cut off.
   - Why a child cares: Home must answer "what can I do to get more minutes?" in the first viewport (PRODUCT §6). The 8-year-old sees a jar and a streak, not a button.
   - Fix: make the jar block compact on phones (jar 80 px with the number and earned line beside it, about 140 px tall), put the intro card under Practice, or show the 4 subjects as a 2×2 grid of 72 px tiles.

9. **Medium. "1 minutes"** (G2) appears on results and Home.
   - Why a child cares: it's a grammar error in a literacy app.
   - Fix: pluralize.

10. **Medium. "Practise now…" sits on top of a "Practice" button (`child-23`)**, and also shows in the paused line and the denied line.
    - Why a child cares: to an American child it reads as a typo.
    - Fix: G5.

11. **Medium. Jargon and concepts a 6-year-old can't use:** "Cap reached", "+1 min extra", "Asks run out after 10 minutes" and "Play opens at 3:00 pm" (telling time is grade 1–2).
    - Fix: say "Done for today" or "No more minutes today", "Play opens in 3 hours" (with a small clock face showing 3:00), and "If Alex doesn't answer in 10 minutes, ask in person."

12. **Medium. Audio-only sight-word item with no word on screen** (A4) and homophone traps (A5).
    - Why a child cares: Theo is marked wrong for choosing exactly what he heard.

13. **Medium. Ambiguous odd-one-out** (C14).
    - Why a child cares: "The circle is the only round one!" A child who reasons well and is told they're wrong learns that the app is unfair.

14. **Medium. Feedback ignores the misconception the distractor was built for.**
    - What happened: the banks already know that 50 means "added instead of subtracting" and that 61 means "took the smaller ones digit from the larger", but the child only sees a generic recalculation (`child-09`).
    - Fix: store a reason with each distractor and show it. For example: "50 is 45 + 5. This one takes 5 away." "You took 6 from 7. Here we need 16 − 7."

15. **Medium. On phones, reading collapses the passage to "Show the story" after the first question (`child-15`).**
    - What happened: the child must remember the text or tap to open it. The labels "Show the story" and "Read the story to me" also appear for nonfiction (penguins, the heart).
    - Fix: keep the first 2 lines visible with a "Show all" link (as DESIGN 15.5 says), and use the labels "Show the text" and "Read it to me".

16. **Medium. Results don't help after a fail and have no way back to the subject list (`child-11`).**
    - What happened: after "3 of 5 right" with 1 minute in the jar, the primary button is "Go play". When "Go play" is primary there's no "Back to practice", so the only way to switch subject is through the Play tab.
    - Fix: after a fail, make "Try again" (same subject) primary. Always show a quiet "Back to practice".

17. **Medium. Offline, Home still shows "+10 min" chips under a banner that says minutes can't be added (`child-41`).**
    - Why a child cares: Theo did 5 of 5 and got "practice only", which feels like a broken promise.
    - Fix: while offline, show the chips as "Practice only".

18. **Medium. After a set, results say "0 days in a row"** while Home says "Start a streak today".
    - Why a child cares: a zero streak right after 5 of 5 is demotivating.
    - Fix: never show 0; reuse the Home copy.

19. **Medium. Toggle doesn't explain its rule (`child-35`, `child-36`).**
    - What happened: there's no rule text ("a tap flips that square and the squares next to it"), no hint and no undo. From level 6 the board is 4×4, which a 6- to 8-year-old won't solve by trial. "Done in 9 taps" never compares to a best possible score.
    - Fix: show a one-time demo tap with a highlight on the affected cells. Offer a "Hint" after 2 restarts that highlights one correct cell. Show "Fewest taps: 3" per level.

20. **Medium. Pairs is the same 4×4 board every time (`child-33`, `child-34`).**
    - What happened: 8 thin outline glyphs on pastel backs, no levels or modes, and no "New best" on the first completed game. A 10-year-old finishes it in 15 moves and never returns. It costs the jar the same as YouTube, so games lose to videos.
    - Fix: add grid sizes (4×4 → 4×5 → 6×6) with a best per size and a time-trial mode. Add "fact pairs" (7 × 6 ↔ 42, cat ↔ hat rhymes) that use the child's weakest skill, so a game is also practice.

21. **Low. Restates without units or equations:** "Three in a row: 3", "Correct: 33" (G4).

22. **Low. Capitalized clause in the wrong-answer headline** (G3).

23. **Low. The jar chip changes format:** "1:01:55" (H:MM:SS) turns into "59:42" at the hour. Use minutes throughout ("61:55") or "1 h 2 min".

24. **Low. A video needs two taps** (tile → facade → play button, `child-06`). The tile tap is already a user gesture, so start loading and play on the first tap and keep the facade only as a loading state.

25. **Low. Visual accessibility labels give the answer to screen-reader users:** "A clock showing 3:45", "3 dots", "A circle cut into 2 equal parts, 1 shaded" (`visuals.ts:36, 68, 77, 88`). Describe the picture without the value the question asks for ("A clock face", "Count the dots").

26. **Low. Phone landscape uses three narrow columns** (passage, prompt, choices). Choices wrap ("Over her / eyes") and the last two fall below the fold (`child-44`). Use two columns: passage on one side, prompt and choices on the other.

27. **Low. iPad landscape layout is unbalanced:** the pattern shapes are about 36 px on a 1024 screen, and the shape-choice grid is left-aligned with the right half empty (`child-42`). Scale visuals to the column and center the choice grid.

28. **Low. Reloading mid-set silently drops the set** and lands on Home. A one-line toast would explain it: "Your last set stopped. Start again any time."

29. **Low. "5 questions · 3 from your list" on Words** reads as the child's list. Write "3 from your spelling list".

30. **Low. The accessible jar label "70 minutes in the jar out of 45 for today"** is confusing. Write "70 minutes in the jar. Today's earning limit is 45."

---

## 4. Fun and motivation

**Do children understand the jar?**
- 8- and 10-year-olds understand it at once.
- A 6-year-old understands "fuller jar = more play", but "25 minutes" and the tick marks mean nothing to him, and nothing shows what the minutes buy.
- To make it concrete, put the number of things the minutes buy next to it ("25 minutes ≈ 3 videos").
- The fill animation with ticks is the best moment in the app. Keep it.

**Would they come back voluntarily?**

No. Every reason to open the app is extrinsic: the minutes unlock YouTube. Inside practice:
- **There's one format.** Every item is "tap 1 of 4". Nothing is dragged, built, typed or set: no clock hands, number lines, letter tiles or "build the array".
- **Progress is invisible.** Levels exist but the child never sees them. There's no "Level 2 in Math", no skill map, and no personal best per subject. The streak row is the only long-term hook, and after the cap there's no reason to practise.
- **There's no surprise or ownership.** Every set looks the same, and there's nothing to customize: no jar colour, no theme in the style of the grown-up design system.
- **Content repeats fast:** "x5 − 5" twice in two sets, 1/2 every time, the same 10 word-list words every 3 sets, and passages back within about 8 sets.
- **The rewards push against learning.** Easy level 1 pays the same as hard level 3, and the game time costs the same as YouTube, so a minute-maximizing 10-year-old sandbags, re-rolls and memorizes.
- **The games are filler.** Pairs is trivial, and Toggle is opaque and then too hard. Neither has any learning value or variety.

**What would bring them back (in a grown-up visual language, no mascots):**
1. **Show the climb.** Give each subject a small level meter ("Math · Level 2 · 3 sets to Level 3"), a weekly skill card the child can read ("Fractions: 18 of 20 this week"), and personal bests ("Fastest perfect Math set: 2:14").
2. **Pay for challenge.** Higher levels earn more minutes, and a daily challenge question pays +2 minutes even after the cap. That turns sandbagging into climbing.
3. **Add more ways to answer.** Drag the clock hands, place a point on a number line, build a word from letter tiles (kept on the device, so no free text reaches the server), and pick both parts of a fraction. Mix 2–3 formats per set.
4. **Games that teach.** Pairs with fact pairs from the weakest skill, Toggle with a "daily board" and a fewest-taps score, and both cheaper than videos (for example half a minute of jar per game minute).
5. **Light, grown-up ownership.** Let the child choose the jar's fill colour and a set background, and collect "badges" as typographic stamps ("100 right this week"), without characters.
6. **Fresh content.** Add new passages each week in every band and paraphrased question variants, so children read rather than remember.

---

## 5. Top 5 changes (in order)

1. **Replace the toddler video shelf and close the YouTube escape.**
   - Seed the demo and the defaults from the curated, band-filtered library and delete `STARTER_VIDEOS`.
   - Harden the player: `controls=0` with your own controls, a hit-blocker over the title and logo, your own pause overlay.
   - Make Guided Access part of linking a device.
2. **Make K–1 work without reading, and fix the numerals.**
   - Auto-speak feedback and results in band 1.
   - Make every text choice speakable; use "Tap the word you hear"; put no homophones in audio-only items.
   - Put a speaker on the Home status lines.
   - Use an open zero (no Ø) in every kid-facing number.
3. **Make content fit each band and fix the generators.**
   - Use band-aware Logic (no −25 or squares for 6-year-olds, no AB patterns for 10-year-olds).
   - Fix the square-is-not-a-rectangle item, the odd-one-out ambiguity (with a validator), the "0" distractor for doubles, fractions that are always 1/2, the missing unlike-denominator comparisons, and the subtraction visual.
   - Run a bank-wide pass for unsafe words (start with `bussy` and `god`), myths (forest oxygen), the tides model, the blood distractors, lowercase month and day names, and "a orange".
4. **Pay for honest effort and stop the gaming.**
   - Base levels on rolling accuracy, and pay more at harder levels.
   - Count abandoned sets as attempts and limit re-rolls.
   - Rotate reading questions and enforce passage cooldowns.
   - Give misconception-specific feedback for each distractor.
5. **Fix copy and trust in one sweep.**
   - Use US English everywhere ("practice", "color", "vapor", "trapezoid", "mad"), with a lint test.
   - Fix "1 minutes", "Cap reached" (→ "Done for today") and the capitalized answer clause.
   - Fix the stale jar chip and tab after an approval.
   - Keep a subject row visible in the first Home viewport.
   - Show "Practice only" chips offline and put "Back to practice" on results.
