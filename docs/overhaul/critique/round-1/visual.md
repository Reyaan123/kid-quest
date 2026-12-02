# Round 1: visual design critique

Seat: visual design (1 of 4 critics). Date: 2026-12-02.
Build: live GitHub Pages demo, https://reyaan123.github.io/kid-quest/ (main at 5d14622).
Method: Chrome DevTools emulation at 390 × 844 @2x with mobile and touch (primary), 768 × 1024 and 1280 × 800. Light throughout; dark for the parent app and the landing. Offline was tested with network emulation. I ran computed-style scans for off-token colours, font sizes, radii and animations. Parent and child tabs ran in one browser context, so I drove every flow end to end with live sync: request, approve, deny, pause, time's up, bedtime (I moved Theo's wake time, then restored it) and unlink/relink. I changed no code. To reach onboarding without typing a password, I set the demo profile's `onboarded` flag to false in localStorage.
Screenshots: `shots/visual-*.png`. The 390 shots are at 2x.
Not verifiable here: VoiceOver, sounds, reduced motion on a real device, iOS Safari's native inputs, the Install-first screen (iOS Safari only), the PIN pad (the demo skips it), and real-backend loading and error skeletons.

---

## 1. Score

**Overall: 5.0 / 10.** Parent app 5.5, child app 4.5, landing 4.5.

This is no longer slop, and the token discipline is real. Computed-style scans of Today and the child Home found no colour outside `tokens.css` and no font size off the scale; the only derived sizes are the monogram letter at 45% and the wordmark. There is one non-looping fade. There are no gradients, emoji or mascots. Atkinson Hyperlegible Next and Mono are the only faces rendered. That is why this scores 5 and not 2.

It is not beautiful, and it is far from impeccable. It reads as a faithfully rendered wireframe:
- flat white boxes on grey paper;
- a signature jar that reads as a battery;
- slashed zeros on every number, so the UI looks like terminal output ("Played Ø min today · Earned Ø of 6Ø · Ø sets"). For six-year-olds learning to count, the slashed zero is wrong outright.
- a child app that looks like a standardised test, with Baby Shark and Cocomelon thumbnails added for an eight-year-old.

Several layouts break in ordinary states:
- the paused jar row wraps "2 / min";
- the Rules steppers are ragged;
- the save and publish bars wrap or float mid-screen;
- the logic grid fills only the left half of the screen;
- Today's stat values run into the column rules.

Measured against world-class work, it misses each reference on its own axis: Khan Academy Kids on warmth and composition, Linear and Stripe on alignment rigour, Apple HIG on sheet and control behaviour.

### Per-screen scores

| Screen | 390 | 768 / 1280 | Why, in one line |
|---|---|---|---|
| Landing | 4.5 | 4.5 light, 4 dark | Two filled primaries, example numbers that don't add up, sparse hero, amber step numbers |
| Sign in / sign up | 5 | n/a | Clean form; a false red error banner in demo; the brand name repeats |
| Onboarding 1–3 | 6 | n/a | Calm and clear; step 3 repeats the URL in wrapping mono, has no QR and uses 3 container styles |
| Today | 4.5 | 6 / 6 (dark 5.5) | Paused jar row breaks, stat values touch the column rules, each child panel is about 870 px tall |
| Requests | 5.5 | n/a | Two-line bold titles; the tab bar highlights "Today" |
| Activity | 6 | n/a | Clear; balanced wrapping makes the rows ragged |
| Week | 5.5 | dark 5 | Chart colours break the colour rules, stats and bars misalign, toddler thumbnails |
| Child detail | 5.5 | n/a | 17 px stats, a sub line repeated 4 times, sparklines with little information |
| Rules and schedule | 4 | n/a | Ragged steppers, save bar wraps into two rows, flat label hierarchy, mixed containers |
| Word list | 6 | n/a | Clean; the list appears twice |
| Videos (parent) | 3.5 | n/a | No library, preschool content, truncated placeholder |
| Devices + link sheet | 5 | n/a | URL appears twice in wrapping mono, no QR, 3 container styles |
| Family + time zone | 4.5 | n/a | Tappable rows with no affordance, raw IANA names, a bold 400-row list |
| Settings | 6 | n/a | Fine; no way back to Family |
| Classes / add a lesson | 5 | n/a | The publish bar floats mid-screen |
| Child: link | 5.5 | n/a | Fine; the submit button is enabled while the code is empty |
| Child: Home | 5 | 4.5 / 5 | Main action below the fold on first run, an empty full-width bar, wasted tablet space |
| Child: practice, math | 4.5 | n/a | Slashed zeros, top-heavy layout, feels like a test form |
| Child: practice, K–1 visuals | 4.5 | n/a | Dots tiny and ungrouped (the ten-frame is good) |
| Child: practice, reading | 6.5 | 6.5 | Best practice screen; "Show the story" looks like a fifth answer |
| Child: practice, logic | 3.5 | n/a | Half-width grid; status colours used as shape fills |
| Child: practice, words | 5.5 | n/a | Acceptable |
| Child: answer feedback | 5 | n/a | A wrong answer shows seven red signals |
| Child: results | 5 | n/a | Mixed alignment, no emotional peak |
| Child: Play hub | 3.5 | 4 | Baby Shark; stays playable after a pause; Ask is buried |
| Child: video facade | 4.5 | n/a | Truncated title, play icon is a ring inside a ring |
| Child: Pairs | 4 | n/a | Blank card backs read as 16 empty form fields |
| Child: Toggle | 5 | n/a | Reuses the amber that means minutes |
| Child: ask for more time | 5 | n/a | Labels grouped with the wrong control, two selection styles, the jar changes size between states |
| Child: locked states | 6 | n/a | Consistent panels; the tab still says "Play · 25 min" |
| Child: bedtime | 7 | n/a | Calm and correct; mono clock, amber moon |
| Child: offline | 5.5 | n/a | Banner is fine; chips still promise minutes |
| Child: grown-up sheet | 5 | n/a | Sheet opens on top of a sheet, centred red link |
| Style guide | 5 | 5 | Useful; one 12,887 px single-column scroll |

---

## 2. Slop checklist (DESIGN §17), per screen

Columns: 1 Decoration · 2 Generic copy · 3 Vague numbers · 4 Card soup · 5 Competing actions · 6 Off-token · 7 Undesigned states · 8 Gratuitous motion · 9 Accessibility misses · 10 Babyish or cold. P = pass, F = fail.

**† The demo strip fails item 9 on every in-app screen of the live build.** Its actions are text links with 34 × 18 ("Reset") and 60 × 18 ("Exit demo") px targets in the parent app, and 27 × 20 ("Exit") in the child app, against 44 px parent and 56 px child minimums. By the spec's own rule ("one yes fails the screen"), every app screen fails. The "Result" column also shows the outcome with † ignored.

| Screen | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Result (ignoring †) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Landing | P | P | **F** | P | **F** | P | P | P | P | P | FAIL |
| Sign in / sign up | P | P | P | P | P | P | **F** | P | F† | P | FAIL |
| Onboarding 1–3 | P | P | P | **F** | P | P | P | P | F† | P | FAIL |
| Today | P | P | P | P | P | P | **F** | P | F† | P | FAIL |
| Requests | P | P | P | P | P | P | P | P | F† | P | pass |
| Activity | P | P | P | P | P | P | P | P | F† | P | pass |
| Week | P | P | P | P | P | P | P | P | F† | **F** | FAIL |
| Child detail | P | P | P | P | P | P | P | P | F† | P | pass |
| Rules and schedule | P | P | P | P | P | P | **F** | P | F† | P | FAIL |
| Word list | P | P | P | P | P | P | P | P | F† | P | pass |
| Videos (parent) | P | P | P | P | P | P | P | P | F† | **F** | FAIL |
| Devices + link sheet | P | P | P | **F** | P | P | P | P | F† | P | FAIL |
| Family + time zone | P | P | P | P | P | P | P | P | F† | P | pass |
| Settings | P | P | P | P | P | P | P | P | F† | P | pass |
| Classes / add a lesson | P | P | P | **F** | P | P | **F** | P | F† | P | FAIL |
| Child: link | P | P | P | P | P | P | P | P | F† | P | pass |
| Child: Home | P | P | P | P | **F** | P | P | P | **F** | **F** | FAIL |
| Child: math (band 2) | P | P | P | P | P | P | P | P | F† | **F** | FAIL |
| Child: K–1 visual math | P | P | P | P | P | P | P | P | F† | **F** | FAIL |
| Child: reading | P | P | P | P | P | P | P | P | F† | P | pass |
| Child: logic | P | P | P | P | P | P | P | P | F† | P | pass |
| Child: words | P | P | P | P | P | P | P | P | F† | P | pass |
| Child: feedback | P | P | P | P | P | P | P | P | F† | P | pass |
| Child: results | P | P | P | P | P | P | P | P | **F** | **F** | FAIL |
| Child: Play hub | P | P | P | P | P | P | **F** | P | F† | **F** | FAIL |
| Child: video facade | P | P | P | P | P | P | P | P | F† | **F** | FAIL |
| Child: Pairs | P | P | P | P | P | P | P | P | F† | P | pass |
| Child: Toggle | P | P | P | P | P | P | P | P | F† | P | pass |
| Child: ask for more time | P | P | P | P | P | P | P | P | F† | P | pass |
| Child: locked states | P | P | P | P | P | P | P | P | F† | P | pass |
| Child: bedtime | P | P | P | P | P | P | P | P | F† | P | pass |
| Child: offline | P | P | **F** | P | P | P | P | P | F† | P | FAIL |
| Child: grown-up sheet | P | P | P | P | P | P | P | P | F† | P | pass |
| Style guide | P | P | P | P | P | P | P | P | P | P | pass |

Even ignoring †, 16 of 34 screens fail.

Evidence for each F:
- **Landing 3**: the example contradicts itself. The card says "Played 45 min today · Earned 60 of 60" while the jar says "24 of today's 60", but 60 − 45 = 15 (issue 5).
- **Landing 5**: "Set up as a parent" and the example card's "Give 10 min" are both filled blue in the first viewport at 390 and at 1280 (issue 4).
- **Auth 7**: in demo, a red banner "This browser is linked as a child's device…" appears on sign in and sign up for every visitor. It shows an error state that isn't true (issue 15).
- **Onboarding 4 / Devices 4**: the link content uses a sunken segmented track, a sunken copy row and a bordered white code panel inside a sheet: three container styles (issue 13).
- **Today 7**: the paused state breaks the hero value onto two lines, "2 / min" (issue 3).
- **Week 10 / Videos 10 / Play hub 10 / Video facade 10**: Baby Shark Dance, Cocomelon's Wheels on the Bus, Five Little Ducks, "Phonics Song – A for Apple" and The Very Hungry Caterpillar are the whole library for a grade-3 child (issue 2).
- **Rules 7**: the dirty-state save bar renders as two rows, 133 px tall, with a left-aligned "Save changes" (issue 11).
- **Classes 4 and 7**: the shadowed sticky publish bar floats mid-screen with a 72 px strip of page under it, which makes it a shadowed in-page panel (issue 12).
- **Child Home 5**: on first run, "Practice" starts at y ≈ 765 at 390, so no practice row is visible without scrolling (issue 21).
- **Child Home 9 and 10, Results 9 and 10**: streak day labels render at 13 px; the child app minimum is 15 px (issue 47).
- **Math 10 / K–1 10**: slashed zeros in prompts and answers ("Count by 10s: 4Ø, 5Ø, 6Ø", "8 + ? = 1Ø") for early learners (issue 1).
- **Play hub 7**: after the parent paused play, the open Play hub kept every video playable until the child changed tabs (issue 28).
- **Offline 3**: practice rows still promise "+15 min" / "+10 min" while the banner says minutes can't be added (issue 32).

Items 6 and 8 pass everywhere I measured. That is the strongest part of the build.

---

## 3. Issues

Format: **N. [severity] Screen @ viewport: title.** Severities: blocker, major, minor, polish. "(spec)" means DESIGN.md itself has to change.

### Blockers

**1. [blocker] Both apps @ all viewports: every zero is slashed.** (spec §4.1)
- What: Atkinson Hyperlegible Next draws 0 with a slash. It appears on every number: "Earned Ø of 6Ø", "1Ø min", "Count by 10s: 4Ø, 5Ø, 6Ø, 7Ø", the K–1 ten-frame prompt "8 + ? = 1Ø", the giant "Ø minutes" jar readout, "12Ø days".
  - I tested `font-feature-settings` `zero`, `ss01`–`ss05`, `salt`, `cv01`, `cv02`, `cv05` and `cv10` on the shipped subset. None of them removes the slash.
- Why:
  - Children aged 5–8 learn an open zero. In a math app the slashed form is a different symbol (Ø, θ, ∅).
  - For parents, the dense numeric UI reads like a terminal. The rows of "Ø" in the request context line look like errors.
  - It is the single biggest contributor to the "engineered, not designed" feel.
- Fix:
  - Ship an open-zero numeral. First check whether the full upstream Atkinson Hyperlegible Next has a plain-zero alternate; if it does, enable it and keep it in the subset.
  - If not, declare a digits-only face (`unicode-range: U+0030-0039`) from an OFL family built for early readers and list it first in `--font-sans`. Andika or Lexend are candidates; match their weights to 400/700/800.
  - Keep the slashed zero only in the mono pairing and class codes.
  - Add a visual regression check that renders "0" in the child prompt style.
- Evidence: `shots/visual-kid-math-q2-390.png`, `shots/visual-kid-theo-tenframe-390.png`, `shots/visual-styleguide-jar-1280.png`, `shots/visual-parent-today-390.png`.

**2. [blocker] Child Play hub, video facade, parent Videos, Week "Most watched", Today activity @ all: the video library is toddler content.**
- What: The five demo videos are Baby Shark Dance (Pinkfong, "Most viewed on YouTube" badge), Wheels on the Bus (Cocomelon), Five Little Ducks (Super Simple), Phonics Song – A for Apple and The Very Hungry Caterpillar. They are served to Maya, grade 3. Their saturated thumbnails are the loudest pixels in the product.
- Why: It breaks the brand's central promise: "a 10-year-old would not be embarrassed to open in front of friends" (§1.2). It turns the calm Play tab into YouTube Kids for toddlers.
- Fix:
  - Curate 15–20 videos per level band (K–1, 2–3, 4–5), each checked with oEmbed. Draw from calmer, older-skewing educational channels (for example SciShow Kids, National Geographic Kids, Crash Course Kids, TED-Ed, NASA).
  - Filter by the child's level.
  - Keep nursery content only for K–1, and never as the default demo.
  - Update DEMO.md's rule of "five verified ids".
- Evidence: `shots/visual-kid-play-390.png`, `shots/visual-kid-video-facade-390.png`, `shots/visual-parent-videos-390.png`, `shots/visual-parent-week-390.png`.

**3. [blocker] Today @ 390: the jar value wraps when play is paused.** (spec §13.20 item 2)
- What: With "Paused until 8:37 am" in the jar row, the 32 px value breaks into "2" over "min" and the row grows from about 52 to 88 px. The spec says values never wrap.
- Why: This is the main screen, and pausing is a core parent action. A broken hero number looks like a broken product.
- Fix:
  - Put `white-space: nowrap` on the value.
  - Below 430 px, stack the jar row: jar plus "2 min in the jar" on line 1, then the paused chip (or the schedule lines) on line 2, full width and left-aligned.
  - Better: move "Paused until 8:37 am" (with the `Pause` 16 icon) into the status line under the child's name, where state belongs.
- Evidence: `shots/visual-parent-paused-390.png`.

### Major

**4. [major] Landing @ 390 and 1280: two filled primaries.**
- What: The hero "Set up as a parent" and the example card's "Give 10 min" are both `--primary` filled and both in the first viewport.
- Why: It breaks principle 2 (one primary per view). The eye lands on the fake button.
- Fix: Render the example as a picture of the product rather than live UI:
  - all three example buttons secondary, or the whole composition at 92% scale inside a neutral device outline (`--b-1`, `--r-xl`);
  - keep the "Example" caption;
  - only the hero CTA stays blue.
- Evidence: `shots/visual-landing-390.png`, `shots/visual-landing-1280.png` (system dark).

**5. [major] Landing @ all: the example numbers contradict each other.**
- What: The card says "Played 45 min today · Earned 60 of 60 · 3 sets". The jar says 24 of 60. But 60 − 45 = 15.
- Why: The first rule is "Show the number". A careful parent notices that the hero example doesn't add up.
- Fix: "Played 36 min today · Earned 60 of 60 · 4 sets" with the jar at 24. The caption should match.

**6. [major] Landing @ all: the page is underdesigned for a first impression.**
- What:
  - The h1 balances as "Screen time / that's earned, not / argued about.", which splits the antithesis.
  - The page never shows the child experience.
  - The composition is a request card above a lone centred jar, with nothing connecting cause and effect.
  - "How it works" is a plain list with amber step numerals (`#8A5A00`, the minutes colour).
  - The Privacy section is immediately repeated by the footer: "No ads, no tracking. Children are a nickname and a colour. Privacy".
  - At 390 there are large voids of 60–90 px between sections.
- Fix:
  - Force the break: "Screen time that's earned, / not argued about."
  - Show both apps side by side, using real components at 70–80% in two plain rounded frames: a child practice question with the jar chip, and the parent request card. Add a thin arrow, or a "+10 min" chip landing in the jar, to link the two.
  - Step numbers in `--ink-3`.
  - Drop the duplicated footer sentence.
  - Use 56 px between sections.
- Evidence: `shots/visual-landing-390.png`, `shots/visual-landing-1280-light.png`.

**7. [major] Today @ 390: the child panels are too dense and the stat columns too narrow.** (spec §13.20)
- What:
  - Each panel stacks five zones (header, jar row, three stats, three activity rows, two buttons). That is about 870 px per child, so Theo starts below the fold.
  - The stat columns are 78 px wide. "0 / 60 min" already measures 94 px (scrollWidth) and spills into the column padding.
  - With a realistic "40 / 60 min" the value butts against the 1 px column rule.
  - "Recent" duplicates the Activity tab.
- Fix:
  - Remove Recent from Today, or reduce it to one line ("Last: Finished Math · 4 of 5 right · 3:25 pm").
  - Show stats as two columns, Earned (value 24 px plus bar) and Played, with practice as a sub line.
  - Or set values as number 24 px 700 plus unit 14 px 400 `--ink-2` ("40 / 60 min" becomes "40" plus "/ 60 min").
  - Target ≤ 360 px per panel, so one request card and two children fit in 844.
- Evidence: `shots/visual-parent-today-390-full.png`, `shots/visual-parent-today-stat-overflow-390.png` (value text injected for the measurement).

**8. [major] Today / Requests @ dark: the request card reads as a warning banner.**
- What: The `#3A2A0C` brown fill with a bright `#F0A92A` border looks like a dated alert box. Inside it, the secondary buttons become dark holes.
- Fix: Dark request card = `--surface` with a 3 px `--jar` left rule, or a `--jar-edge` border at reduced alpha. Amber only on the minutes. Keep the buttons on `--surface`.
- Evidence: `shots/visual-parent-today-390-dark.png`.

**9. [major] All segmented controls @ dark: the selected state reads as pressed in.**
- What: The selected segment uses `--surface` `#171B20`, which is darker than the `--sunken` `#1F242A` track. The chosen option looks recessed or disabled ("Maya | Theo" on Week).
- Fix: In dark, use a selected fill lighter than the track (for example `#2C333B`) with `--ink` text, and a `--line-strong` border.
- Evidence: `shots/visual-parent-week-390-dark.png`.

**10. [major] Rules and schedule @ 390: the steppers are not aligned.**
- What: The value width changes per row ("15 min", "60 min a day", "4 of 5 right"). As a result the [−] buttons sit at x ≈ 177, 150 and 163 while [+] is right-aligned, which leaves three ragged control columns in one panel.
- Fix:
  - Give the stepper a fixed value slot (112 px, centred, tabular) so every [−] sits on one vertical line.
  - Or move the units into the labels ("Daily limit · min a day") and keep the values short (72 px per spec).
- Evidence: `shots/visual-parent-rules-390.png`, `shots/visual-parent-rules-saved-390.png`.

**11. [major] Rules @ 390: the save bar breaks.**
- What: The sticky bar wraps to two rows: "Unsaved changes … Discard", then a 145 px left-aligned "Save changes". It is 133 px tall and sits on the 56 px tab bar. With the 32 px demo strip, about 26% of the viewport is fixed chrome. "Discard" also ends 21 px short of the content edge.
- Fix:
  - One row, 64 px tall: text left, Discard (quiet, flush) plus Save changes (primary M) right.
  - Below 360 px, make Save full width and move Discard into the text ("Unsaved changes · Discard").
  - Hide the tab bar while the form is dirty, which is also the iOS editing pattern.
- Evidence: `shots/visual-parent-rules-savebar-390.png`.

**12. [major] Add a lesson @ 390: the publish bar floats.**
- What: The shadowed sticky bar ("Give the lesson a title. / Publish to Room 4") stops at the end of short content. It hovers mid-screen with a 72 px band of page background between it and the tab bar.
- Fix: Pin it with `bottom: calc(var(--tabbar-h) + var(--safe-bottom))`, or make it fixed, with matching `padding-bottom` on main. Apply the same treatment to the Rules bar.
- Evidence: `shots/visual-parent-addlesson-390.png`.

**13. [major] Link a device sheet and onboarding step 3 @ 390: duplicated URL, ugly wraps, no QR.**
- What:
  - The child URL appears twice, inline in step 1 and again in the copy row.
  - Both copies are 16 px letter-spaced mono that breaks mid-word ("kid- / quest", "github.io/ / kid-quest").
  - There is no QR code, although the spec asks for 120 px.
  - Three container styles appear in one sheet.
- Fix:
  - Step 1 should say "open Safari and go to the address below".
  - Show one copy row in Next 16 px with the short form "reyaan123.github.io/kid-quest/kid".
  - Add the QR beside the steps on ≥ 768 and behind a "Show QR code" row on phone.
  - Drop the code panel's border; on the sheet, the code alone is enough.
- Evidence: `shots/visual-parent-link-sheet-390.png`, `shots/visual-parent-onboarding3-390.png`.

**14. [major] Videos (parent) @ 390: the spec'd picker is missing.**
- What: There is no "Library / Added" segmented control, no category grid and no level meta. The parent sees only the 5 added rows. The placeholder is cut off mid-URL ("https://www.youtube.com/watch?v").
- Fix: Build §14.11 (2-column library grid, selected state, "Show all levels" switch). Change the placeholder to "youtube.com/watch?v=…".
- Evidence: `shots/visual-parent-videos-390.png`.

**15. [major] Sign in / sign up @ 390, demo: false error, repeated brand.**
- What: Because both demo apps share one browser, every visitor sees a red `--danger-tint` banner: "This browser is linked as a child's device. Use a different browser…". The wordmark "Minute Jar" also sits directly above "Sign in to Minute Jar".
- Fix:
  - When `isDemo()`, replace the banner with a neutral note: "Demo: any email and password signs you in as Alex."
  - Drop the wordmark, or retitle to "Sign in".
- Evidence: `shots/visual-parent-signin-390.png`, `shots/visual-parent-signup-390.png`.

**16. [major] Demo strip @ every screen: truncated text, tiny targets.** (spec §13.13)
- What: At 390 the parent strip reads "Demo · Sample family, saved only in …". The targets are 34 × 18 and 60 × 18 px (parent) and 27 × 20 px (child "Exit"). It is the first thing on every screen of the live site.
- Fix:
  - Below 480 px use "Demo family · Reset · Exit".
  - Keep the 32 px visual height, but give each action a ≥ 44 px hit area through padding.
  - In the child app, move Exit behind the grown-up hold.

**17. [major] Week chart and data bars @ all: colour semantics broken.** (spec §13.23)
- What:
  - The Earned bars use `--primary`, the colour that means "you can act here". Played bars are `--ink-2` grey. Both are minutes.
  - The legend's "minutes" floats like a third series.
  - Accuracy and skill bars on Week and Child detail are also primary blue.
- Fix:
  - Earned = `--jar` with a `--jar-edge` top (minutes in). Played = `--ink` (minutes out).
  - Put the unit on the axis ("min").
  - Data bars in `--ink-2` or the subject colour; never `--primary`.
- Evidence: `shots/visual-parent-week-390.png`.

**18. [major] Child practice @ 390 and 768: top-heavy composition.**
- What: At 390 each question ends between y ≈ 390 (math) and 680 (reading). The bottom 20–55% of the screen is empty and the answers sit far from the thumb. On the 768 iPad, the bottom third is empty. The result looks unfinished and test-like.
- Fix:
  - Make the practice screen a full-height flex column and bottom-anchor the choices (`margin-top: auto`, 24 px above the feedback-bar slot).
  - Math prompts at 36–40 px; grid cells 104 px.
  - On tablet, centre the question block vertically within 640 px.
- Evidence: `shots/visual-kid-math-q1-390.png`, `shots/visual-kid-reading-768.png`.

**19. [major] Child feedback, wrong answer @ 390: seven red signals at once.** (spec §13.11, §13.18, §13.19)
- What: Seven things go red: the progress segment, the picked choice's border, its tint, its X badge, the bar's tint, the bar's top rule and the X circle.
- Why: It contradicts "Never shame" for 6–10-year-olds. The screen shouts "wrong" when it should show "here is the answer".
- Fix:
  - Make the right answer the hero: green check on the correct choice.
  - The picked wrong choice gets a 2 px `--danger` border and its X badge only.
  - The bar goes to `--surface` with an `--ink` headline ("The answer is 26.") and the explanation.
  - The progress segment for a miss = `--line-strong`.
- Evidence: `shots/visual-kid-math-wrong-390.png`.

**20. [major] Child results @ 390: mixed alignment and no payoff.**
- What: Subject, score, outcome line and streak are left-aligned. The jar and its readout are centred. The 272 px streak row hangs left under the centred jar. At rest the screen is a document. Earning minutes is the moment the whole product exists for, and it has no peak.
- Fix:
  - Centre the entire column, as the spec says ("centred column max 440").
  - Score 40 px.
  - Add a one-shot "+15 min" minutes chip that drops into the jar mouth while the fill rises and the number counts up "2 → 17" over `--d-jar`. With reduced motion, show the final state immediately.
- Evidence: `shots/visual-kid-results-390-midfill.png`.

**21. [major] Child Home @ 390: the main action is below the fold, and the earned bar is misplaced.**
- What:
  - On first run, the intro card pushes "Practice" to y ≈ 765, so no practice row is visible.
  - In every run, "Earned 0 of 60 today" sits under the jar with a full-width empty grey bar that reads as a loading skeleton. The spec puts it beside the number.
- Fix:
  - Move the earned line and bar into the right column under "minutes".
  - Shrink the phone jar to 96 × 120.
  - Turn the intro into one dismissible line placed after Practice.
- Evidence: `shots/visual-kid-first-390.png`, `shots/visual-kid-home-390.png`.

**22. [major] Child Home and Play @ 768 (the child app's most common device): stretched phone layouts.**
- What: In the right column the subs wrap ("about / 3 min") next to "+15 min" chips, while the bottom 35% of the screen is empty. The Play tiles are 224 px wide with 15 px titles.
- Fix:
  - On ≥ 768, Practice becomes a 2 × 2 grid of large subject tiles: subject-tint field, 28 px icon, title, reward chip.
  - Centre the jar column vertically.
  - Play tiles 3-up with 17–19 px titles.
- Evidence: `shots/visual-kid-home-768.png`, `shots/visual-kid-play-768.png`.

**23. [major] Logic practice @ 390: the shape grid fills half the width.**
- What: The 2 × 2 grid of 88 px cells occupies x 20–207. The right half of the screen is empty, unlike the number grid on the same screen type.
- Fix: Two columns at `minmax(0,1fr)`, `aspect-ratio: 1`, cells up to 160 px, shapes 72 px, centred.
- Evidence: `shots/visual-kid-logic-q1-390.png`.

**24. [major] Child content @ all: status colours used as content fills.** (spec §5.1, §8, §15.10, §15.13)
- What:
  - Logic shapes are filled with `--success` green and `--primary` blue.
  - Counting dots and Toggle "on" cells are amber, and so is the bedtime moon.
  - Yet green means "correct", blue means "tap here" and amber "means minutes and nothing else". The spec contradicts its own colour rules here.
- Fix:
  - Add a content palette that carries no status meaning (for example logic purple, a teal, a coral and a slate, each with a tint).
  - Use it for shapes, dots and the Toggle.
  - Keep green and red for feedback, blue for actions and amber for minutes.
- Evidence: `shots/visual-kid-logic-q1-390.png`, `shots/visual-kid-theo-visualmath-390.png`, `shots/visual-kid-toggle-390.png`.

**25. [major] K–1 visual math @ 390: the visuals are too small to do their job.**
- What:
  - The "2 + 1" dots are 28 px in a 122 px cluster, with no grouping frame and no "+" between the groups.
  - They are centred while the prompt is left-aligned.
  - The aria-label reads "2 dots and 1 dots".
  - The ten-frame, by contrast, is good.
- Fix:
  - 40 px dots in two outlined groups with a 24 px "+" between them, up to 320 px wide, left-aligned with the prompt.
  - Pluralise the label correctly.
- Evidence: `shots/visual-kid-theo-visualmath-390.png`.

**26. [major] Reading @ 390: "Show the story" looks like an answer.**
- What: The collapsed passage is a white, bordered, rounded box, the same as the four answer choices directly below it. It reads as a fifth option.
- Fix: Render it as a quiet button with no border (`BookOpen` 20 plus "Show the story"), or as the passage panel's first line with a fade and a "Show more" link.
- Evidence: `shots/visual-kid-reading-q2-390.png`.

**27. [major] Leave-set confirm @ 390: the design pushes children to quit.** (spec §13.7)
- What: "Leave" is the filled primary and "Keep going" the secondary.
- Fix: "Keep going" primary on top; "Leave" secondary, or danger-quiet.
- Evidence: `shots/visual-kid-leave-confirm-390.png`.

**28. [major] Play hub @ 390: state goes stale.**
- What:
  - After the parent paused play, the open Play hub kept every video tile playable. The lock and panel appeared only after the child switched tabs, although Home had already updated.
  - After a denial, the button still read "Waiting for Alex" until a later re-render.
- Fix:
  - Re-render the state panel and the tile locks in place whenever `playState` or the pending request changes (realtime handler in `renderPlay`).
  - The same applies to an open video or game: pause it and show the sheet.
- Evidence: `shots/visual-kid-paused-play-390.png` (after re-navigation), `shots/visual-kid-play-waiting-btn-390.png`.

**29. [major] Play hub @ 390: Ask is buried.**
- What: "Ask for more time" and "Waiting for Alex" are a quiet button below every video and game. A child with 2:20 left has to scroll past five thumbnails to see the status of their request. The button is also inset 21 px from the content edge.
- Fix: When the jar holds less than 5 min or a request is pending, show a row directly under the header ("Waiting for Alex · sent 7:36 am" or "Ask for more time").
- Evidence: `shots/visual-kid-play-waiting-btn-390.png`.

**30. [major] Pairs @ 390: the board looks like an empty form.**
- What: The card backs are white boxes with a 2 px grey border and a 20 px `--line-strong` jar. Face-up cards lose their border, so the card shape jumps. The faces are thin 32 px outline glyphs. The bottom 40% of the screen is empty.
- Fix:
  - Back = `--sunken` fill with a 28 px jar glyph in `--line-strong`.
  - Both faces keep the 2 px border; face glyph 40 px.
  - "Moves 0 · Best 14" as a row above the grid.
  - Centre the board vertically.
- Evidence: `shots/visual-kid-pairs-390.png`, `shots/visual-kid-pairs-faceup-390.png`.

**31. [major] The time jar @ all: the signature component reads as a battery.** (spec §1.3, §13.17)
- What: The jar is a rounded rectangle with a separate floating bar for a lid. At 40 × 50 (Today), 24 px (logo) and 20 px (chip) it can't be told apart from a battery or a canister. Large, it is a flat orange block ("75 minutes").
- Fix:
  - Redraw the body as a path with 12–16 px shoulders narrowing to a neck.
  - Seat the lid on the neck with no gap, and add two ridge lines.
  - Add a 2 px highlight stroke inside the left wall (no gradient), and round the ends of the fill's top-edge line.
  - Re-cut the 24 px glyph and the app icons from the new geometry.
- Evidence: `shots/visual-styleguide-jar-1280.png`, `shots/visual-landing-390.png`.

**32. [major] Child offline @ 390: the chips lie.**
- What: The banner says "Minutes can only be added when you're online", but every practice row still shows "+15 min" / "+10 min".
- Fix: Offline turns the chips neutral: "Practice only".
- Evidence: `shots/visual-kid-offline-play-390.png` (offline Home).

### Minor

**33. [minor] Activity @ 390: balanced wrapping in rows.**
- What: `text-wrap: balance` breaks "Maya asked for 10 / more minutes" at x = 256, while the meta line below runs to x = 352, so the text block is ragged.
- Fix: `text-wrap: pretty` for rows; keep balance for headings only.
- Evidence: `shots/visual-parent-activity-390.png`.

**34. [minor] Week @ 390: the stat grid doesn't align.**
- What: Earned has a sub line ("Nothing given") and Played doesn't, so the two delta lines sit about 22 px apart. "8 points higher than last / week" leaves a widow. "4 of 6" puts "passed" on its own line.
- Fix: Fixed rows (label / value / sub / delta) with a subgrid or min-heights. Give Played a sub ("of 1 h 15 min earned"). Write "4 of 6 passed" as value plus inline unit.

**35. [minor] Week "By subject" @ 390: the bars misalign.**
- What: The percentage sits inline before the bar, so the "100%" row's bar starts at x = 239 and the others at x = 229. Numbers are left-aligned in a numeric column.
- Fix: A 48 px right-aligned tabular % column, then an 80 px bar. Right-align "Sets".

**36. [minor] Child detail @ 390: three stat sizes across the app.**
- What: "This week" values are 17 px, against 24 px on Today and Week for the same Stat component.
- Fix: One `--p-stat` size, or a named `--p-stat-sm` used only in this 3-up row.
- Evidence: `shots/visual-parent-child-390.png`.

**37. [minor] Child detail @ 390: redundant and weak rows.**
- What:
  - "Last 4 weeks" is repeated as the sub on all four subject rows.
  - The sparklines are 4-point, nearly flat lines that don't start at the same x (Math starts about 14 px later).
  - "Classes · Room 12" is a button without a chevron.
- Fix:
  - "Last 4 weeks" goes in the section label.
  - Replace the sparklines with four uniform week bars (or drop them).
  - Add a chevron.

**38. [minor] Family @ 390: affordances are invisible or inconsistent.**
- What:
  - "Your name" and "Time zone" are buttons with no chevron or edit cue, while "Settings" has a chevron.
  - "Your name" uses the `Users` icon (the Family tab icon).
  - The zone shows as raw IANA, "America/New York".
- Fix: Add chevrons; use the `User` icon; show "Eastern Time · New York".
- Evidence: `shots/visual-parent-family-390.png`.

**39. [minor] Time zone sheet @ 390: a 400-row wall of bold IANA names.**
- What: The list runs "Africa / Abidjan…", including deprecated aliases ("Africa / Asmera"), every row 17 px bold.
- Fix: A "Suggested" group (the device zone plus 6 common zones) with friendly names and UTC offsets in `--ink-2`. Regular-weight rows. Search matches cities.
- Evidence: `shots/visual-parent-timezone-sheet-390.png`.

**40. [minor] Requests @ 390: heavy titles, wrong active tab.**
- What: Every history title wraps to two bold lines ("Theo · 10 min · To finish / my video"). The tab bar highlights "Today" while you are on Requests, and there is no back link.
- Fix: Title "Theo · 10 min"; put the reason in the meta line. Add a back link to "Today", or make it an Activity filter.
- Evidence: `shots/visual-parent-requests-390.png`.

**41. [minor] Settings @ 390: no way back, inconsistent leading icons.**
- What: Settings is reached from Family but has no back link. Only "What Minute Jar stores" has a leading icon. "In plain words" is filler.
- Fix: Back link "Family". No leading icons in this list, or icons on every row. Make the sub useful ("What we keep and for how long").

**42. [minor] Rules @ 390: flat label hierarchy, mixed containers.**
- What:
  - Group labels ("Play on school days", "Bedtime") and field labels ("From", "Until", "School nights") share 13 px 600 `--ink-2`.
  - Earning, Subjects and Play hours sit in panels; Level and the times don't.
  - "Play hours" is both the section label and the panel row title.
- Fix: Groups use the section header (17 px 700). Give every group the same container treatment. Drop the duplicate label.

**43. [minor] Rules / onboarding @ 1280 and Chrome: native time inputs.**
- What: They render "03:00 PM" (leading zero, uppercase) next to the app's "3:00 pm", at 145 px with a 45 px dead column.
- Fix: On non-iOS, a button showing the app's own time format that opens the native picker. Make the inputs fill a 2-column grid.

**44. [minor] Request card @ 390: cramped buttons.**
- What: "Give 5 min" has about 5 px of side padding (an 81 px label in a ≈ 92 px button), while "No" has 40+ px.
- Fix: Below 400 px, put "Give 10 min" full width (primary) on row 1 and "No" plus "Give 5 min" on row 2.

**45. [minor] Today header @ all: permanent "● Live".**
- What: A green status dot is always on. §14.4 specifies only the date, plus "Updated 4:12 pm" when realtime is down, so the permanent green label is dashboard noise.
- Fix: Hide it while live.

**46. [minor] Parent shell @ 390: every short page scrolls 32 px.**
- What: The document is 100 dvh plus the demo strip (scrollHeight 876 at an 844 viewport).
- Fix: Set `min-height: calc(100dvh - var(--demo-h))` while the strip is present.

**47. [minor] Child streak row @ 390: 13 px labels.** (spec §13.24 vs §4.4)
- What: The day labels are below the child app's 15 px minimum.
- Fix: 15 px 700 labels.

**48. [minor] Ask for more time sheet @ 390: grouping and selection styles.**
- What:
  - "Why?" sits 11 px under the segmented control and 20 px above the chips, so it groups with the wrong control.
  - The reason text is inset 41 px (space reserved for the check), so unselected chips look misaligned.
  - The amount uses the white-on-grey segment style and the reasons use the blue-tint-plus-check style: two selection styles in one sheet.
- Fix: 32 px above each label and 8 px below. Put the check on the trailing side. Use one selection style.
- Evidence: `shots/visual-kid-ask-form-390.png`, `shots/visual-kid-ask-form-selected-390.png`.

**49. [minor] Ask states @ 390: the jar jumps.**
- What: Waiting shows a 40 × 50 left-aligned jar (the spec says 64 × 80); Approved shows a 160 × 200 centred jar with left-aligned text under it. "Alex said yes" plus "Alex gave you 10 minutes." is redundant.
- Fix: One 120 × 150 centred jar and centred text in every state. Use the title "Alex gave you 10 minutes".
- Evidence: `shots/visual-kid-ask-waiting-390.png`, `shots/visual-kid-ask-approved-390.png`.

**50. [minor] Grown-up sheet @ 390: stacking and alignment.**
- What:
  - "Unlink this device?" opens as a second sheet on top: two grabbers, two Xs, a double scrim.
  - "Unlink this device" is centred while everything else is left-aligned.
  - "How to lock this device" is a blue link whose sub-headings (20 px) outweigh it.
- Fix: Swap the content inside one sheet. Left-align the danger-quiet button. Make the disclosure a list row with an ink title and chevron.
- Evidence: `shots/visual-kid-unlink-confirm-390.png`, `shots/visual-kid-grownup-lock-390.png`.

**51. [minor] Results while play is blocked @ 390: near-duplicate buttons.**
- What: "Do another set" (primary) and "Back to practice" (secondary) both lead to practice.
- Fix: "Do another Math set" plus "Choose a subject", or a single button.
- Evidence: `shots/visual-kid-theo-results-blocked-390.png`.

**52. [minor] Child tab bar @ 390: promises time that can't be used.**
- What: "Play · 25 min" is shown in amber while play is blocked (Theo before 3 pm, or paused).
- Fix: When blocked, use `--ink-3` with a `Lock` 16 icon ("Play · opens 3:00 pm").

**53. [minor] Video facade and tiles @ 390: truncation and doubled rings.**
- What: The title is cut to "The Very Hungry C…" by a 110 px chip. The play affordance is `CirclePlay` (already a ring) inside a 36 or 72 px ring.
- Fix: Allow a 2-line title. Use the `Play` triangle inside the surface circle.
- Evidence: `shots/visual-kid-video-facade-390.png`.

**54. [minor] Jar chip @ 390: unbalanced with short times.**
- What: With "2:20" the gap after the glyph is 23 px; with "17:20" it is 12 px.
- Fix: Hug the content (glyph, 8 px, time) and set the minimum width for "00:00" only.
- Evidence: `shots/visual-kid-ask-denied-390.png`.

**55. [minor] Wrong-answer explanation @ 390: robotic copy.**
- What: "Ones: 0 + 6 = 6. Tens: 2 + 0 = 2. 26." ends on a dangling fragment.
- Fix: "6 ones and 2 tens make 26." (≤ 12 words).

**56. [minor] Child link @ 390: the submit button doesn't wait for a code.**
- What: "Link this device" is enabled while the input is empty (the spec enables it at 8 characters). The caret blinks in the middle of the placeholder.
- Fix: Use `aria-disabled` until 8 characters. Left-pad and align the placeholder with the caret.
- Evidence: `shots/visual-kid-link-390.png`.

**57. [minor] Word list @ 390: the list appears twice.**
- What: The textarea shows 10 words, and the chips below repeat the same 10 words.
- Fix: Show the chips only when the parsed result differs from the lines (commas, invalid words), or show the count alone.
- Evidence: `shots/visual-parent-words-390.png`.

**58. [minor] Progress segments: one component, two meanings.**
- What: In onboarding, completed and current segments are both `--primary`. In practice, current is `--line-strong`.
- Fix: Use the same current-segment treatment everywhere, with completed visually distinct from current.

**59. [minor] Avatar colours.** (spec §5.1)
- What: Blue = `--primary`, green = `--success`, red = `--danger`. A red child monogram reads as an error.
- Fix: Replace red and green with colours that carry no status meaning (for example coral `#B4532A`, slate `#4A5A6A`), and check them for white-letter contrast.

**60. [minor] Copy locale.**
- What: British spellings ("practise", "colour") appear in an otherwise US-formatted product ("Dec 2", "3:00 pm", "grade", "Mom", K–1).
- Fix: Pick US English for this audience, or localise everything.

### Polish

**61. [polish] Landing @ 1280: footer rule overhang.**
- What: The footer rule spans 1200 px while the content is 1120 px, so it overhangs 40 px on each side.
- Evidence: `shots/visual-landing-1280-light.png`.

**62. [polish] Landing @ 390: small copy and break issues.**
- What: "third- / party" breaks at the hyphen. "Fonts ship with the app" is engineer-speak. "Set up a child's device" departs from the spec's "Open on my child's device".

**63. [polish] Wordmark @ all: the glyph is too light.**
- What: The 24 px glyph's body is about 16 px tall next to 26 px 800 text, so it reads lighter and smaller than the letters.
- Fix: Redraw it from the new jar geometry at a 1.3 × cap height that actually looks optical.

**64. [polish] Quiet buttons don't sit flush with the content edge.**
- What: With 20 px internal padding, the Play hub ask is inset 21 px and the save bar's Discard ends 21 px short.
- Fix: Use the landing's `btn--flush` everywhere a quiet button meets an edge.

**65. [polish] Onboarding 2 @ 390: "Change" sits off the baseline.**
- What: The inline quiet "Change" sits about 4 px below the time-zone sentence's baseline, at a different size.

**66. [polish] Pause sheet: missing "tomorrow".**
- What: "Until tomorrow morning" has the sub "Until 7:00 am".
- Fix: "Until 7:00 am tomorrow".

**67. [polish] Class code sheet: repeated code, generic button.**
- What: The code appears in the sentence and in the panel. "Done" is generic.
- Fix: Drop it from the sentence. Label the button "Back to Room 4".

**68. [polish] Classes copy.**
- What: The empty title "No classes yet." ends in a period, unlike other titles. The toast says "Classes is in the menu", but it's a tab.

**69. [polish] Bedtime @ 390: the clock reads as code.**
- What: The "7:27 am" mono clock reads like code ("am" in mono). The moon is amber (see 24).
- Fix: Next 18 px tabular for the clock; a `--night-ink-2` moon.
- Evidence: `shots/visual-kid-bedtime-390.png`. This is the best-composed screen in the product.

**70. [polish] Child app @ 1280: the tab bar ignores the content columns.**
- What: The tab items centre in the two halves of the screen and don't align with the 340 px and flexible columns.

**71. [polish] Parent dark @ 1280: subject icons lose their colour.**
- What: In activity rows, the subject icon (calculator) turns `--ink` in dark while the decision check stays amber. Dark mode maps icon colours inconsistently.

**72. [polish] Toggle / Play under a scrim: muddy amber.**
- What: Amber cells under the 48% ink scrim turn mustard-brown.
- Fix: Raise the scrim to `--overlay` at 0.4 for child sheets, or lighten the board while a sheet is up.

**73. [polish] Style guide @ 390: cramped segment, very long scroll.**
- What: "System" nearly touches its segment's edges. The token list is a single 12,887 px column.
- Fix: A 2–3 column swatch grid at ≥ 768.

### Where DESIGN.md itself is wrong (fix the spec, not just the build)

1. §4.1: the typeface was chosen without requiring an open zero (issue 1).
2. §5.1 vs §8, §13.17, §15.10, §15.13: the spec breaks its own rule that amber means minutes only: Toggle cells, counting dots, the moon, the amber request-card wash in dark (issues 8, 24).
3. §13.23: Earned in `--primary` makes the action colour carry data (issue 17).
4. §5.1 avatars: status colours used as identity colours (issue 59).
5. §13.17: the jar geometry reads as a battery (issue 31).
6. §13.24: 13 px streak labels against the 15 px child minimum (issue 47).
7. §13.18, §13.19, §13.11: the red-heavy wrong-answer treatment contradicts "Never shame" (issue 19).
8. §13.7: "action on top" makes Leave the primary in a child context (issue 27).
9. §13.20: five zones per child panel, and a right-aligned paused chip that can't fit at 390 (issues 3, 7).
10. §13.13: the demo strip as specified yields sub-44 px targets (issue 16).
11. §8: "No illustration" applied to the child app leaves it cold. Allow functional warmth: subject colour fields, real card backs, a richer jar and a results moment, all without mascots (issues 18, 20, 22, 30).

---

## 4. The five changes that would raise the score most

1. **Fix the numerals.** Ship an open-zero digit face in both apps and keep the slashed zero only in pairing and class codes (issue 1). This one token-level change removes the terminal look from every screen and the legibility error for K–2 children. Expected gain: about +0.7.
2. **Replace the toddler video library** with age-banded, calmer educational content, and build the parent library picker the spec describes (issues 2, 14). The Play tab is the child's favourite surface, and today it says "Baby Shark". About +0.6.
3. **Recompose the child practice, results and games screens for warmth, within the no-mascot rules:**
   - choices anchored at the bottom, with bigger prompts and cells;
   - a centred results column with a one-shot "+N min into the jar" payoff;
   - a calm wrong-answer treatment;
   - a content palette separate from the status colours;
   - real Pairs card backs, a full-width logic grid, a tablet tile grid.

   (Issues 18–20, 22–25, 30.) About +0.8.
4. **Sweep the layout breaks:**
   - the paused jar row, and Today's stat columns (slim the panel to ≤ 360 px);
   - Rules stepper alignment;
   - single-row save and publish bars pinned above the tab bar;
   - row wrapping and flush quiet buttons;
   - the demo strip and the false sign-in banner.

   (Issues 3, 7, 10–12, 15, 16, 33, 64.) About +0.6.
5. **Redraw the signature jar and rebuild the landing around it.** A jar with shoulders and a seated lid, and a landing that shows both apps' real components with one primary, consistent example numbers and the correct line break (issues 4–6, 31). About +0.4.

Together these take the build from about 5 to about 8. The remaining minor and polish items are what separates 8 from "impeccable".
