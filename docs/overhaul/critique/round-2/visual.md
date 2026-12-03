# Round 2: visual design critique

Seat: visual design (1 of 4 critics). Date: 2026-12-03.
Build: the live GitHub Pages demo, https://reyaan123.github.io/kid-quest/, in demo mode (`?demo=1`). File references point at branch `wip/round1-fixes` (edd38fa).

Method:
- Chrome DevTools device emulation at iPhone 390 × 844 @2x and iPad 820 × 1180 @2x, both with mobile and touch, light and dark. I tested offline with network emulation.
- I drove both apps side by side with live sync and reached every state the demo allows:
  - request, approve, deny, answer with a note;
  - pause and resume, low jar;
  - ask for time (form, waiting, approved, denied);
  - bedtime, offline in both apps, toasts;
  - all four subjects in both grade bands, results, games, the video player;
  - onboarding steps 1–5, sign in and sign up (viewed only), the child link screen, the style guide.
- I changed state only through the demo UI and the demo's own localStorage document, and restored it afterwards (schedule, balance, pause, onboarding flag). No accounts were created and no code was changed.
- Reference apps: iOS 18 Settings, Screen Time, Health and Fitness.

Caveats:
- Windows Chrome renders Inter, not SF Pro or SF Rounded. On an iPhone the numerals and the rounded jar numbers will look softer, and line lengths can shift by a few points. Every wrap I flag is far enough past the edge that it will still happen with SF Pro.
- Emulation reports zero safe areas. A home-screen web app on a real iPhone loses about 47 pt at the top and 34 pt at the bottom, so every fold problem below is worse on a device.
- Not checked: VoiceOver, haptics, sounds, and iOS Safari's native pickers.

Screenshots are in `shots/visual-*.png` (104 files). The 390 shots are at 2x, so halve pixel positions to get points. Points (pt) below equal CSS px.

---

## 1. Score

**Overall: 6.4 / 10** (round 1: 5.0). Parent app 7.0, child app 6.0, landing 5.5, style guide 7.0 (weighted 40 / 40 / 15 / 5).

The iOS-native direction worked. The parent app now looks like it belongs on an iPhone:
- real inset-grouped lists and an exact iOS switch;
- steppers in one column and sheets with a grabber;
- a request card with the right button order;
- a dark mode close to first-party.

It no longer reads as AI slop or as a wireframe.

It is still a long way from an Apple app, for four reasons:

1. **The child's main screen is mostly empty.** On a practice question the prompt sits top-left and the answers sit at the bottom, with 320–430 pt of empty gray between them. Children see this screen more than any other.
2. **Real strings break the layout.** "Rena…" / "Unl…", "Earned 15 of / 60 today", "4 of / 5 right", "Mon– / Thu", "kid- / quest". A first-party app never ships one of these, and this build has a dozen.
3. **The iPad gets a stretched phone layout.** Parent Today is one 720 pt column with 340 pt buttons, and the child's two tabs sit 410 pt apart.
4. **Small inconsistencies add up.** There are three minute formats and two labels for read-aloud. UK and US spelling sit side by side, and one pause shows two end times.

### By dimension

| Dimension | Score | Why, in one line |
|---|---|---|
| Typography | 7 | A real iOS ramp with large titles that collapse; let down by wrapped stats and meta lines, a mono URL, and phone-size prompts on iPad |
| Spacing and layout | 6 | Grouped-list rhythm is right on the phone; but practice screens have big voids, switch rows are 66 pt and the Devices cards touch |
| Colour | 7 | One accent, system palette, AA text; muddy ring track on gray, an orange inactive tab, a dark toast that disappears |
| Iconography | 6 | One stroke set and good subject squircles; outlined pause bars, play badges over thumbnail text, a logo that reads as a spinner |
| Components and iOS fidelity | 7 | Switch, segmented control, steppers, sheets and tab badges are right; chips reflow, inputs are gray wells, and one screen uses a disabled button as a status line |
| States | 6.5 | Offline, paused, locked, bedtime, waiting, approved and denied all exist; but one pause shows two times, buttons stay live offline, and bedtime is bare |
| Dark mode (parent) | 8 | True black, elevated cells, correct separators and tints; only the toast blends into the cards |
| iPad | 5.5 | Kid columns don't balance, parent Today is a stretched phone column, the bottom tab bar is spread across the full width |
| Child delight | 5 | Calm and clean, but no peak moment: results is a number counting up, and Pairs looks like a placeholder |
| Copy consistency | 6 | Three minute formats, mixed UK and US English, redundant lines, two names for read-aloud |

### By screen

| Screen | R1 | R2 | Why, in one line |
|---|---|---|---|
| Landing 390 | 4.5 | 5.5 | One primary and coherent numbers; no product picture above the fold; the logo reads as a spinner |
| Landing 820 / 1280 | 4.5 | 5 | Left-aligned hero with an empty right half, three alignments, a near-empty example ring |
| Sign in / sign up | 5 | 6 | Clean iOS form; empty gray wells read as disabled; the two links use two alignments |
| Onboarding 1–5 | 6 | 6.5 | Step 2 is very iOS; step 4 has a mono URL that breaks, no QR, and a disabled button as status |
| Today, phone | 4.5 | 7.5 | Right request-card hierarchy, stats no longer collide; low rings look like spinners; a pause shows two times |
| Today, iPad | 6 | 5.5 | A 720 pt single column, 340 pt buttons, five tabs spread 164 pt apart |
| Today, dark | 5.5 | 8 | Close to first-party; the toast blends in |
| Requests | 5.5 | 6.5 | Clean grouped history; dates break as "Tue, Dec / 1" |
| Activity | 6 | 6.5 | Clear; titles break as "4 of / 5 right"; separators run the full width |
| Week | 5.5 | 6 | Readable stats; one comparison sentence repeated in three cells, breaking at "Mon– / Thu" |
| Child detail | 5.5 | 6.5 | Fine; empty days drawn as "_", jar-row units a different size from the stats |
| Rules and schedule | 4 | 7 | Steppers line up, save bar pinned; switch rows 66 pt, repeated labels |
| Word list | 6 | 6.5 | No duplicate list; the field is a gray well |
| Videos (parent) | 3.5 | 7 | A real library with a grade filter and an Added tab |
| Devices | 5 | 4.5 | Worse: "Rena…" / "Unl…", a 3-line subtitle, two cards touching |
| Link a device sheet | 5 | 5.5 | Still no QR; mono URL breaks inside "kid-quest" |
| Family | 4.5 | 6.5 | Chevrons and icons; the time zone value truncates |
| Settings | 6 | 6.5 | Back link added; 66 pt switch rows |
| Classes / add a lesson | 5 | 6 | Publish bar pinned; gray-well inputs; three empty-state styles |
| Parent sheets (note, pause, invite, confirm) | n/a | 7.5 | Grabber, gray X, grouped background, safe action first |
| Child: link | 5.5 | 6 | Clean; says "8-letter code" for a code with digits |
| Child: Home, phone | 5 | 6 | Clean list; the jar line wraps, two orange progress shapes, a low ring looks like a spinner |
| Child: Home, iPad | 4.5 | 5 | The two columns end 390 pt apart; the jar line still wraps |
| Child: practice, math | 4.5 | 5.5 | Open zeros, big answers; 430 pt void; phone-size prompt on iPad |
| Child: practice, K–1 | 4.5 | 6 | Crossed-out dots work; 4th answer below the fold; 40–44 pt speakers inside the answers |
| Child: practice, reading | 6.5 | 6 | From Q2 the passage collapses well; on Q1 the answers are below the fold; two read-aloud labels |
| Child: practice, logic | 3.5 | 5 | Grids fill the width now; sequences are prose above a 410 pt void |
| Child: practice, words | 5.5 | 5.5 | The whole question is a small tinted pill above a 320 pt void |
| Child: answer feedback | 5 | 7 | Calm: a ring, a badge and a neutral explanation card |
| Child: results | 5 | 6 | Centred column; the "+15 min" chip sits on the ring; muddy track |
| Child: Play | 3.5 | 6.5 | Grade-right videos; play badges cover thumbnail text, games are card soup, the chip says "17:20" |
| Child: video player | 4.5 | 6 | Works; title repeated; outlined scrubber with an indigo knob |
| Child: Pairs | 4 | 5 | Card backs look like placeholders; faces are thin 36 pt outlines |
| Child: Toggle | 5 | 6 | Uses the teal content colour now; plain |
| Child: ask for more time | 5 | 6 | The jar keeps one size now; chips re-wrap when tapped; the denied sheet has an X and a Close |
| Child: paused / locked | 6 | 7 | Consistent panels; lock on the tab |
| Child: bedtime | 7 | 6 | Calm but bare: small moon, small gray clock, a light demo strip on black |
| Child: offline | 5.5 | 5.5 | Honest copy; the full-bleed banner has its corners cut off |
| Child: grown-up sheet | 5 | 6.5 | No more sheet on sheet; "Unlink" is loose red text |
| Style guide | 5 | 7 | Live tokens and theme switch; header controls and swatches misaligned |

---

## 2. What is genuinely good (keep)

Fixed since round 1. Keep these as they are:
- Open zeros everywhere, instead of the slashed-zero face.
- Grade-appropriate videos (SciShow Kids, PBS Kids, Numberock, Storyline Online) instead of toddler content.
- A real library picker for parents: Library / Added, "Show all grades", a 2-column grid with add and check badges. `visual-parent-videos-390`
- Rules: steppers in one column like UIStepper, and a one-row save bar pinned above the tab bar. The lesson publish bar works the same way. `visual-parent-rules-savebar-390`, `visual-parent-addlesson-390`
- The paused jar row no longer wraps, and Today's stats no longer run into each other.
- Calm wrong-answer feedback: a red ring and badge on the chosen answer, a neutral explanation card, and a gray segment for a miss. `visual-kid-math-wrong-390`
- Answers anchored low, in thumb reach. Keep the anchoring and fix the space above it (finding 1).
- The content palette in use: teal dots, teal Toggle, purple Pairs. Right-green, wrong-red, indigo and orange each keep one meaning.
- K–1 subtraction with crossed-out dots. `visual-kid-theo-math-q1-390`
- The locked Play panel and the lock on Theo's tab. `visual-kid-theo-play-locked-390`
- The leave confirm puts "Keep going" first. `visual-kid-leave-confirm-390`
- Landing:
  - one filled primary;
  - example numbers that add up;
  - the h1 break on "not argued about."
- Family rows have chevrons and icons, Settings has a back link, and the word list shows each word once.
- A shorter demo strip.

Also good. Protect these in round 3:
- **The request card on Today.** It shows:
  - the avatar, the ask as the title, the child's reason in quotes;
  - one meta line and the expiry;
  - then "Give 10 min" (filled), "No" (gray), "Give 5 min" (tinted) and "Answer with a note" (plain).

  This is the clearest screen in the product. `visual-parent-today-request-390`
- The iOS switch, the segmented control (raised thumb, separators hidden next to the selection), and the tab bar with a red badge.
- Sheets: grabber, gray circular X, grouped background, short confirm sheets with the safe action first. `visual-parent-note-sheet-390`, `visual-parent-pause-sheet-390`
- Large titles that collapse into a blurred inline bar.
- Parent dark mode: true black, #1C1C1E cells, correct separators, and tinted buttons that stay readable. `visual-parent-today-390-dark`, `visual-parent-week-390-dark`
- Inset separators in grouped lists (except Activity, finding 29).
- Offline handling in both apps, with honest copy: "Practice only" chips replace "+15 min". `visual-kid-home-offline-390`
- Tap targets: child controls are 56 pt or larger, and parent 32 pt buttons extend to 44 pt with `::after` (src/shared/ui/css/buttons.css:66).
- No gradients outside the ring, no emoji, no mascots.

---

## 3. Findings

Severity:
- **BLOCKER:** stops a release.
- **HIGH:** looks broken, or hurts the core loop.
- **MEDIUM:** a visible quality gap.
- **LOW:** polish.

**No BLOCKERs.** Nothing is broken enough to stop a release. The HIGH items sit on the screens people use most.

### HIGH

**1. Practice questions are half empty**
- Screen: child practice, Math, Words and Logic, phone and iPad.
- Shots: `visual-kid-math-q1-390`, `visual-kid-words-q1-390`, `visual-kid-logic-q1-390`, `visual-kid-math-q4-stack-390`, `visual-kid-math-820`
- Problem:
  - The prompt sits top-left and the answers are pinned to the bottom (`.kid-q__choices { margin-top: auto }`, src/kid/css/practice.css:102). Between them is empty gray: 430 pt on Math, 410 pt on Logic, 320 pt on Words. It looks like an unfinished form.
  - On iPad the block is centred vertically (practice.css:341–353), but the prompt stays left-aligned at phone size (about 40 pt) and the "Math" label sits alone in the top-left corner.
  - Words hides the whole question behind a small tinted pill ("Hear the word").
  - Logic writes its sequence as a sentence ("28, 38, 48, 58, ?").
- Fix: centre the question in the free space and keep the answers low.
  ```css
  /* src/kid/css/practice.css */
  .kid-q:not(.kid-q--passage) .kid-q__ask {
    flex: 1 1 auto;
    justify-content: center;
    align-items: center;
    text-align: center;
  }
  .kid-q:not(.kid-q--passage) .kid-q__choices { margin-top: 0; }
  .kid-prompt--short { font: 700 3.5rem/1.1 var(--font-rounded); }            /* 56 pt */
  @media (min-width: 768px) { .kid-prompt--short { font-size: 4.5rem; } }  /* 72 pt */
  ```
  - Move the subject label into the top bar next to "1 of 5", or centre it above the prompt.
  - Words: make "Hear the word" the hero. Use a 120 pt circular tinted button with a 44 pt speaker glyph and the label under it (the big `readButton()` variant in src/kid/practiceView.ts:127).
  - Logic: show sequences as tiles, not prose. Use five 64 × 64 white tiles with 28 pt rounded tabular numerals, with the "?" tile in `--primary-tint`. This needs a `sequence` visual kind in the logic question builder and in `visualHtml()` (practiceView.ts).

**2. K–1: the fourth answer is below the fold, and the speakers sit inside the answers**
- Screen: child practice, grades K–1 (Theo).
- Shots: `visual-kid-theo-math-q2-390`, `visual-kid-theo-math-q1-390`
- Problem:
  - In the shape question the fourth answer ("hexagon") is cut off: the column ends at 858 pt on an 844 pt screen. The demo strip takes 36 pt, but a home-screen web app also loses 81 pt to safe areas, so this overflows on a real iPhone even without the strip. A five-year-old will not scroll to look for an answer.
  - Each answer carries its speaker button inside the cell: 44 × 44 when stacked and 40 × 40 in a grid (practice.css:208–225). That is below the 56 pt child minimum, and a slightly missed tap answers the question instead of reading it.
- Fix:
  - Cap K–1 visuals on short screens: `@media (max-height: 900px) { .kid-q__visual .kid-visual { max-height: 132px; } }`.
  - Make the speaker a sibling of the answer, not a child of it:
    - `.kid-choice--say { display: grid; grid-template-columns: minmax(0, 1fr) 56px; gap: var(--s-2); align-items: center; }`
    - `.kid-choice .kid-say { position: static; width: 56px; height: 56px; }`
    - Change `withSpeakers()` in practiceView.ts:101 to match.
  - Test at 375 × 667 (iPhone SE) with a 20 pt top inset. No question may need a scroll.

**3. Reading question 1: the answers are below the fold**
- Screen: child practice, Reading, first question of a passage.
- Shots: `visual-kid-reading-q1-390`, `visual-kid-reading-q1-full-390`
- Problem:
  - Question 1 shows the whole passage. It fills the first screen, the question starts at 640 pt and the answers start below the fold.
  - From question 2 the passage collapses behind "Show all", which works well.
  - The passage button says "Read it to me" (practiceView.ts:67) and the question button says "Read to me" (practiceView.ts:127).
- Fix:
  - Never put the answers below the fold. Either make question 1 a passage-only step with a pinned "Start the questions" button, or use the collapsed passage (about 6 lines + "Show all") from question 1 on.
  - Use one label everywhere: "Read to me".

**4. Child Home: the jar card wraps, doubles up and looks like a spinner**
- Screen: child Home, phone and iPad.
- Shots: `visual-kid-home-390`, `visual-kid-home-lowjar-390`, `visual-kid-theo-home-390`, `visual-kid-home-820`
- Problem:
  - "Earned 15 of / 60 today" breaks inside the fraction, on the phone and on the iPad. `.kid-jar__side` always reserves `padding-right: var(--s-7)` (src/kid/css/home.css:39–45) for a speaker button that only appears in some states. That leaves 166 pt for a line that needs about 175.
  - The card shows two orange progress shapes that mean different things: the ring is the jar balance, and the bar is earned out of the daily cap. A child cannot tell them apart.
  - At 2 of 60 the ring is a short orange blob at 12 o'clock on a faint track, which reads as a loading spinner. The same happens on the parent cards and the Play chip.
- Fix:
  - Delete `padding-right` from `.kid-jar__side`. The `:has(.kid-jar__say)` rule (home.css:85) already covers the state with the speaker.
  - Drop the bar and keep one line, "15 of 60 earned today", with `white-space: nowrap`. This is a spec change.
  - Make the track opaque and stronger so a low ring still reads as a gauge: `--jar-track: #FFE3BF` (light) and `#4A3416` (dark), in src/shared/ui/tokens.css:135, 397 and 450. Today it is 18 % / 24 % alpha, which turns tan on the gray page.

**5. Results: the "+15 min" chip sits on the ring**
- Screen: child Results.
- Shots: `visual-kid-results-390`, `visual-kid-results-390-midfill`
- Problem:
  - The chip is positioned absolutely at the top of the ring (`top: 0; transform: translate(-50%, -12px)`, practice.css:421–440). It covers the start of the arc, exactly where the fill begins.
  - The alpha track turns muddy tan on the gray page.
  - "your jar." is a widow.
  - This is the reward at the end of every set, and it is the plainest screen in the app.
- Fix:
  ```css
  /* src/kid/css/practice.css */
  .kid-results__jar { flex-direction: column; align-items: center; gap: var(--s-3); padding-top: var(--s-2); }
  .kid-results__gain { position: static; transform: translateY(8px); }
  .kid-results__gain.is-in { transform: none; }
  .kid-results__line { text-wrap: balance; }
  ```
  - Use the opaque track from finding 4.
  - Give the moment one beat: the chip drops into the ring with one `--ease-spring` move, then the arc fills and the number counts up.

**6. Ask for more time: chips grow and re-wrap when tapped**
- Screen: child "Ask Alex for more time" sheet.
- Shots: `visual-kid-ask-form-390`, `visual-kid-ask-selected-390`
- Problem:
  - A selected chip gets a check (`.select-chip > .icon` goes from `display: none` to `block`, src/shared/ui/css/controls.css:219–233) and goes from weight 500 to 600 (line 228).
  - The chip grows about 28 pt, so the reason chips re-wrap under the child's finger: "To finish my video" jumps to its own row and everything below it moves.
- Fix:
  - Reasons: pass `stack: true` to `chipChoices` in src/kid/askTime.ts:29.
    - The stacked selection list already exists (controls.css:246–295) and reserves the check with `visibility`.
    - It is also what DESIGN v2.5 asks for: "a stacked single choice is an iOS selection list with a trailing checkmark".
  - Minutes: a `segmented()` control (5 / 10 / 15 min).
  - Inline chips elsewhere: keep `font-weight: 500` when selected and drop the check, so a selection never changes a chip's width.

**7. Devices: truncated buttons and touching cards**
- Screen: parent Child → Devices.
- Shot: `visual-parent-devices-390`
- Problem:
  - "Rename" and "Unlink" are cut to "Rena…" and "Unl…". The trail is capped at `max-width: 55%` (src/shared/ui/css/lists.css:230), and two 32 pt buttons don't fit in it.
  - The subtitle wraps to three lines.
  - The device list and the "Link a device" row are two separate cards about 1 pt apart (src/parent/screens/childDevices.ts:81–83).
  - This is the only screen that got worse since round 1.
- Fix: use the Settings → Bluetooth pattern.
  - Each device is one tappable row with a chevron: "Maya's iPad", with "Active 10 min ago" on one line below.
  - Tapping the row opens a sheet with the name field, "Linked Nov 20" and a red "Unlink device" cell.
  - Render "Link a device" as the last `<li>` of the same `ul.list`, so the screen has one card.

### MEDIUM

**8. Parent text breaks in the wrong places**
- Screen: parent Activity, Requests, Week, Link a device, onboarding step 4.
- Shots: `visual-parent-activity-390`, `visual-parent-requests-390`, `visual-parent-week-390`, `visual-parent-link-sheet-390`, `visual-parent-onboarding-4-390`
- Problem:
  - Activity: "Maya finished Words · 4 of / 5 right" (src/parent/lib/activityText.ts:71).
  - Requests: "Tue, Dec / 1 4:50 pm" (`whenText`, src/parent/lib/format.ts:175–183).
  - Week: "2 more than Mon–Thu / last week" and "1 h 5 min more than Mon– / Thu last week". The same comparison appears in three of the four cells and again in the footer (`daysLabel`, src/parent/lib/week.ts:22).
  - Link sheet and onboarding step 4: "reyaan123.github.io/kid- / quest/kid/", in mono. The cause is `font: var(--t-mono-row); overflow-wrap: anywhere` (src/parent/pages.css:273–276).
- Fix:
  - Activity: title "Maya finished Words", meta line "4 of 5 right · +15 min".
  - Dates: join with no-break spaces: `${shortDay(day)} ${time}`, and "Dec 1" inside `shortDay`.
  - Week: replace the sentence with a one-line delta, "↑ 2 from last week" (`white-space: nowrap`). Explain "Mon–Thu" only in the footer. Where the range must appear inline, write `Mon⁠–⁠Thu`.
  - URL: use the body font, drop `overflow-wrap: anywhere`, and break only after slashes (`<wbr>` after each "/").

**9. Inputs are gray wells on a gray page and read as disabled**
- Screen: sign in, sign up, Word list, New class, Add a lesson.
- Shots: `visual-parent-signin-390`, `visual-parent-signup-390`, `visual-parent-words-390`, `visual-parent-newclass-sheet-390`, `visual-parent-addlesson-390`
- Problem:
  - Fields use `--fill` (12 % gray) on the grouped background (src/shared/ui/css/forms.css:42). That renders as a #E3E3E8 well, which is how iOS draws a disabled control.
  - On sign in, two empty wells under a large title make the page look unloaded.
  - Textareas show a resize handle (forms.css:181).
- Fix:
  - On grouped backgrounds, fields are white: `.input { background: var(--surface); }`.
  - Keep `--fill` only for fields inside a white cell: `.list .input, .card .input { background: var(--fill); }`.
  - `.input--textarea { resize: none; }`.
  - Amend DESIGN v2.5 (section 3.4).

**10. iPad: the phone layout, stretched**
- Screen: parent Today, child Home, child Play, child practice at 820 pt.
- Shots: `visual-parent-today-820`, `visual-kid-home-820`, `visual-kid-play-820`, `visual-kid-math-820`
- Problem:
  - Parent Today is one 720 pt column. "+10 min" and "Pause" are each about 340 pt wide, and the five tabs are spread 164 pt apart along the bottom edge.
  - Child Home: the left column (jar and streak) ends about 390 pt above the right column (subjects, teacher, tip), and the jar line still wraps.
  - The child's two tabs sit 410 pt apart.
- Fix:
  - Parent at ≥ 768 px:
    - put the child cards side by side (`display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-5)`), with the request card spanning both;
    - cap action buttons at `max-width: 240px`.
  - Tab bar at ≥ 768 px: centre the items as a group (`.tabbar { justify-content: center; } .tab { flex: 0 0 100px; }`), or use the iPadOS 18 top tab bar. The sidebar for ≥ 1024 px already exists (src/shared/ui/css/nav.css:111).
  - Child Home at ≥ 768 px, top to bottom:
    - the jar card full width (140 pt ring, readout beside it);
    - the four subjects in one row;
    - teacher and streak side by side.

**11. One pause shows two end times**
- Screen: parent Today while a child is paused.
- Shots: `visual-parent-today-paused-390`, `visual-parent-pause-sheet-390`
- Problem:
  - The same card says "Paused until 12:33 pm" in the jar row and "You paused play until 12:32 pm" in the activity row.
  - `untilText` (src/parent/lib/today.ts:18–22) deliberately rounds up to the next minute, but `pauseSentence` (activityText.ts:115–119) calls `timeText` without rounding.
  - The header still says "Online, not playing" with a green dot.
- Fix:
  - Use the same rounding in `pauseSentence`.
  - While a child is paused, the subtitle becomes "Paused until 12:33 pm" with a gray dot.

**12. Minutes appear in three formats, and the countdown looks like a clock time**
- Screen: child Play, Home, ask sheet.
- Shots: `visual-kid-play-390`, `visual-kid-home-390`, `visual-kid-ask-selected-390`
- Problem:
  - The Play header chip says "17:20" while the tab says "Play · 17 min".
  - Home says "14 minutes", and the chip behind the ask sheet says "2:00".
  - To a child learning to read a clock, "17:20" means twenty past five.
- Fix: `kidJarChip` (src/kid/jarKit.ts:29–31) should show whole minutes ("17 min") everywhere outside the player. Keep mm:ss for the player, while time runs down.

**13. The inactive Play tab is orange**
- Screen: child tab bar.
- Shots: `visual-kid-home-390`, `visual-kid-home-offline-390`, `visual-kid-home-820`
- Problem: src/shared/ui/css/nav.css:107–109 colours the Play label `--jar-ink` when it is *not* the current tab. That makes the inactive tab louder than the active one. On iOS, inactive tab items are gray and only the selected one takes the tint.
- Fix: delete the rule. The minutes in the label are enough.

**14. Offline: the child banner is full-bleed, and parent controls stay live**
- Screen: child Home and Play offline; parent Today offline.
- Shots: `visual-kid-home-offline-390`, `visual-kid-play-offline-390`, `visual-parent-today-offline-390`, `visual-parent-toast-offline-390`
- Problem:
  - The child banner runs edge to edge with 10 pt corners. The screen edge cuts those corners off, and the banner doesn't line up with the cards. `.kid-banner` has a max-width but no gutter (src/kid/css/layout.css:48).
  - The "Practice only" chips push the Words subtitle onto three lines.
  - On parent Today, "+10 min", "Pause" and "Give" stay at full strength while offline. They fail only after the tap, with a toast.
  - Presence still shows a green "Online" dot.
- Fix:
  - `.kid-banner { padding: var(--s-2) var(--gutter) 0; }`.
  - Words subtitle: "Level 1 · Spelling list".
  - Parent, while offline:
    - set `aria-disabled="true"` on actions that need the network (they already have a disabled style);
    - show presence as "Last seen 11:47 am" with a gray dot.

**15. Bedtime is a black void**
- Screen: child bedtime.
- Shot: `visual-kid-home-bedtime-390`
- Problem:
  - The screen is a 40 pt outline moon, a bold title, a gray line and a small bold gray clock (19 pt, `--k-row`).
  - The light demo strip sits on top of the black.
  - The title uses a raw `800 2rem/2.375rem` instead of a type token (src/kid/css/games.css:273–277).
  - Every child sees this screen every night, and it looks unfinished.
- Fix: make the clock the hero, like the iOS Sleep lock screen.
  - `.kid-night__clock { font: 700 4.5rem/1 var(--font-rounded); color: var(--night-ink); }`.
  - A 56 pt filled moon in `--night-ink-2`.
  - The title on `--k-title`.
  - Darken the strip at night: `:root.is-night .demo-strip { background: #1c1c1e; color: #98989f; }`.

**16. Linking a device: no QR code, a mono URL, and a disabled button used as a status**
- Screen: onboarding steps 3–5, Link a device sheet.
- Shots: `visual-parent-onboarding-4-390`, `visual-parent-link-sheet-390`, `visual-parent-onboarding-3-390`, `visual-parent-onboarding-5-390`
- Problem:
  - There is still no QR code.
  - The URL is set in mono, but DESIGN line 13 keeps mono for pairing and class codes only.
  - "Waiting for the device…" is a disabled primary button (src/parent/screens/onboarding.ts:76). It reads as "you can't continue", not "we're listening".
  - Step 3: the sticky bar blurs what is behind it but has no top hairline, so thumbnails ghost under it with no edge (pages.css:98–108).
  - Step 5: each Screen Time path is a run-on sentence of bold words.
- Fix:
  - Add a QR code for the child URL above the address row. The child device's camera then opens the link, which is how Apple pairs its own devices.
  - Set the URL in the body font (finding 8).
  - Replace the disabled button with a status line: a small spinner and "Waiting for Maya's device…" in `--ink-2`.
    - Keep "I'll do this later" as a gray button.
    - Swap in a filled "Continue" once the device links.
  - `.pp-onb__bar { box-shadow: 0 -0.5px 0 var(--line); }`.
  - Step 5: show each path as a numbered row in regular weight: "Settings › Screen Time › Content & Privacy Restrictions".

**17. The dark toast disappears into the cards**
- Screen: parent Today, dark, after "+10 min".
- Shot: `visual-parent-toast-undo-390-dark`
- Problem: the dark toast is #2C2C2E over #1C1C1E cards (tokens.css:413 and 466). That is a 1.2:1 edge, and the shadow is invisible on black, so the toast reads as part of the card it covers.
- Fix: in dark mode, set `--toast-bg: #3a3a3c` and add a hairline: `box-shadow: inset 0 0 0 0.5px rgba(255, 255, 255, 0.12), var(--e-1);` (src/shared/ui/css/feedback.css:20–32).

**18. The logo and the small rings read as a loading spinner**
- Screen: landing, sign in, style guide, child Play chip, parent Today rings.
- Shots: `visual-landing-390`, `visual-parent-signin-390`, `visual-styleguide-390`, `visual-kid-play-390`, `visual-parent-today-390`
- Problem:
  - The wordmark glyph is a 70 % orange arc on a track you can barely see (`jarGlyph(0.7)`, src/shared/ui/jar.ts:140–158).
  - At 24 pt that is the shape of a loading indicator, and it is the first thing on the landing, on sign in and on the style guide.
  - Low values on the 36 pt parent rings and the 20 pt Play chip look the same.
- Fix:
  - The opaque track from finding 4 keeps the full circle visible.
  - Give the wordmark a fixed, designed arc on that track, so the brand mark is not a data display.
  - At chip size (24 pt or smaller), show the number alone.

**19. Play: play badges cover the thumbnails, and the games are card soup**
- Screen: child Play.
- Shots: `visual-kid-play-390`, `visual-kid-play-390-games`, `visual-kid-play-820`
- Problem:
  - White play badges sit on busy thumbnails and cover their text ("REPEATED ADDITION").
  - Each game sits in its own card, while the rest of the app uses grouped lists.
  - "StorylineOnline" is missing its space.
- Fix:
  - Replace the play badge with a duration capsule at the bottom right, on dark material: `background: rgba(0, 0, 0, 0.55); backdrop-filter: blur(8px); color: #fff; font: 600 0.8125rem/1 var(--font-sans);`.
  - Show a lock or wifi-off glyph only when a tile can't play.
  - Put the games in one inset-grouped list (`gamesSection`, src/kid/play.ts:97–118) with 44 pt art squircles.
  - Fix the channel name in src/logic/videoLibrary.ts.

**20. Pairs looks like a placeholder**
- Screen: child Pairs game.
- Shots: `visual-kid-pairs-390`, `visual-kid-pairs-faceup-390`
- Problem:
  - The card backs are flat purple with a lighter inner square.
  - The faces are thin 36 pt outline icons.
  - VoiceOver calls the teal face "blue" (`TONE_WORD`, src/kid/pairs.ts:25).
- Fix:
  - Backs: `--play-purple` with one white 28 pt jar glyph in the centre.
  - Faces: 48 pt solid glyphs (`icon--solid`) on the content tints.
  - Name each tone for the colour it really is.

**21. Switch rows are 66 pt tall**
- Screen: parent Rules and schedule, Settings.
- Shots: `visual-parent-rules-390`, `visual-parent-settings-390`
- Problem:
  - A 44 pt `.switch-row` sits inside the list row's vertical padding (lists.css:129–130 and 314–316). The result is a 66 pt row, against 54 pt for stepper rows and 44 pt in iOS Settings.
  - Some section labels repeat their only row ("Play hours / Play hours", "Bedtime / Bedtime").
- Fix:
  - `.list-row:has(> .switch-row) { padding-block: 0; }`.
  - Where a section label matches its only row, drop one of them.

**22. Clock face: the minute hand runs over the numbers**
- Screen: child practice, telling time.
- Shot: `visual-kid-math-clock-390`
- Problem: the minute hand (length 66) is longer than the numeral radius (64), so its tip covers numerals such as "6" (src/kid/visuals.ts:74–93).
- Fix: minute hand 52, hour hand 34. The numerals stay at 64.

**23. Week "By subject" is off the grid**
- Screen: parent Week, bottom.
- Shot: `visual-parent-week-390-bottom`
- Problem:
  - The subject squircles are 44 pt, against 30 pt everywhere else.
  - The "Right" header sits over the bars, not over the percentages (src/parent/screens/week.ts:61).
- Fix: use 30 pt squares as in lists, and right-align the header over the % column.

**24. Landing: no product above the fold**
- Screen: landing at 390, 820 and 1280, light and dark.
- Shots: `visual-landing-390`, `visual-landing-390-example`, `visual-landing-820`, `visual-landing-1280`, `visual-landing-390-dark-example`
- Problem:
  - At every width the first screen is a headline, two buttons and a facts list, with no picture of the product.
  - At 820 and 1280 the hero is left-aligned with an empty right half.
  - The worked example:
    - shows a near-empty ring (3 min);
    - has a "+10 min" connector chip that floats;
    - in dark mode shows the child card dark, but the child app is light-only.
  - "Setup / About 3 minutes to set up" says "set up" twice.
  - This is a parent's first impression of the product.
- Fix:
  - At ≥ 768 px, a two-column hero: copy on the left, a real pair of screenshots on the right (the parent request card and the child's jar).
  - At 390, a cropped product shot directly under the buttons.
  - Example ring at about 60 %.
  - Facts row: "Setup · About 3 minutes".
  - `color-scheme: light` on the child example card.

**25. Ask flow: the end states repeat themselves**
- Screen: child ask sheet: waiting, approved, denied.
- Shots: `visual-kid-ask-waiting-390`, `visual-kid-ask-approved-390`, `visual-kid-ask-denied-390`
- Problem:
  - The denied sheet has both the header X and a gray "Close" button (src/kid/askTime.ts:55).
  - The waiting sheet shows the demo tip as if it were product copy, and its lines leave widows.
- Fix:
  - Drop "Close" in the end states; the X and a swipe already close the sheet.
  - `.kid-ask__state p { text-wrap: balance; }`.
  - Set the demo tip apart as a footnote.

**26. Grown-up sheet: "Unlink this device" is loose red text**
- Screen: child "This device" sheet.
- Shot: `visual-kid-grownup-sheet-390`
- Problem:
  - The destructive action floats between sections instead of sitting in a cell (src/kid/grownup.ts:158, `danger-quiet`, `flush`).
  - The rows in this sheet, which is for grown-ups, use the child's bold 19 pt row style.
- Fix:
  - Put it in its own inset-grouped cell, as iOS does for "Forget This Device".
  - Use the parent row style (`--ios-body`, weight 400) inside this sheet.

**27. Child link screen: the copy doesn't match the code**
- Screen: child link.
- Shot: `visual-kid-link-390`
- Problem:
  - The screen says "Ask your grown-up for the 8-letter code" (src/kid/link.ts:107), but codes mix letters and digits ("4P7J K69E").
  - The field doesn't show the 4 + 4 grouping the parent sees.
- Fix:
  - New copy: "Ask your grown-up for the code in their Minute Jar app. It looks like 4P7J K69E."
  - Group the input as "XXXX XXXX".

### LOW

**28. Copy**
- Screen: various.
- Pick US English: the grades are K–5 and the parent is "Mom". "Practising Math" (Today), "recognise" (src/parent/screens/childDevices.ts:27), "ticked" and "Colour" currently sit next to "Color" and "Mom".
- "Until 7:00 am Fri morning" → "Until 7:00 am Friday".
- "1 request ran out / Maya asked once and it ran out." → "Maya's request expired / No answer in 10 min".
- Reading feedback "Right: …" → "The answer: …".
- "No classes yet." ends with a period; the other empty-state titles don't.
- The wrong-answer explanation still reads like a machine: "Ones: 5 + 2 = 7. Tens: 1 + 0 = 1. 17." → "5 ones and 2 ones make 7 ones. The 1 ten stays. That's 17."
- The demo strip says "Demo · Maya" on the phone and "Demo · Maya's device" on the iPad (src/kid/demo.ts:24). Pick one.

**29. iOS fidelity details**
- Screen: various.
- Header actions: "Pause all", "Add a child" and "New class" sit beside the large title and vanish when it collapses. Move them to the nav bar's trailing slot so they stay in the collapsed bar.
- Header buttons are gray for "Pause all" and "Add a child" but tinted for "New class". Make them all gray.
- The pause glyph is two outlined bars. Use a filled glyph, like SF Symbols `pause.fill`.
- Activity separators run the full cell width. Inset them to the text column, where the title starts.
- Child detail draws empty days as "_". Use a 2 pt `--line` baseline instead.
- The jar row's "2 min" is all one size, while the stats use a smaller unit ("15 / 60 min"). Use the smaller unit in the jar row too.
- The time zone value truncates to "Eastern Time · …". Drop the city, or move the value to its own line.
- Invite code: the meta is left-aligned under a centred code, and "tomorrow" is a widow. Centre the meta and balance it.
- The class code sheet repeats the code in its sentence, and its button says "Done". Show the code once and label the button "Copy code".
- Empty states use three layouts: centred on Classes, a list cell on Devices, plain text on a class. Use one `emptyState()` everywhere.
- Footer and label insets vary: 16 vs 32 pt, and labels at 20 pt vs fields at 16 pt. Align them all to the cell's text inset.
- Sign in: "Email me a sign-in link instead" is left-aligned, but "New here? Create an account" is centred. Centre both under the button.
- Video player:
  - the title repeats under the player — show it once;
  - the scrubber has an outlined track and an indigo knob — use a filled track with no knob at rest, as AVPlayer does.
- The streak dots don't fill their card. Use `justify-content: space-between`.
- The child intro card sits at the bottom of Home. Show it first, once.

**30. Style guide**
- Screen: `/styleguide/`.
- Shots: `visual-styleguide-390`, `visual-styleguide-820`
- Problem:
  - The Scale and Theme segmented controls start at different x positions, because their labels have different widths.
  - Swatch rows with 2-line and 3-line descriptions don't line up.
  - Long token names break after "--".
- Fix: lay out the header as a grid with a fixed label column (`grid-template-columns: 64px auto`), top-align the swatches, and set `white-space: nowrap` on token names.

### 3.4 Where DESIGN.md needs to change

- **v2.5 buttons (line 78)** says "L 50 / M 44 / S 32 capsule". But line 64 says filled buttons have 12 pt corners (14 in the child app) and only chips and small buttons are capsules. The build follows line 64, which matches iOS 18. Fix line 78.
- **v2.5 inputs (line 79):** gray filled fields belong only inside white cells. On grouped backgrounds, fields are white (finding 9).
- **#48, "one selection style per sheet":** change it to "one style per kind of choice". A segmented control for a number plus a selection list for reasons is normal iOS (finding 6).
- **v2.6 jar ring:** keep the ring, but require an opaque, visible track, and allow no data-driven ring below 32 pt (findings 4 and 18).
- **Add a no-break rule:** no line may break inside a number, a fraction ("15 of 60"), a date ("Dec 1") or a range ("Mon–Thu"). Name the helpers in src/parent/lib/format.ts that enforce it.

---

## 4. To reach 9+

1. **Make the practice question the best screen in the app.** Use a centred, big prompt, sequence tiles and a hero hear button. No question may need a scroll at 375 × 667 with real safe areas.
2. **Use one progress shape per meaning.** Give the ring an opaque track, and give the brand a wordmark nobody can mistake for a spinner.
3. **Ship zero broken strings.** Use no-break joins in every formatter. Add a Playwright check at 320, 390 and 820 that fails on any truncated button and any line that ends in "of", "–" or a lone number.
4. **Build real iPad layouts.**
   - Parent: two-up cards with centred or top tabs.
   - Child: a hero jar with the four subjects across.
5. **Use one minutes format and one English:** "17 min" everywhere except the running player, in US spelling.
6. **Design the two moments every child sees daily.** On Results, the chip drops into the ring. At Bedtime, the clock is the hero.
7. **Make states tell the truth.** One pause shows one time, the header says "Paused", and network actions are disabled while offline.
8. **Review round 3 on a real iPhone,** as a home-screen app with SF Pro and SF Rounded. Inter and zero safe areas in emulation hide texture and fold problems.
