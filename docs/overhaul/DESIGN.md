# Minute Jar: design system and screen specs (overhaul v2)

## Design v2 (iOS-native)

Decided 2026-12-02 after the owner's review on his iPhone ("the ui is still very bad. it looks very unprofessional") and the round-1 visual critique (`docs/overhaul/critique/round-1/visual.md`). **This section supersedes every older part of this document that conflicts with it**: the typeface (§4.1), the colour values (§5), borders and elevation (§6), the jar drawing (§1.3, §13.17), button, input and card styling (§13), and the status-colour uses the critique flagged. Behaviour, copy, layout logic and accessibility rules in the older sections still apply where they do not conflict.

The direction: both apps look like a first-party Apple iOS 18 app (Screen Time, Fitness, Health, Settings). Nothing decorative; native type, the grouped palette, one accent, hairlines.

### v2.1 Type

- **Family:** the platform system font. `-apple-system, BlinkMacSystemFont, "SF Pro Text" / "SF Pro Display"` on Apple devices (never downloaded). **Inter** (variable, OFL, self-hosted in `public/fonts/`) is the fallback for Windows and Android. Atkinson Hyperlegible is removed. Both faces draw an open zero, which fixes the slashed-zero blocker (critique #1) on every number in both apps.
- **SF Pro Rounded** (`ui-rounded`, Inter fallback) for big numerals (jar readout, stats) and the child app's titles and prompts, as in Fitness and Screen Time.
- **Mono** (`ui-monospace` / SF Mono) only for pairing and class codes.
- **Ramp** (tokens `--ios-*`, the old `--p-*` names map onto it):

| Style | Size / line | Weight |
|---|---|---|
| Large Title | 34 / 41 | bold |
| Title 1 | 28 / 34 | bold |
| Title 2 | 22 / 28 | bold |
| Title 3 | 20 / 25 | semibold |
| Headline | 17 / 22 | semibold |
| Body | 17 / 22 | regular |
| Callout | 16 / 21 | regular |
| Subheadline | 15 / 20 | regular |
| Footnote | 13 / 18 | regular |
| Caption | 12 / 16 | regular |

- **Child app:** same ramp feel, two steps up: body 19/26, rows 19/24 semibold, titles 34/41 rounded, prompts 26/34 rounded, buttons 19 semibold at 56 px. Nothing under 15 px.
- **Numbers:** `font-variant-numeric: tabular-nums` for every time, count and stat. Stat values never wrap.
- **No all-caps labels.** Section headers are sentence case.

### v2.2 Colour

Light is the default for both apps. The parent app follows the OS into iOS dark only when Appearance is System (or forced Dark); the child app is always light. Every text pair is WCAG AA; `src/shared/ui/contrast.test.ts` enforces the list.

| Role | Light | Dark |
|---|---|---|
| Grouped background `--bg` | `#F2F2F7` | `#000000` |
| Cell `--surface` | `#FFFFFF` | `#1C1C1E` (inside sheets `#2C2C2E`) |
| Separator `--line` (0.5 px) | `#C6C6C8` | `#38383A` |
| Label `--ink` | `#000000` | `#FFFFFF` |
| Secondary label `--ink-2` | `#636366` | `#A1A1A6` |
| Tertiary text `--ink-3` | `#6C6C70` | `#98989F` |
| Chevrons, disabled glyphs `--ink-4` | `#C4C4C6` | `#5A5A5F` |
| Fills `--fill` / `--fill-2` | `rgba(118,118,128,.12 / .20)` | `.24 / .32` |
| Accent `--primary` (text) / `--primary-fill` | `#5856D6` / `#5856D6` | `#8A88FF` / `#5E5CE6` |
| Minutes `--jar` / `--jar-ink` / `--jar-tint` | `#FF9500` / `#A84B00` / `#FFF1DC` | `#FF9F0A` / `#FFB340` / `#3A2A10` |
| Right `--success` / `--success-fill` | `#1F7A35` / `#34C759` | `#30D158` |
| Wrong, destructive `--danger` / `--danger-fill` | `#D70015` | `#FF6961` / `#E5281E` |

- **One accent: systemIndigo.** It is Screen Time's own colour, so the parent app reads as part of the platform's family tools. It is calmer and less generic than systemBlue, and unlike teal it passes AA as text on white (5.65:1) and carries white button text. It means "you can act here" and nothing else; data bars use the neutral `--data`.
- **Minutes keep one colour:** systemOrange, always, for the ring, earned bars and minutes chips. Text uses the AA variant `--jar-ink`.
- **Status colours** (green, red) appear only for right/wrong, success and destructive actions. Switches are iOS green.
- **Content palette** `--play-teal | --play-pink | --play-slate | --play-purple` (with tints) for logic shapes, counting dots, toggle cells and game art. It never reuses right-green, wrong-red, action-indigo or minutes-orange (critique #24).
- **Subjects** are identity colours drawn as Settings-style squircles with a white glyph: math blue `#0062CC`, words teal `#08707E`, reading pink `#C7245A`, logic purple `#8944AB`.
- **Avatars** carry no status meaning: the `green` and `red` names now render slate `#4A5A6A` and coral `#B4532A`, `gold` renders brown `#8E6A3F` (critique #59).
- **Gradients:** only inside the jar ring's fill.

### v2.3 Shape, borders, elevation

- **No borders or outlines anywhere.** No outlined buttons, no framed cards, no 2 px choice borders, no thick coloured frames. Containers are white cells on the gray grouped background; separation comes from that contrast.
- **Separators** are 0.5 px hairlines, inset to the text.
- **Radius:** inset-grouped lists 10; cards and filled buttons 12 (child buttons 14); child tiles and answer choices 16; sheets 16 (top corners); chips and small buttons are capsules.
- **Elevation** only on what truly floats: sheets, toasts, the feedback card, the switch knob and the segmented thumb. Bars (tab bar, inline title bar, action bar, child top bar) are translucent material with `backdrop-filter: saturate(180%) blur(20px)`.

### v2.4 Layout patterns

- **Large-title header:** every screen opens with a 34 pt bold large title at the 16 pt inset. When it scrolls under the top edge, the kit fades in an inline 17 pt semibold title bar (installed by `initUi`; no app code).
- **Inset-grouped lists:** 16 pt side inset (the page gutter), 10 pt corners, hairline separators inset to the text, chevrons on rows that navigate, 44 pt minimum rows in the parent app and 56 pt in the child app. Values sit trailing in secondary colour and truncate.
- **Group headers** (`sectionLabel`): footnote 13, secondary, sentence case, aligned with the cell text. **Group footers** (`sectionFooter`): footnote help text under the group. Bold Title 3 section titles (`sectionHeader`) are for content groups such as Practice or Family, as in Health and Fitness.
- **Tab bar:** translucent, 50 pt (child 60), line icons 25 pt (child 28), 11 pt labels, active = indigo with a slightly heavier stroke. No active bar or pill.
- **Action bar** (save / publish): fixed above the tab bar, one row, 64 pt: text left (truncates), plain secondary action, filled primary on the right. It never floats mid-screen or wraps (critique #11, #12).
- **Demo strip:** a quiet 36 pt bar; each action has a 44 pt hit box (critique #16).

### v2.5 Components

- **Buttons:** filled (primary), tinted (secondary: indigo on a 15 % indigo fill), gray (neutral), plain (quiet), destructive filled and destructive plain. L 50 / M 44 / S 32 capsule. Press dims; disabled filled buttons go gray.
- **Inputs:** iOS filled fields (gray fill, no border, 10 pt corners), label above in footnote, accent focus ring. Errors are a red footnote plus a hairline red ring, shown only after blur or submit (`bindDeferredErrors`, critique: false red before interaction).
- **Stepper:** UIStepper: value leading, one `[− | +]` pill trailing, so pills align in a column (critique #10).
- **Segmented control:** UISegmentedControl, gray track, raised thumb (white; `#636366` in dark, never recessed, critique #9).
- **Switch:** UISwitch, 51 x 31, green.
- **Selection:** a stacked single choice is an iOS selection list with a trailing checkmark; inline chips are gray capsules that turn indigo-tinted; school days are seven circles. One selection style per sheet (critique #48).
- **Sheets:** iOS bottom sheet with grabber, bold leading title and the gray circular close button; grouped background inside. Confirm sheets use the alert layout (centred question, filled action on top, gray Cancel), with `primary: 'cancel'` when staying is the right default (critique #27).
- **Toast:** a dark pill HUD above the tab bar.
- **Empty state:** centred glyph, title and line (ContentUnavailableView).
- **Stats:** SF Rounded tabular values with a smaller unit ("40" + "/ 60 min"), never wrapping, no column rules (critique #3, #7).
- **Progress segments:** right = green, miss = neutral gray, current = ink everywhere (critique #19, #58).
- **Answer choices:** white cells. Right = green ring and check (the hero). The wrong pick gets one gentle signal: a red ring and its small mark. No red tint, no shake, and the feedback card is neutral with a lightbulb glyph (critique #19). Shape cells are square, two across, up to 160 pt (critique #23).
- **Request card:** a plain white cell; "Give n" filled, "Give 5" tinted, "No" gray; below 400 px the filled answer takes the first row (critique #8, #44).

### v2.6 The jar

The jar is drawn as an **activity ring**, not a vessel: an amber arc on a soft amber track, filling clockwise from 12 o'clock as minutes are saved, round caps, a soft vertical gradient inside the arc only. It reads instantly at 176 pt (results, number centred inside), 112 pt (home, number beside), 40 pt (parent Today) and 20 pt (the jar chip), where the old rounded-rectangle jar read as a battery (critique #31). The same ring is the logo glyph. The readout stays "24 minutes"; the name Minute Jar and the copy keep the "saved up" idea. The component API (`jar`, `jarSvg`, `jarGlyph`, `jarChip`, `animateJar`, `data-jar-fill`, `data-jar-number`) is unchanged.

### v2.7 Motion

iOS spring-like easing `cubic-bezier(.2,.8,.2,1)` (`--ease-spring`, also `--ease-out`), 150-350 ms: sheets and toasts rise on the spring, the switch knob springs, buttons and cells dim on press. Reduced motion keeps the old rules (no transforms, opacity at most `--d-fast`, the jar jumps).

### v2.8 What the screens must change to adopt v2

The kit restyles everything it renders. App code still has to:

1. Drop app-CSS borders and frames (`border: var(--b-1)` on cards, outlined tiles, `--b-choice` cells); use `panel()` / `list()` cells on `--bg`.
2. Use `sectionLabel` + `list` / `panel({ flush: true })` + `sectionFooter` for settings-style screens; put steppers and switches at the trailing edge of rows.
3. Build stats with `stat()` / `statRow()` (or pass `unit`), not hand-written spans.
4. Wrap forms in `bindDeferredErrors()` and stop passing `error` for untouched empty fields.
5. Use `confirmSheet({ primary: 'cancel' })` where staying is the safe default (child "Leave this set?").
6. Use the `--play-*` palette for shapes, dots, toggle cells and moon/bedtime art instead of `--success`, `--primary` or `--jar`.
7. Remove `.pp-savebar { flex-wrap: wrap }` and other overrides of kit layout.

---

Companion to `docs/overhaul/PRODUCT.md`. This document decides how everything looks, moves, sounds and reads. If PRODUCT and DESIGN disagree, DESIGN wins on looks and copy and PRODUCT wins on behaviour and data.

Both app engineers build from the **same** tokens file (`src/shared/ui/tokens.css`) and the **same** components (`src/shared/ui/*.ts`). Nothing in either app defines its own colour, font size, radius, shadow or duration; if you need a value that isn't here, add it to this document's token tables first.

---

## 1. Brand

### 1.1 Name: Minute Jar (final)
- "Kid Quest" is retired. It collides with several App Store apps (including a kids' chores-and-rewards app in the same category), it says "kid" to a 10-year-old who doesn't want to feel little, and "quest" promises a game the product isn't.
- **Minute Jar** names the mechanic in two plain words: you put minutes in a jar by practising and take them out by playing. A parent understands it before reading anything else; a child can say it.
- A web search found no app called Minute Jar. It is a descriptive common-word name, used here for a free personal project; do not add ™ or ® marks.
- Usage: "Minute Jar" (two words, both capitalised) in prose. The parent app is "Minute Jar for parents" in titles and "MJ Parents" as the Home Screen short name. Never "MinuteJar", never "the Jar app".

### 1.2 Concept
**"Earned, not argued about."** The product is a fair, visible system that replaces nagging. The visual language is a well-made tool: a calm paper background, one confident blue for actions, honey amber that only ever means *minutes*, big honest numbers, thin lines, no decoration. It should feel like something a thoughtful teacher and a design-literate parent would both trust, and that a 10-year-old would not be embarrassed to open in front of friends.

### 1.3 Logo
- Glyph: a geometric jar on a 24×24 grid. Lid: rect `x=6 y=2 w=12 h=3 rx=1`. Body: rounded rect `x=4 y=6 w=16 h=16 rx=4`, 2 px stroke. Fill: rect inside the body clipped to it, from `y=13` to `y=22` (≈ 55% full), amber `#F0A92A`, with a 1.5 px top edge line in `#C98400`.
```svg
<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
  <defs><clipPath id="mj-body"><rect x="4" y="6" width="16" height="16" rx="4"/></clipPath></defs>
  <rect x="4" y="13" width="16" height="9" fill="#F0A92A" clip-path="url(#mj-body)"/>
  <line x1="4" y1="13" x2="20" y2="13" stroke="#C98400" stroke-width="1.5" clip-path="url(#mj-body)"/>
  <rect x="4" y="6" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2"/>
  <rect x="6" y="2" width="12" height="3" rx="1" fill="currentColor"/>
</svg>
```
- Wordmark: glyph + "Minute Jar" in Atkinson Hyperlegible Next 800, letter-spacing −0.01em, glyph height = cap height × 1.3, gap 8 px.
- App icons (SVG source in `public/brand/`, PNGs generated per PRODUCT §16): **child app**: background `#15181C`, jar outline and lid `#FFFFFF`, amber fill. **Parent app**: background `#FFFFFF`, outline and lid `#15181C`, fill `#1E55C8`. Glyph occupies the central 60% (iOS masks corners; keep 20% padding).

---

## 2. Principles (use them to settle arguments)

1. **Show the number.** Every claim on screen is a specific number from real data ("24 min", "4 of 5 right", "Played 36 min"). No vague praise, no decorative stats.
2. **One primary action per screen.** Exactly one filled blue button per view (sheets count as their own view). Everything else is secondary, quiet or a list row.
3. **Quiet chrome, loud content.** Lines not boxes, white space not decoration. The big things are the jar, the question and the parent's decision.
4. **Grown-up, for kids.** Typography, colour and copy that a teenager would accept, sized and worded so a 6-year-old can use it.
5. **Honest states.** Never fake progress, never hide a failure, never show minutes that weren't granted. Every loading, empty, error and offline state is designed, not defaulted.

---

## 3. Voice and microcopy

### 3.1 Rules
1. Plain words, short sentences. Child copy: ≤ 12 words per sentence, ≤ 2 sentences per state. Parent copy: ≤ 20 words per sentence.
2. Second person, present tense. "Your jar is empty." not "The user's balance has reached zero."
3. Numbers as digits with units: "10 min" in chips and stats, "10 minutes" in sentences. Times as "4:30 pm" (lowercase am/pm, no leading zero); if the browser locale uses 24-hour time (`Intl.DateTimeFormat().resolvedOptions().hourCycle` is `h23`), use "16:30".
4. Say what happened and what to do next. Errors name the cause in the user's terms and give one action.
5. No superlatives or pet names: never "Awesome!", "Amazing!", "Great job, superstar!", "Woohoo", "Oops!". No emoji anywhere. At most one exclamation mark per screen, and prefer none.
6. Praise is specific and factual: restate what was right ("Right: 47 + 38 = 85"), count real things ("Three in a row").
7. Never shame. Wrong answers get the answer and the reason, not "Wrong!". Denied requests say "not this time", never "No!".
8. Sentence case everywhere: titles, buttons, tabs. Never ALL CAPS, never Title Case For Buttons.
9. Buttons are verbs that say exactly what happens: "Give 10 min", "Link this device", "Save changes". Never "OK", "Submit", "Click here".
10. Parents are "you"; the child is named ("Maya"); the parent as seen by the child is their display name ("Alex"), falling back to "your grown-up". Teachers appear as their display name.
11. Never say "AI", "smart", "magic", "powered by", "seamless", "unlock your potential", "journey", "level up".

### 3.2 Parent app strings

| Where | String |
|---|---|
| Auth title | Sign in to Minute Jar |
| Auth alt | Email me a sign-in link instead |
| Auth sent | Check your email. We sent a sign-in link to {email}. |
| Auth error (bad password) | That email and password don't match. Try again or use a sign-in link. |
| Onboarding 1 title | Who's going to use Minute Jar? |
| Onboarding 1 help | A first name or nickname is enough. No photos, birthdays or last names. |
| Onboarding 2 title | Set the deal for {name} |
| Onboarding 2 help | You can change any of this later. |
| Preset Standard | Standard: 10 min per practice set, up to 60 min a day |
| Schedule summary | On school days, {name} can play 3:00–7:30 pm. Bedtime 8:00 pm, everything off until 7:00 am. |
| Time zone line | Times are in {America/Chicago}. Change |
| Onboarding 3 title | Link {name}'s device |
| Onboarding 3 linked | Linked: {Maya's iPad}. You're all set. |
| Onboarding 3 skip | I'll do this later |
| Today empty child | Nothing yet today. |
| Today first tip | When {name} asks for more time, it shows up here. |
| Status playing | Playing · How Volcanoes Work |
| Status practising | Practising Math |
| Status online | Online, not playing |
| Status offline | Last seen 2 h ago |
| Status no device | No device linked · Link one |
| Jar line | 24 min in the jar |
| Window line | Play until 7:30 pm · Bedtime 8:00 pm |
| Request title | {Maya} asks for 10 more minutes |
| Request context | Played 45 min today · Earned 60 of 60 · 3 sets |
| Request expiry | Expires in 8 min |
| Request buttons | No · Give 5 min · Give 10 min |
| Request done (yes) | Gave Maya 10 minutes. |
| Request done (no) | Told Maya not this time. |
| Request expired | This request expired. Nothing was added. |
| Toast new request | Maya asks for 10 more minutes. View |
| Bonus toast | Added 10 minutes for Theo. |
| Pause sheet title | Pause play for {name} |
| Pause options | For 1 hour · Until tomorrow morning · Until I turn it back on |
| Pause help | Videos and games stop right away. Practice stays open. |
| Paused status | Paused until 8:15 pm |
| Rules unsaved bar | Unsaved changes · Discard · Save changes |
| Rules saved toast | Rules saved. {name}'s device will update in a few seconds. |
| Activity empty | Nothing happened on Tuesday. |
| Activity practice | Finished Math · 4 of 5 right |
| Activity capped | No minutes · daily cap reached |
| Week not enough | Not enough practice this week to point out skills. |
| Week skill | Subtracting with regrouping · 4 of 9 right |
| Week delta | 3 more sets than last week |
| Devices empty | No device linked yet. |
| Unlink confirm | Unlink Maya's iPad? It will go back to the link screen. |
| Word list help | Paste this week's spelling words from school. Up to 30. |
| Word list invalid | These weren't added: "don't!", "x". Use letters only. |
| Videos paste | Paste a YouTube link |
| Videos removed | Removed "How Volcanoes Work". Undo |
| Delete account confirm | Type delete to remove your account, your children's profiles and all their history. This can't be undone. |
| Generic error | Couldn't load this. Check your connection and try again. |
| Save error | Couldn't save. Your changes are still here. Try again. |
| Offline banner | You're offline. Showing what we had at 4:12 pm. |
| Kid device warning | This browser is linked as a child's device. Use a different browser or device for the parent app. |
| Class created | Class code: {K7MP2QXR}. Parents enter it on their child's page. |
| Lesson published | Published to Room 4. Children see it next time their device syncs. |

### 3.3 Child app strings

| Where | String |
|---|---|
| Install first title | Add Minute Jar to the Home Screen |
| Install first steps | 1. Tap the Share button. 2. Tap "Add to Home Screen". 3. Open Minute Jar from the Home Screen. |
| Link title | Link this device |
| Link help | Ask your grown-up for the 8-letter code in their Minute Jar app. |
| Link error | That code didn't work. Codes last 15 minutes. Ask for a new one. |
| PIN title (to grown-up) | Grown-up: choose a 4-digit PIN |
| PIN help | You'll need it to change settings on this device. |
| Intro card | Practice adds minutes to your jar. Videos and games use them up. Your grown-up sets the rules. |
| Home greeting | Hi, Maya |
| Jar label | minutes |
| Earned line | Earned 20 of 60 today |
| Cap line | You've earned today's 60 minutes. Practice still counts for your streak. |
| Streak | 4 days in a row |
| Practice row sub | 5 questions · about 3 min |
| Reward chip | +10 min · Cap reached |
| Lessons heading | From your teacher |
| Leave set | Leave this set? Your answers so far won't count. |
| Offline notice in set | You're offline. This set is practice only. |
| Read to me | Read to me |
| Next | Next · See my score |

### 3.4 Feedback and results (child)

Correct (rotate the lead word in order, never random superlatives):
- "Right: 47 + 38 = 85" · "Yes: 'because'" · "Correct: On the windowsill" · "That's it: blue circle"
- Third correct in a row replaces the lead: "Three in a row: 6 × 7 = 42". Fifth: "Five in a row: …".
- Format: `{lead}: {restated answer}`. For math the restated answer is the full equation using the prompt; otherwise the answer text.

Wrong:
- Headline: "Not this one. The answer is 35." (teacher lessons: "The answer is {correct}.")
- Then the explanation line from the bank, e.g. "You can't take 7 from 2, so trade a ten: 12 − 7 = 5, then 4 − 1 = 3."

Results (title is always the score, "{correct} of {total} right"):

| Outcome | Line |
|---|---|
| Passed | That's a pass. 10 minutes added to your jar. |
| Passed, all correct | Every one right. 10 minutes added to your jar. |
| Passed, cap cut it short | That's a pass. 5 minutes added. That's today's 60-minute limit. |
| Passed, cap already reached | That's a pass. Today's 60 minutes are already earned, so this one doesn't add any. It counts for your streak. |
| Passed, saved offline | That's a pass. Your minutes will be added when this device is online again. |
| Started offline | This set was practice only, so it doesn't add minutes. |
| Not passed | You need 4 right to add minutes. Have another go. |
| Too fast | That was too quick to count. Take your time and try another set. |
| Rejected | This set couldn't be saved, so it didn't add minutes. |

Ask for more time:

| State | Copy |
|---|---|
| Sheet title | Ask {Alex} for more time |
| Amount | How many minutes? |
| Reason | Why? |
| Reasons | To finish my video · To finish my game · It's the weekend · I'm with a friend · Something else |
| Send | Send to {Alex} |
| Waiting | Waiting for {Alex}. Sent at 4:12 pm. |
| Waiting help | Asks run out after 10 minutes. |
| Approved | {Alex} gave you 10 minutes. |
| Denied | {Alex} said not this time. You can still practise to add minutes. |
| Expired | No answer yet. Try asking in person. |
| Limit | You've asked 5 times today. You can ask again tomorrow. |
| Offline | Connect to the internet to ask. |

Locked states:

| State | Title | Line | Primary action |
|---|---|---|---|
| Empty | Your jar is empty | Finish a practice set to add 10 minutes. | Practice |
| Paused | Play is paused | {Alex} paused play until 8:15 pm. You can still practise. | Practice |
| Paused, indefinite | Play is paused | {Alex} paused play for now. You can still practise. | Practice |
| Before play hours | Play opens at 3:00 pm | Practise now and your minutes will be waiting. | Practice |
| After play hours | Play is done for today | Play opens again tomorrow at 3:00 pm. | Practice |
| Bedtime | It's bedtime | Minute Jar opens again at 7:00 am. | none |
| Time's up (in video/game) | Your jar is empty | Practice to add more minutes. | Practice (secondary: Ask for more time) |
| One minute left (chip only, announced) | 1 minute left | n/a | n/a |
| Idle in game | Still playing? | Your time is paused. | Keep playing |

### 3.5 System states copy (both apps)

| State | Copy |
|---|---|
| Kid boot | Getting things ready |
| Kid boot failed | Couldn't reach the server. Check the Wi-Fi and try again. · Try again · Link to a different family |
| Kid offline banner | Offline. Minutes can only be added when you're online. |
| Video no internet | Videos need the internet. |
| Video blocked | This video can't play here. Ask a grown-up to pick a different one. |
| Video error | This video didn't load. Try a different one. |
| No videos | No videos yet. A grown-up can add some. |
| Parent loading | (skeleton only, no text) |
| Parent live indicator | Live · Updated 4:12 pm (when realtime is down) |
| Demo strip (parent) | Demo · Sample family, saved only in this browser · Reset · Exit demo |
| Demo strip (kid) | Demo · Maya's device · Exit |
| Demo tip (kid waiting) | Demo tip: open the parent app in another tab to answer. |

---

## 4. Typography

### 4.1 Families
- **Atkinson Hyperlegible Next** (Braille Institute, SIL Open Font License; on Google Fonts), variable weight 200–800, for all text in both apps. Chosen because it is designed for legibility (distinct I/l/1, 0/O, open counters), which serves early readers and tired parents, and because it is not one of the over-used SaaS defaults.
- **Atkinson Hyperlegible Mono** (same license) weights 500 and 600, only for: the live countdown in the jar chip, pairing codes, class codes and PIN dots' digits.
- Self-host. Install `@fontsource-variable/atkinson-hyperlegible-next` and `@fontsource/atkinson-hyperlegible-mono` (import the `latin` subsets in `src/shared/ui/fonts.ts`). If either package name doesn't resolve on npm, download the woff2 files from Google Fonts into `public/fonts/`, commit them with `OFL.txt`, and declare `@font-face` with `font-display: swap`. Preload the Next latin woff2 in each `index.html`. Never link fonts.googleapis.com.
- Fallback stack: `"Atkinson Hyperlegible Next", ui-sans-serif, -apple-system, "Segoe UI", Roboto, sans-serif`; mono: `"Atkinson Hyperlegible Mono", ui-monospace, "SF Mono", Consolas, monospace`.

### 4.2 Numerals
- `font-variant-numeric: tabular-nums` on every number that sits in a column, changes live or is compared: stats, tables, times, scores, chips. Proportional figures are fine in running sentences.
- Countdown "12:05" and codes use the mono family (guarantees fixed width even if `tnum` is unsupported).
- Minus sign in math is U+2212 "−", multiplication U+00D7 "×", division U+00F7 "÷". Never hyphen or "x".

### 4.3 Scale: parent app (rem base 16 px)
| Token | Size / line-height | Weight | Use |
|---|---|---|---|
| `--p-display` | 32 / 38 | 800 | Landing hero only (40/46 on ≥ 1024) |
| `--p-title` | 28 / 34 | 800 | Page title ("Today") |
| `--p-h2` | 20 / 26 | 700 | Section headings |
| `--p-h3` | 17 / 24 | 700 | Panel titles, child names, request title |
| `--p-body` | 16 / 24 | 400 | Body |
| `--p-body-strong` | 16 / 24 | 700 | Emphasis, list row titles |
| `--p-small` | 14 / 20 | 400 | Meta lines, context |
| `--p-label` | 13 / 18 | 600 | Stat labels, field labels, section labels |
| `--p-stat` | 24 / 30 | 700 | Stat values (tabular) |
| `--p-stat-lg` | 32 / 36 | 800 | Jar minutes on Today, weekly headline numbers |
Letter-spacing: −0.01em for ≥ 24 px, 0 otherwise. Max line length 68ch for body.

### 4.4 Scale: child app
| Token | Size / line-height | Weight | Use |
|---|---|---|---|
| `--k-jar` | 64 / 64 | 800 | Jar minutes on Home and Results (tabular) |
| `--k-title` | 28 / 34 | 800 | Screen titles, results score (34/40 on results) |
| `--k-h2` | 20 / 26 | 800 | Section headings ("Practice") |
| `--k-prompt` | 26 / 34 | 700 | Question prompt (band 1: 30 / 38) |
| `--k-choice` | 22 / 28 | 700 | Answer choices (numbers in grid: 30 / 36) |
| `--k-row` | 19 / 24 | 700 | List row titles |
| `--k-body` | 18 / 26 | 400 | Body, state lines |
| `--k-passage` | 20 / 32 | 400 | Reading passages (band 1: 22 / 34), max 52ch |
| `--k-small` | 15 / 22 | 400 | Meta, sub lines |
| `--k-chip` | 15 / 20 | 700 | Chips, tab labels |
| `--k-clock` | 18 / 24 | 600 mono | Jar chip countdown |
Minimum text size in the child app is 15 px. Never italic in the child app (early readers). Body weight never below 400.

---

## 5. Colour

All tokens live in `src/shared/ui/tokens.css` as CSS custom properties on `:root`. The child app is light only. The parent app supports dark via `prefers-color-scheme: dark` and a Settings override (`System / Light / Dark`, stored per device in `localStorage['mj.theme']`, applied as `data-theme` on `<html>`).

### 5.1 Light (both apps)
| Token | Hex | Role |
|---|---|---|
| `--bg` | `#F5F6F3` | Page background ("paper"): slightly warm neutral, not beige, not blue-grey |
| `--surface` | `#FFFFFF` | Panels, sheets, inputs, answer choices, jar interior |
| `--sunken` | `#ECEEEA` | Pressed rows, icon squares, skeletons, segmented track |
| `--line` | `#DADDD6` | Dividers and panel borders (decorative, not required for understanding) |
| `--line-strong` | `#80857D` | Input borders, answer choice borders, switch track off, chart axes |
| `--ink` | `#15181C` | Primary text, icons |
| `--ink-2` | `#474D55` | Secondary text |
| `--ink-3` | `#646B73` | Tertiary text (meta, timestamps). Never below 14 px |
| `--primary` | `#1E55C8` | Primary buttons, links, focus ring, selection |
| `--primary-press` | `#173F99` | Pressed/hover primary |
| `--primary-tint` | `#E6EDFB` | Selected rows, selected segment, primary-tinted backgrounds |
| `--on-primary` | `#FFFFFF` | Text on primary |
| `--jar` | `#F0A92A` | Minutes: jar fill, minute-related accents (graphic only, never text on white) |
| `--jar-edge` | `#C98400` | Jar fill top edge, amber graphic outlines on white |
| `--jar-ink` | `#8A5A00` | Amber text ("+10 min" chips, "1 minute left") |
| `--jar-tint` | `#FDF1D8` | Request card background, reward chips |
| `--success` | `#177245` | Correct, passed, done dots, online dot |
| `--success-tint` | `#E2F2E8` | Correct answer background, feedback bar |
| `--danger` | `#B8281B` | Wrong answer, destructive actions, errors |
| `--danger-tint` | `#FAE6E3` | Wrong answer background, error banners |
| `--overlay` | `rgba(21,24,28,0.48)` | Scrim behind sheets |
| `--night` | `#15181C` | Bedtime screen background (child) |
| `--night-ink` | `#ECEFF2` | Bedtime title |
| `--night-ink-2` | `#B4BCC5` | Bedtime secondary |

Subject colours (icon, label text) and tints (icon square background):
| Subject | Colour | Tint |
|---|---|---|
| Math | `--math #1E55C8` | `--math-tint #E6EDFB` |
| Words | `--words #177245` | `--words-tint #E2F2E8` |
| Reading | `--reading #A24A0B` | `--reading-tint #FBEADC` |
| Logic | `--logic #6A44A6` | `--logic-tint #EFE8F8` |

Avatar colours (monogram circle fill, white letter): blue `#1E55C8`, purple `#6A44A6`, teal `#0E7480`, green `#177245`, gold `#8A5A00`, red `#B8281B` (DB values unchanged).

Rules: amber means minutes and nothing else. Green means correct/passed/done. Red means wrong/error/destructive (a paused state is not red). Blue means "you can act here". No gradients anywhere. No colour is ever the only signal (always icon or text too).

### 5.2 Dark (parent app only)
| Token | Hex |
|---|---|
| `--bg` | `#0F1215` |
| `--surface` | `#171B20` |
| `--sunken` | `#1F242A` |
| `--line` | `#2C333B` |
| `--line-strong` | `#6B747F` |
| `--ink` | `#ECEFF2` |
| `--ink-2` | `#B4BCC5` |
| `--ink-3` | `#8D96A0` |
| `--primary` | `#7FA6FF` (links, focus, filled buttons) |
| `--primary-press` | `#A3BFFF` |
| `--primary-tint` | `#1B2A44` |
| `--on-primary` | `#0F1215` |
| `--jar` / `--jar-edge` / `--jar-ink` | `#F0A92A` / `#F0A92A` / `#F0A92A` |
| `--jar-tint` | `#3A2A0C` |
| `--success` / `--success-tint` | `#5CC98E` / `#12301F` |
| `--danger` / `--danger-tint` | `#FF8A7A` / `#3A1714` |
| `--overlay` | `rgba(0,0,0,0.6)` |

### 5.3 Contrast (computed, WCAG 2.x relative luminance)
Text needs ≥ 4.5:1 (≥ 3:1 for ≥ 24 px or ≥ 19 px bold); UI component boundaries and meaningful graphics need ≥ 3:1.

| Pair | Ratio | Use allowed |
|---|---|---|
| ink on surface / bg / sunken | 17.81 / 16.42 / 15.25 | all text |
| ink-2 on surface / bg / sunken | 8.53 / 7.87 / 7.31 | all text |
| ink-3 on surface / bg / sunken | 5.39 / 4.97 / 4.62 | text ≥ 14 px |
| ink-2 on primary-tint / jar-tint | 7.26 / 7.62 | text |
| line-strong on surface / bg / sunken | 3.77 / 3.48 / 3.23 | input and choice borders, axes |
| line-strong on primary-tint | 3.21 | borders inside selected rows |
| line on surface | 1.37 | decorative dividers only |
| primary on surface / bg / sunken | 6.59 / 6.07 / 5.64 | links, focus ring, text |
| primary on primary-tint | 5.60 | selected segment text |
| on-primary on primary / primary-press | 6.59 / 9.51 | button text |
| ink on primary-tint / success-tint / danger-tint / jar-tint | 15.15 / 15.35 / 14.83 / 15.90 | text on tinted states |
| ink on jar | 8.83 | text on amber fill (jar overflow label) |
| jar-ink on surface / bg / jar-tint | 5.93 / 5.46 / 5.29 | amber text |
| jar-edge on surface | 3.10 | jar fill edge (graphic) |
| jar on surface | 2.02 | **decorative fill only**: the jar fill is always bounded by the ink outline and the edge line, and the minutes are always written as text |
| success on surface / bg / success-tint | 5.95 / 5.49 / 5.13 | text, icons, borders |
| on-primary (white) on success | 5.95 | check glyph in feedback circle |
| danger on surface / bg / danger-tint | 6.25 / 5.77 / 5.21 | text, icons, borders |
| white on danger | 6.25 | x glyph, destructive button text |
| reading on surface / tint | 5.96 / 5.09 | subject text |
| logic on surface / tint | 7.02 / 5.88 | subject text |
| words (=success) on tint | 5.13 | subject text |
| white on avatar blue / purple / teal / green / gold / red | 6.59 / 7.02 / 5.49 / 5.95 / 5.93 / 6.25 | monogram letters |
| night-ink / night-ink-2 on night | 15.43 / 9.28 | bedtime screen text |
| white focus ring on night | 17.81 | bedtime focus |
| jar on night | 8.83 | bedtime moon icon |
| white on demo strip (light `#15181C` / dark `#2C333B`) | 17.81 / 12.78 | demo strip text |
| **Dark:** ink on bg / surface / sunken | 16.28 / 14.99 / 13.54 | text |
| dark ink-2 on surface / bg / sunken | 9.01 / 9.79 / 8.14 | text |
| dark ink-3 on surface / bg / sunken | 5.77 / 6.27 / 5.21 | text ≥ 14 px |
| dark line-strong on surface / bg | 3.65 / 3.96 | borders |
| dark primary on surface / bg / sunken / primary-tint | 7.25 / 7.87 / 6.55 / 6.02 | links, text |
| dark on-primary on primary | 7.87 | button text |
| dark jar on surface / jar-tint | 8.58 / 6.87 | amber text |
| dark success on surface / tint | 8.40 / 6.95 | text |
| dark danger on surface / tint | 7.55 / 6.99 | text |
| dark ink on primary-tint / jar-tint | 12.45 / 12.00 | text |

The engineer adds `src/shared/ui/contrast.test.ts` that parses `tokens.css` and asserts every pair in this table meets its threshold.

---

## 6. Space, radius, borders, elevation

| Token | Value |
|---|---|
| `--s-1 … --s-10` | 4, 8, 12, 16, 20, 24, 32, 40, 56, 72 px |
| `--r-sm` | 6 px: inputs, chips, small icon squares, progress bars |
| `--r-md` | 10 px: buttons, thumbnails, subject icon squares |
| `--r-lg` | 12 px: panels (Today child panel, request card), answer choices |
| `--r-xl` | 20 px: top corners of bottom sheets |
| `--r-full` | 999 px: monograms, status dots, streak dots, switches only |
| `--b-1` | 1 px solid `--line`: panels, dividers |
| `--b-2` | 1 px solid `--line-strong`: inputs, secondary buttons |
| `--b-choice` | 2 px solid `--line-strong`: answer choices; 2 px `--primary` focused; 2 px `--success` / `--danger` answered |
| `--e-0` | none (everything in-page) |
| `--e-1` | `0 1px 2px rgba(21,24,28,.08), 0 8px 24px rgba(21,24,28,.14)`: sheets, toasts, menus only |
| `--z` | content 0, sticky bars 10, tab bar 20, demo strip 30, toast 40, overlay+sheet 50 |

Rules: panels have a border and no shadow. Not everything is a panel: lists sit directly on `--bg` with `--b-1` dividers between rows; a screen has at most two kinds of containers. Pills (`--r-full`) are never used for buttons or cards.

---

## 7. Iconography

- **lucide** (`npm i lucide`, ISC license; pin the exact version installed). Import icons individually (`import { Clock, Lock } from 'lucide'`) and render through `src/shared/icons.ts`: `icon(node, { size = 20, label? })` builds an `<svg>` string with `stroke="currentColor"`, `stroke-width` 2 (1.75 when size ≥ 28), `fill="none"`, `aria-hidden="true"` unless a label is passed (then `role="img"` + `<title>`). If a name below doesn't exist in the pinned version, use the nearest lucide icon and update this table.
- Sizes: 16 (inline in chips), 20 (UI default), 24 (tab bar, list row icons in parent), 28 (subject squares in child app), 32 (state icons). Icons are always paired with a visible label except in icon buttons (which get `aria-label`) and the jar chip.
- Never: emoji, filled cartoon icons, icons as decoration in headings, more than one icon per button.

| Meaning | lucide | Meaning | lucide |
|---|---|---|---|
| Today tab | `Sun` | Activity tab | `List` |
| Week tab | `CalendarDays` | Family tab | `Users` |
| Classes tab | `School` | Settings | `Settings` |
| Learn tab (child) | `NotebookPen` | Play tab (child) | `Play` |
| Math | `Calculator` | Words | `SpellCheck` |
| Reading | `BookOpen` | Logic | `Shapes` |
| Video | `CirclePlay` | Pairs | `LayoutGrid` |
| Toggle | `Grid3x3` | Ask for time | `Hand` |
| Pause / Resume | `Pause` / `Play` | Bedtime | `Moon` |
| Before window | `Clock` | Locked tile | `Lock` |
| Add time | `Plus` | Remove | `Trash2` |
| Right / Wrong | `Check` / `X` | Read to me | `Volume2` |
| Sound off | `VolumeX` | Offline | `WifiOff` |
| Device | `TabletSmartphone` | Link | `Link` |
| Copy | `Copy` | Refresh | `RotateCw` |
| Back / Forward | `ChevronLeft` / `ChevronRight` | Close | `X` |
| Expand | `ChevronDown` | Warning | `TriangleAlert` |
| Info | `Info` | Rules | `SlidersHorizontal` |
| Word list | `ListChecks` | Videos (parent) | `Clapperboard` |

---

## 8. Illustration policy

**None.** No mascots, no characters, no animals, no stock illustrations, no decorative blobs or background shapes, no hero art.

The only graphics are functional: the jar (and its logo glyph), question visuals (geometric SVG: dots, ten-frames, clocks, fraction bars, arrays, number lines, shapes, balance), the streak row, charts, video thumbnails, and lucide icons. Empty states use a 48 px `--sunken` square (`--r-md`) with a 24 px `--ink-2` icon, then text. The landing page shows real product components (the jar, a request card) instead of a picture.

Question visuals: stroke 2 px `--ink`, fills from subject colours or `--jar` for "counting things", max 320×200 on phone, `role="img"` with an `aria-label` that states the content ("7 dots and 5 dots", "A clock showing 3:45", "A bar cut into 4 parts, 3 shaded").

---

## 9. Motion

| Token | Value | Use |
|---|---|---|
| `--d-fast` | 120 ms | press states, colour changes, fades |
| `--d-base` | 180 ms | choice feedback, segment fill, toast in |
| `--d-sheet` | 240 ms | sheet/dialog in (out: 180 ms) |
| `--d-jar` | 900 ms | jar fill and minute count-up |
| `--ease-out` | `cubic-bezier(0.2, 0, 0, 1)` | entering, filling |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | leaving |
| `--ease-std` | `cubic-bezier(0.2, 0, 0.2, 1)` | state changes |

What animates:
- Button press: background colour + `transform: scale(0.98)` over `--d-fast`.
- Correct choice: border/background to success over `--d-base`, plus one scale pulse 1 → 1.02 → 1 (220 ms, `--ease-std`). Wrong choice: background to danger-tint plus a horizontal shake ±6 px, 2 cycles, 240 ms.
- Feedback bar: slides up 16 px + fades in, `--d-base`, `--ease-out`.
- Progress segment fill: width 0 → 100% over `--d-base`.
- Jar fill: the fill rect's height grows to the new level over `--d-jar`, `--ease-out`; the minutes number counts up in sync (integers, `requestAnimationFrame`). Draining during play is not animated (updates once per second).
- Sheets: translateY(100%) → 0 on phone; centred dialogs fade + scale 0.98 → 1. Scrim fades `--d-fast`.
- Toasts: fade + translateY(8 px) in `--d-base`; auto-dismiss after 4 s (8 s if it has an action); out `--d-fast`.
- Pairs: card flip is a 180 ms crossfade of front/back (no 3D rotation). Toggle: cell colour change `--d-fast`.
- Request card arriving on Today: height expands from 0 + fade, `--d-base`.

Never animates: page backgrounds, anything on a loop (no pulsing badges, spinners other than the 16 px button spinner, no shimmer skeletons), parallax, confetti/particles, bouncing or wiggling icons, hover lifts/shadows, number roll-ups other than the jar, route changes (swap instantly; content fades in over `--d-fast`).

Reduced motion (`prefers-reduced-motion: reduce`): remove all transforms (scale, shake, slide); keep colour/opacity changes at ≤ `--d-fast`; the jar jumps to its new level and the number shows the final value immediately; sounds still play (they carry the feedback).

---

## 10. Sound (child app only; the parent app is silent)

### 10.1 Engine (`src/shared/sound.ts`)
- One `AudioContext`, created lazily on the first `pointerdown`/`keydown` (iOS requires a user gesture); call `ctx.resume()` on each later gesture if `ctx.state !== 'running'`.
- If `navigator.audioSession` exists (Safari 17+), set `navigator.audioSession.type = 'ambient'` before creating the context, so sounds mix with other audio and respect the iPhone silent switch.
- Graph: voices → `master` GainNode (0.6) → `DynamicsCompressorNode` (threshold −18 dB, ratio 4) → destination.
- Every sound is synthesized with `OscillatorNode` + per-note `GainNode` envelope: `gain.setValueAtTime(0, t)`, `linearRampToValueAtTime(peak, t + attack)`, `exponentialRampToValueAtTime(0.0001, t + attack + decay)`, then `osc.stop(t + attack + decay + 0.02)`. No audio files.
- Mute rules: a device setting "Sounds" (grown-up sheet, default on, `localStorage['mj.sound']`); no sound while `document.visibilityState !== 'visible'`; no sound while a YouTube video is playing; no sound in the parent app ever; never more than 3 concurrent voices (drop the oldest).
- `prefers-reduced-motion` does not mute sounds.

### 10.2 Sounds
| Name | When | Recipe (wave, notes, timing, envelope) | Peak gain |
|---|---|---|---|
| `correct` | Right answer tapped | triangle E5 659.25 Hz at t0 (attack 5 ms, decay 120 ms), then triangle A5 880 Hz at t0+70 ms (attack 5 ms, decay 220 ms) | 0.18 |
| `wrong` | Wrong answer tapped | sine 330 Hz gliding to 247 Hz over 180 ms (`frequency.exponentialRampToValueAtTime`), attack 10 ms, decay 240 ms | 0.12 |
| `streak3` | Third correct in a row (replaces `correct`) | `correct` followed by triangle C#6 1108.73 Hz at t0+160 ms, decay 200 ms | 0.16 |
| `pass` | Results, passed | triangle arpeggio C5 523.25, E5 659.25, G5 783.99, C6 1046.50 at 0/90/180/270 ms, each attack 5 ms, decay 300 ms | 0.16 |
| `noPass` | Results, not passed | sine G4 392.00 then C5 523.25 at 0/140 ms, decay 260 ms (neutral, not sad) | 0.10 |
| `tick` | Each minute added during jar fill (max 15 ticks, spread evenly over `--d-jar`; if > 15 minutes, 15 ticks) | sine, frequency 600 + 40 × i Hz (i = tick index), attack 2 ms, decay 40 ms | 0.07 |
| `approved` | Request approved | bell: sine 880 Hz (decay 900 ms) + sine 1320 Hz at gain × 0.5 (decay 600 ms) + sine 2640 Hz at gain × 0.15 (decay 300 ms), all attack 3 ms; then `tick` series for the minutes | 0.15 |
| `warn` | 60 s left (once per session) | sine C5 523.25 twice at 0/240 ms, attack 5 ms, decay 120 ms | 0.12 |
| `timeUp` | Jar reaches 0 in video/game | sine G5 784, E5 659.25, C5 523.25 at 0/160/320 ms, decay 180 ms | 0.14 |
| `flip` | Pairs card flip, Toggle cell tap | sine 1200 Hz, attack 1 ms, decay 30 ms | 0.06 |
| `match` | Pairs match | triangle A5 880 then E6 1318.5 at 0/60 ms, decay 120 ms | 0.12 |
| `solved` | Pairs board done, Toggle level solved | same as `pass` | 0.14 |

No sound for: navigation, button taps, denied requests, errors, locked tiles.

---

## 11. Haptics

iOS Safari and iOS Home Screen web apps have no `navigator.vibrate`, so on iPhone/iPad there are no haptics. Do not use workarounds (such as toggling hidden switch inputs). On Android, feature-detect `navigator.vibrate` and use: wrong answer 12 ms; pass 20, 40, 20 ms; time's up 40 ms. Respect the "Sounds" setting (off = no vibration either).

---

## 12. Layout

### 12.1 Breakpoints
| Name | Width | Notes |
|---|---|---|
| phone | < 768 | design target 390 × 844 (iPhone 14/15/16), must work at 320 |
| tablet | 768–1023 | iPad portrait; the child app's most common device |
| desktop | ≥ 1024 | parent app on a laptop; child app on iPad landscape |

### 12.2 Parent app grid
- Phone: 1 column, side margins 20 px, max content width 100%. Bottom tab bar 56 px + `env(safe-area-inset-bottom)`. Top: page header in content (no app bar) with `padding-top: max(20px, env(safe-area-inset-top))`.
- Tablet: margins 32 px, content max 720 px centred, bottom tab bar.
- Desktop: left sidebar 232 px (wordmark top, nav items 44 px tall, Settings at the bottom), content area padding 40 px, max width 960 px. Today: child panels in a 2-column grid at ≥ 1180 px (gap 24), requests span both columns.

### 12.3 Child app grid
- Phone: margins 20 px, single column. Bottom tab bar 64 px + safe area (Learn / Play).
- Tablet and desktop: margins 32 px, content max 1040 px. Home: two columns, left 340 px fixed (jar, earned, streak), right flexible (practice, lessons), gap 32. Practice: centred column max 640 px. Play hub: video grid 3 columns (tablet) / 4 (≥ 1180).
- Landscape phone (height < 500): practice keeps the prompt left and choices right in two columns.

### 12.4 Safe areas
`<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">` on every page. Pad sticky top elements with `env(safe-area-inset-top)`, bottom bars with `env(safe-area-inset-bottom)`, and full-bleed screens with left/right insets in landscape. Use `100dvh`, never `100vh`. The demo strip sits below the top inset.

### 12.5 Touch targets
- Parent: ≥ 44 × 44 px for every target, ≥ 8 px between adjacent targets.
- Child: ≥ 56 × 56 px; answer choices 64 px tall (band 1: 72 px); ≥ 12 px between choices.
- Hit area may extend beyond the visible element (padding), never overlap a neighbour.
- `touch-action: manipulation` on the body (no double-tap zoom delay); inputs are ≥ 16 px text so iOS doesn't zoom.

---

## 13. Components

All components are functions in `src/shared/ui/` returning HTML strings or elements, with styles in `src/shared/ui/components.css`. States listed are all required.

### 13.1 Button
| Variant | Fill / text / border | Use |
|---|---|---|
| primary | `--primary` / `--on-primary` / none | the one main action |
| secondary | `--surface` / `--ink` / `--b-2` | other actions |
| quiet | transparent / `--primary` / none, underline on hover | tertiary ("I'll do this later") |
| danger | `--danger` / white / none | destructive confirm only (inside a confirm sheet) |
| danger-quiet | transparent / `--danger` | "Remove Maya" entry point |

Sizes: L 56 px (child primary, parent sticky primary), M 48 px (parent default), S 36 px (inline row actions; hit area still 44). Padding 0 20 px (L/M), 0 14 px (S). Font `--p-body-strong` (child: 18/24 700). Radius `--r-md`. Icon 20 px left of label, gap 8.
States: default; hover (desktop only: primary → `--primary-press`, secondary → `--sunken`); pressed (scale 0.98 + press colour); focus-visible (2 px `--primary` outline, 2 px offset; on primary buttons the outline sits outside so it reads against the bg); disabled (opacity 0.4, `aria-disabled="true"`, not removed from tab order when it explains why via `aria-describedby`); busy (label kept, 16 px spinner replaces the icon, `aria-busy="true"`, clicks ignored). Full-width (`block`) on phone for primary actions in sheets and sticky bars.

### 13.2 Icon button
44 × 44 (child 56 × 56), transparent, icon 20 (child 24) `--ink-2`; hover and pressed show a `--sunken` square with `--r-md`. Always `aria-label`.

### 13.3 Inputs
- Text input: height 48, padding 0 14, `--surface`, `--b-2`, radius `--r-sm`, text 16 px. Label above (13/18 600 `--ink-2`, 6 px gap). Help text below 14/20 `--ink-3`. Error: border 2 px `--danger`, message below in `--danger` with `TriangleAlert` 16, `aria-invalid` + `aria-describedby`. Focus: border 2 px `--primary`, no glow.
- Code input (pairing/class codes): one field, mono 28/34 600, letter-spacing 0.2em, uppercase, centred, height 64, 8-character placeholder `ABCD2345` in `--ink-3`. Auto-submits at full length.
- Time input: native `<input type="time" step="300">` styled as a text input, width 128; iOS shows its wheel.
- Stepper: [−] value [+], buttons 44 × 44 secondary-style, value 17/24 700 tabular centred in 72 px, unit after ("10 min"). Long-press repeats every 120 ms after 400 ms. Min/max disable the button.
- Textarea: min-height 160, same styling, character counter bottom-right `--ink-3` 13 px when within 20% of the limit.

### 13.4 Segmented control
Track `--sunken`, radius `--r-md`, padding 3, height 40 (child 52). Segments equal width, text 15/20 700 `--ink-2`; selected segment `--surface` with `--b-1` and `--ink` text (no shadow). `role="radiogroup"` with `role="radio"` segments, arrow keys move. Max 4 segments on phone; for child switchers with more children, use a horizontal scroll row of chips.

### 13.5 Switch
46 × 28 track `--r-full`; off: `--line-strong` track, white knob; on: `--primary` track. Knob 22 px, moves `--d-fast`. Always in a row with a visible label; `role="switch"` + `aria-checked`. 44 px min row height.

### 13.6 Chip
Height 28 (child 32), padding 0 10, radius `--r-sm`, 14/20 700 (child 15/20). Variants: neutral (`--sunken` / `--ink-2`), minutes (`--jar-tint` / `--jar-ink`), success (`--success-tint` / `--success`), danger (`--danger-tint` / `--danger`). Selectable chips (request reasons): height 44 (child 52), `--surface` + `--b-2`, selected = `--primary-tint` bg + 2 px `--primary` border + `Check` 16 icon; `role="radio"`.

### 13.7 Sheet and dialog
- Phone: bottom sheet, `--surface`, top radius `--r-xl`, `--e-1`, max-height 90dvh, scrolls inside. 4 × 36 px grabber `--line` centred 8 px from top (decorative; close via the X button top-right 44 px, scrim tap, or Escape). Padding 24 20 + safe-area bottom. Title `--p-h2`. Primary action full width at the bottom.
- Tablet/desktop: centred dialog, width 480 (wide: 640), radius `--r-lg`.
- Focus moves to the title on open (title has `tabindex="-1"`), is trapped inside, and returns to the opener on close. Background gets `inert`.
- Confirm sheet: title is the question ("Unlink Maya's iPad?"), one line of consequence, buttons: cancel (secondary) and the action (primary, or danger if destructive), stacked on phone with the action on top.

### 13.8 List row
Min height 56 (parent) / 72 (child), padding 12 0, divider `--b-1` between rows (not after the last), on `--bg` or inside a panel. Anatomy: leading (icon 24 / subject square 44 / monogram 40), text block (title `--p-body-strong` or `--k-row`; sub `--p-small` / `--k-small` `--ink-2`), trailing (value, chip, switch, or `ChevronRight` 20 `--ink-3`). Whole row is one button/link when it navigates. Pressed: `--sunken` background bleeding to the screen margins.

### 13.9 Section header
`--p-h2` (child `--k-h2`) with optional trailing quiet link ("All activity"); 32 px above, 12 px below. A small label variant (`--p-label`, `--ink-2`, sentence case, never uppercase) for groups inside a screen ("Waiting for you").

### 13.10 Stat
Label on top (`--p-label`, `--ink-3`), value below (`--p-stat`, tabular, `--ink`), optional sub line (`--p-small` `--ink-2`, e.g. "of 60 min"). In a row: equal columns separated by 1 px `--line` vertical rules, 16 px padding. Never show a stat whose value is 0 because of missing data; show "—" with `aria-label="No data"` instead.

### 13.11 Progress bar and segments
- Bar: height 6 (child 8), track `--sunken`, fill `--primary` (earned of cap uses `--jar` with a 1 px `--jar-edge` right edge), radius `--r-sm`. `role="progressbar"` + `aria-valuenow/min/max` + `aria-label`.
- Segments (practice): N segments, height 8, gap 4, radius 4; upcoming `--sunken`, current `--line-strong`, right `--success`, wrong `--danger`. Container `aria-label="Question 2 of 5"`.

### 13.12 Toast
Bottom-centred above the tab bar (16 px gap), max width 420, `--ink` background, white 15/22 text, radius `--r-md`, `--e-1`, padding 12 16, optional action as a text button (white, underlined, 700, 44 px hit area) at the right. Dark theme: background `#ECEFF2`, text `#0F1215`. `role="status"`. One at a time; a new one replaces the old.

### 13.13 Banner
Full-width strip under the page header (not floating). Offline: `--sunken` bg, `WifiOff` 16 `--ink-2`, text 14 `--ink-2`. Error: `--danger-tint` bg, `--danger` icon, `--ink` text, trailing "Try again" quiet button. Demo strip: `--ink` bg (dark: `#2C333B`), white 13/18 600 text, height 32, actions as underlined white text; fixed at top below the safe area; pushes content down.

### 13.14 Empty state
Left-aligned in content (not centred in the viewport): 48 px `--sunken` square with 24 px icon, 12 px gap, title `--p-h3`, one line `--p-body` `--ink-2`, optional one secondary button. Never an illustration, never a joke.

### 13.15 Skeleton
Blocks in `--sunken` with the exact size and radius of the real content (text lines 12 px tall at 60–90% width, stat values, monogram circles). Static, no shimmer. Shown only if loading exceeds 150 ms (avoid flashes); `aria-busy="true"` on the region with a visually hidden "Loading".

### 13.16 Monogram
Circle 40 (parent rows), 32 (request card), 56 (child header, child detail). Fill = avatar colour, letter = first letter of nickname uppercased, white, 700, 45% of diameter. `aria-hidden` (the name is always next to it).

### 13.17 The time jar
The signature component. SVG, scales by width; aspect 4:5.
- Geometry at 160 × 200: lid rect `x=28 y=0 w=104 h=18 rx=5` fill `--ink`; body rounded rect `x=8 y=26 w=144 h=170 rx=28`, interior `--surface`, stroke 3 px `--ink`. Fill rect clipped to the body, height = level × 170 from the bottom, `--jar`; a 2 px `--jar-edge` line on the fill's top edge. Scale marks: short 10 px lines on the right inside wall at every 10 minutes of the cap, stroke 1.5 px `--line-strong`.
- Level = `min(balance, cap) / cap` where cap = daily earning cap. If balance > cap: fill to 100% and show an overflow tag above the lid: chip "minutes" style "+{balance − cap} min extra".
- Empty jar: no fill, scale marks only, body stroke stays `--ink`.
- Readout (beside on Home, below on Results): number `--k-jar` tabular + "minutes" `--k-body` 700 `--ink-2`. Under 1 minute shows seconds "0:42".
- Sizes: Home 120 × 150 (tablet 160 × 200), Results 160 × 200, Today compact 40 × 50 (lid 4 px, stroke 2 px, no scale marks), logo 24.
- Accessibility: `role="img"`, `aria-label="{n} minutes in the jar"` (plus "out of {cap} for today" on Home).
- **Jar chip** (top bar in Play/video/games): height 40, `--surface`, `--b-2`, radius `--r-md`, 20 px jar glyph at the current level + countdown `--k-clock` mono "24:00". At ≤ 60 s: border 2 px `--jar-edge`, text `--jar-ink`, label announced once via a polite live region "1 minute left". `aria-label="24 minutes left"` updated each minute (not each second).

### 13.18 Answer choice
- Stack layout: full-width buttons, height 64 (band 1: 72), padding 0 20, `--surface`, `--b-choice`, radius `--r-lg`, text `--k-choice` left-aligned. Grid layout (all choices ≤ 6 characters, e.g. numbers): 2 × 2, height 88, text 30/36 800 centred.
- Shape choices (logic): 2 × 2 grid, 88 × 88 cells with the SVG shape 48 px, `aria-label` = shape name.
- States: default; hover (desktop) `--sunken`; focus-visible 2 px `--primary` border + outline; pressed scale 0.98; **right** (2 px `--success` border, `--success-tint` bg, trailing 24 px circle `--success` with white `Check`); **wrong-picked** (2 px `--danger`, `--danger-tint`, trailing circle `--danger` with white `X`); **wrong-other** (after answering, the unpicked wrong choices fade to opacity 0.5); disabled after answering (`aria-disabled`).
- Markup: a `role="group"` with `aria-labelledby` the prompt; each choice is a `<button>`. After answering, the picked button gets `aria-describedby` → feedback region.

### 13.19 Quiz feedback bar
Fixed to the bottom of the practice screen, full width, padding 16 20 + safe area, top border 2 px (`--success` or `--danger`), background `--success-tint` / `--danger-tint`. Row: 32 px circle (success/danger fill, white glyph) + headline 20/26 800 `--ink`. Below: explanation `--k-body` `--ink` (wrong only; right answers show nothing more). Then the Next button (primary L, full width; last question: "See my score"). Region is `role="status"` `aria-live="polite"`; Next receives focus. Content above must keep `padding-bottom` equal to the bar's height so nothing is hidden.

### 13.20 Parent child panel (Today)
Panel: `--surface`, `--b-1`, radius `--r-lg`, padding 16 (desktop 20).
1. Header row (link to `#child/{id}`, min 48 px): monogram 40, name `--p-h3`, status line below `--p-small` `--ink-2` with an 8 px dot (`--success` playing/online, `--primary` practising, `--line-strong` offline/no device); trailing `ChevronRight`.
2. Jar row (16 px top margin): compact jar 40 × 50 + "24 min" `--p-stat-lg` tabular + "in the jar" `--p-small` `--ink-2`; right-aligned schedule line `--p-small` `--ink-2` ("Play until 7:30 pm" / "Bedtime 8:00 pm" stacked) or the paused chip ("Paused until 8:15 pm", neutral chip with `Pause` 16).
3. Stats row (16 px top, `--b-1` top border, 12 px padding): Earned "40 / 60 min" with a 6 px earned-of-cap bar under it · Played "36 min" · Practice "3 sets · 87%". On phone the three stats are equal columns; labels may wrap, values never.
4. Recent (only if any): 3 compact activity rows (time 13/18 tabular `--ink-3` in a 64 px column, sentence 14/20). Trailing quiet link "All activity".
5. Actions (12 px top): two secondary M buttons side by side, equal width: "+10 min" (`Plus`) and "Pause" (`Pause`) / "Resume" (`Play`).
Live updates replace values in place (no re-render flash); a changed number gets a 600 ms `--primary-tint` background fade once (skipped with reduced motion).

### 13.21 Request approval card
Panel: `--jar-tint` background, 1 px `--jar-edge` border, radius `--r-lg`, padding 16.
- Row 1: monogram 32 + title `--p-h3` "Maya asks for 10 more minutes".
- Row 2: reason in quotes `--p-body` `--ink` ("“To finish my video”").
- Row 3: context `--p-small` `--ink-2` ("Played 45 min today · Earned 60 of 60 · 3 sets").
- Row 4: `Clock` 16 + "Expires in 8 min" `--p-small` `--ink-2`, tabular, updates every 30 s.
- Buttons (12 px top, gap 8): "No" (secondary), "Give 5 min" (secondary), "Give 10 min" (primary), widths 1 : 1 : 1.3; when requested = 5: "No" and "Give 5 min" (primary) at 1 : 1.3. On desktop buttons sit right-aligned at natural width.
- After a tap: buttons become busy, then the card collapses to a single row "Gave Maya 10 minutes." with `Check` (`--success`) for 4 s, then removes itself (height collapse `--d-base`).
- `role="region"` with `aria-label="Request from Maya"`; new cards announce via the toast (live region), not by stealing focus.

### 13.22 Activity row
Row min 52: time column 64 px (`--p-small` tabular `--ink-3`, right-aligned, 12 px gap), icon 20 in `--ink-2` (subject colour for practice, `--jar-ink` for bonus/decision with minutes, `--ink-2` otherwise), text block: sentence `--p-body` + meta `--p-small` `--ink-2`. Practice rows have a trailing `ChevronDown` and expand to a nested list of questions: each line "52 − 17 = ?" `--p-small`, then "Answered 45 · Correct 35" with a 16 px `X` `--danger` or `Check` `--success`. Expanded state `aria-expanded`.

### 13.23 Day chart (weekly)
SVG, full width, height 160. 7 groups Mon–Sun, each with two bars 12 px wide, 4 px apart: earned (`--primary`) and played (`--ink-2`). Y axis: 0 and max rounded up to 30 min, gridlines 1 px `--line`, labels 12/16 `--ink-3` tabular. Day labels below ("M", "T"… with full names in `aria-label`). Today's label in `--ink` 700. Legend above as text with 10 px squares: "Earned" "Played". Tap/hover a day shows a small tooltip panel (`--surface`, `--e-1`) with exact values. A "Show as table" quiet toggle renders the same data as a table; the chart has `role="img"` + a summary `aria-label`.

### 13.24 Streak row (child)
7 circles 32 px (band 1: 36), gap 8, labels M T W T F S S under them (13/18 600 `--ink-3`). Passed day: `--success` fill, white `Check` 16. Today not yet passed: 2 px `--primary` ring. Future day: 1 px `--line-strong` ring. Past school day missed: `--sunken` fill. Past non-school day without practice: 1 px `--line` dashed ring. Text to the right or above: "4 days in a row" `--k-row`. `role="img"` `aria-label="4 days in a row. This week: Monday done, Tuesday done, …"`.

### 13.25 Tab bars
- Parent (phone/tablet): 56 px + safe area, `--surface`, top `--b-1`. Items equal width: icon 24 + label 12/16 600; active `--primary` icon and label, inactive `--ink-3`. Badge on Today: 18 px `--danger` circle with white 11/16 700 count, `aria-label="Today, 1 request waiting"`.
- Child: 64 px + safe area, two items, icon 28 + label `--k-chip`. Play item label shows minutes: "Play · 24 min" (jar-ink when > 0). Active item has a 3 px `--primary` bar on top of the item (not a pill).

### 13.26 PIN pad (grown-up, child app)
Title, 4 dots (16 px, filled `--ink` / empty 2 px `--line-strong`), 3 × 4 keypad of 72 × 72 keys (secondary style, digits 28/34 600 mono), delete key with `Delete` icon. Wrong PIN: dots shake (reduced motion: no shake), message "Wrong PIN." After 5 wrong: keypad disabled 60 s with countdown.

### 13.27 Code display (parent, linking)
Mono 36/44 600, letter-spacing 0.18em, split into two groups of 4 ("K7MP 2QXR") for reading aloud, `--surface` panel with `--b-1`. Below: countdown "Expires in 14:32" tabular `--ink-2` and secondary S "New code". `aria-label` spells the code ("K 7 M P 2 Q X R").

---

## 14. Parent screens

Phone layouts at 390 × 844 unless noted. "Header" = the in-content page header: title `--p-title` at `max(20px, safe-top)` from the top, optional trailing element on the same baseline.

### 14.1 Landing (`/`)
- Top bar 64 px: wordmark (24 px glyph) left; right: quiet link "Sign in" → `/parent/#signin`.
- Hero (phone stacked, desktop two columns 6/6, max 1120): h1 `--p-display` "Screen time that's earned, not argued about." Sub `--p-body` 18/28 `--ink-2`, max 34ch: "Kids add minutes to a jar with short practice in math, words, reading and logic. You set the rules and answer requests from your phone." Buttons: primary L "Set up as a parent" → `/parent/#signup`; secondary L "Open on my child's device" → `/kid/`. Quiet: "Try the demo, no sign-up" → `/parent/?demo=1`.
- Product composition (right column / below on phone): a real request card component (Maya, 10 min) above a jar at 24 of 60 with its readout, on `--bg`, with a 13 px `--ink-3` caption "Example".
- "How it works" (3 columns desktop, stacked phone; separated by top `--b-1`, no panels): numbered `--p-h3` titles "1  Practice adds minutes" / "2  Play spends them" / "3  You stay in charge", each with one sentence: "A 5-question set adds 10 minutes, up to a daily limit you choose." / "Videos you pick and two puzzle games run only while there's time in the jar." / "Play hours, bedtime, one-tap requests and a pause button, all from your phone."
- Footer: "No ads, no tracking. Children are a nickname and a colour." + link "Privacy".

### 14.2 Auth (`#signin`, `#signup`)
Centred column max 400, wordmark on top, h1 `--p-title` "Sign in to Minute Jar" / "Create your account". Fields: (sign up) Your name "What your kids will see, like Alex or Mom", Email, Password (with show/hide icon button). Primary L full width. Quiet "Email me a sign-in link instead". Switch line "New here? Create an account" / "Have an account? Sign in". Paste and password managers allowed (`autocomplete` set).

### 14.3 Onboarding
Shared frame: column max 480 centred; top row: Back icon button (steps 2–3) + "Step 2 of 3" `--p-label` + 3 segments (progress segments component, current = primary). Primary L button sticky at the bottom (with safe area), full width on phone.
- **Step 1**: h1 "Who's going to use Minute Jar?" help line. Field "First name or nickname" (autofocus). "Grade" segmented with 6 segments K 1 2 3 4 5 (exception to the 4-segment rule; 52 px each, fits 390). Under it `--p-small` `--ink-2`: "Questions will be at the K–1 level. You can change this later." "Colour": 6 monogram swatches 44 px showing the typed initial, `role="radiogroup"`. Button "Continue".
- **Step 2**: h1 "Set the deal for Maya". Radio list (list rows with a trailing radio, not cards): "Light" "5 min per set · up to 30 min a day"; "Standard" + neutral chip "Recommended" "10 min per set · up to 60 min a day" (selected); "Generous" "15 min per set · up to 90 min a day". Under: section label "Play hours and bedtime", switch row "Turn on play hours" (on), the schedule summary sentence (§3.2) in `--p-body`, quiet "Edit times" that expands the same controls as Rules §14.6 inline. Time zone line `--p-small` with quiet "Change" (opens a sheet with a searchable list of `Intl.supportedValuesOf('timeZone')`). Button "Continue".
- **Step 3**: h1 "Link Maya's device". Segmented "iPhone or iPad" / "Android". Numbered steps (§PRODUCT 7) in `--p-body` with the URL in a mono copyable row (`Copy` icon button) and a 120 px QR code beside it on ≥ 768 (below on phone). Code display component. When linked: the code area is replaced by a success row (`Check` circle `--success`, "Linked: Maya's iPad. You're all set.") and the button changes from disabled "Waiting for the device…" to primary "Go to Today". Quiet "I'll do this later".

### 14.4 Today (`#today`)
- Header: "Today" + trailing date `--p-small` `--ink-2` ("Wed, Dec 2") and, when realtime is down, "Updated 4:12 pm" with a `RotateCw` icon button.
- If requests: label "Waiting for you" then request cards (gap 12).
- Child panels (gap 16).
- First-day hint (until the first request ever): one `--p-small` `--ink-2` line under the last panel: "When Maya asks for more time, it shows up here."
- Desktop: two-column panel grid per §12.2.
- Pull-to-refresh is not implemented (native gesture conflicts); the refresh button covers it.

### 14.5 Child detail (`#child/{id}`)
- Header: back "Today" (ChevronLeft + label, quiet) above; then monogram 56 + name `--p-title` + line "Grade 3 level · Playing now" `--p-small`.
- Jar row as in the panel, plus actions "+10 min" / "Pause".
- Section "This week": 3 stats (Sets "12 of 14 passed", Accuracy "87%", Played "1 h 55 min") + quiet "See the week".
- Section "Subjects": 4 list rows: subject icon square 40, name, sub "Last 4 weeks", trailing: a 64 × 24 sparkline (4 points, 2 px subject colour line, last point 4 px dot) and the latest % `--p-body-strong` tabular. Subjects with no data show "—".
- Section "Skills": list of skills (≥ 4 answers in 28 days), weakest first, each row "Subtracting with regrouping" + trailing "4 of 9" tabular + a 64 px bar (`--primary` fill on `--sunken`). Show 5, quiet "Show all".
- Section "Settings for Maya": list rows with icons: Rules and schedule (`SlidersHorizontal`, sub "10 min per set · 60 min a day · play 3:00–7:30 pm"), Word list (`ListChecks`, sub "10 words" / "Not set"), Videos (`Clapperboard`, "12 videos"), Devices (`TabletSmartphone`, "Maya's iPad · active 4 min ago"), Classes (`School`, "Room 4" / "Not in a class").
- Bottom: danger-quiet "Remove Maya" → confirm sheet with a text field "Type Maya to confirm".

### 14.6 Rules and schedule (`#child/{id}/rules`)
- Header: back "Maya", title "Rules and schedule".
- Group "Earning" (section label + list rows inside one panel): "Minutes per set" stepper (1–60, step 1, long-press accelerates to 5); "Daily limit" stepper (5–300, step 5, unit "min a day"); "Questions per set" segmented 3 / 5 / 8 / 10; "Pass mark" stepper "4 of 5 right" (max = questions).
- Group "Level": segmented "K–1" / "2–3" / "4–5" with help "Changes which questions Maya gets."
- Group "Subjects": 4 switch rows with subject icons (the last enabled one is disabled with help "At least one subject stays on").
- Group "Play hours": switch "Play hours" + when on: "School days" chip row M T W T F S S (selectable chips, 44 px), "School days" row: two time inputs "3:00 pm" – "7:30 pm"; "Other days" row: same.
- Group "Bedtime": "School nights" time, "Other nights" time, "Everything back on" (wake) time.
- Preview sentence (`--p-body`, `--ink-2`) under the groups, updating live (§P5.5).
- Sticky save bar when dirty: `--surface`, top `--b-1`, `--e-1`, safe area; left text "Unsaved changes" `--p-small`; right "Discard" (quiet) + "Save changes" (primary M). Validation errors appear inline at the offending row and the bar's Save is disabled with `aria-describedby` pointing at the first error.

### 14.7 Requests (`#requests`)
Header "Requests". Pending cards first (same component). Then label "Last 30 days" and list rows: monogram 32, title "Maya · 10 min · To finish my video", meta "Yesterday 6:41 pm", trailing chip: success "Gave 10 min" / neutral "Said no" / neutral "Expired" / neutral "Cancelled". Empty: empty state with `Hand` icon.

### 14.8 Activity (`#activity/{c}/{d}`)
- Header "Activity".
- Child switcher: segmented "All" + each child (scrolling chip row if > 3 children).
- Day row (48 px): `ChevronLeft` icon button, centred "Today · Wed, Dec 2" `--p-h3` (other days "Tuesday · Dec 1"), `ChevronRight` (disabled on today, `aria-disabled`).
- Summary line `--p-small` `--ink-2`: "3 sets · 36 min played · 1 request" (for All: per-child lines "Maya: …", "Theo: …").
- List of activity rows, newest first. In "All", each row's sentence starts with the child's name in `--p-body-strong` ("Maya finished Math · 4 of 5 right").
- Sentence formats: practice "Finished Math · 4 of 5 right" + meta "+10 min" or "No minutes · daily cap reached" / "Didn't pass · no minutes" / "Offline · practice only"; lesson "Finished “Plants and light” (Room 4) · 3 of 4 right"; play video "Watched “How Volcanoes Work”" + meta "4:15–4:31 pm · 16 min"; game "Played Pairs" + "6 min"; bonus "You added 10 minutes" (other parent: "Sam added 10 minutes"); request "Asked for 10 more minutes" + "“To finish my video”"; decision "You gave 10 minutes" / "You said no"; pause "You paused play until 8:15 pm" / "… until you turn it back on"; resume "You resumed play"; pause ended "Pause ended"; rules "You changed the rules" + meta listing changes "Daily limit 60 → 45 min · Bedtime 8:00 → 7:45 pm"; words "You updated the word list · 12 words"; device "Linked Maya's iPad" / "Unlinked Family iPhone".

### 14.9 Weekly summary (`#week/{c}/{w}`)
- Header "Week". Child segmented control. Week row like the day row: "Nov 30 – Dec 6" (current: "This week · Nov 30 – Dec 6").
- Stats grid 2 × 2 on phone, 4 × 1 on ≥ 768: "Practice sets" value "12 of 14" sub "passed"; "Accuracy" "87%" sub "61 of 70 right"; "Earned" "2 h" sub "+20 min given"; "Played" "1 h 55 min". Under each, a delta line `--p-small` `--ink-2` when last week has data: "3 more than last week" / "Same as last week" / "8 min less than last week". No arrows, no red/green.
- Day chart (§13.23).
- "By subject": table (real `<table>`): Subject | Sets | Accuracy, rows with subject icon 20, tabular numbers, accuracy also as an 80 px bar.
- "Worth practising": up to 3 rows: skill name + "4 of 9 right" + one `--p-small` hint line from `SKILL_HINTS` (e.g. "Try it with real objects: 52 − 17 is easier with 5 tens and 2 ones."), or the not-enough-data line.
- "Most watched": up to 3 rows with 64 × 36 thumbnails, title, minutes.
- "Requests": one line "Asked 4 times · you gave time 3 times · said no once".
- "Streak": "6 days in a row at the end of the week".

### 14.10 Devices and linking (`#child/{id}/devices`)
- Header: back "Maya", title "Devices".
- List rows: `TabletSmartphone` icon, label "Maya's iPad", meta "Active 4 min ago · Linked Nov 21"; trailing secondary S "Unlink".
- Primary M "Link a device" → sheet: title "Link a device for Maya", the onboarding step-3 content (segmented platform, steps, URL + QR, code display, live linked confirmation).
- Collapsible section "Lock it down" (`ChevronDown` row): iPhone/iPad text: "1. Open Settings → Accessibility → Guided Access and turn it on. Set a passcode your child doesn't know. 2. Open Minute Jar, triple-click the side (or top) button, tap Start. 3. To end it, triple-click and enter the passcode." Android: "1. Settings → Security → App pinning, turn it on. 2. Open Minute Jar, open Recent apps, tap the app icon, tap Pin."

### 14.11 Videos picker (`#child/{id}/videos`)
- Header: back "Maya", title "Videos", trailing `--p-small` "12 of 60".
- Paste row: text input "Paste a YouTube link" + secondary M "Add". Adding shows the new item at the top of "Added" with a 600 ms highlight.
- Segmented "Library" / "Added (12)".
- Library: grouped by category (section headers), each a grid: phone 2 columns, tablet 3, desktop 4; card = thumbnail 16:9 radius `--r-md` + title 15/20 700 (2 lines clamp) + meta "6 min · K–1, 2–3". Selected state: 2 px `--primary` outline around the thumbnail + a 28 px `--primary` circle with white `Check` at top-right; unselected shows a 28 px `--surface` circle with `--b-2` and `Plus`. The whole card toggles; `aria-pressed`. Toggle "Show all levels" (switch row) above the grid.
- Added: list rows with 96 × 54 thumbnail, title, trailing `Trash2` icon button (removal shows Undo toast).

### 14.12 Word list (`#child/{id}/words`)
Header: back "Maya", title "Word list". Help line (§3.2). Textarea (one word per line or commas). Below it, the parsed words as neutral chips with a count "10 of 30"; invalid words listed in a danger line. Primary M "Save list", quiet danger "Clear list".

### 14.13 Family (`#family`) and Settings (`#settings`)
- Family: header "Family", trailing secondary S "Add a child". List rows per child (monogram 40, name, sub "Grade 3 level · Maya's iPad"). Section "Family settings": rows "Your name" (value "Alex", edit sheet), "Time zone" (value), "Settings" → `#settings`.
- Settings: rows: Email (value), Change password, Appearance (System / Light / Dark segmented), Show teaching tools (switch), Privacy (→ privacy summary), Sign out (quiet), Delete my account (danger-quiet → typed confirm sheet).

### 14.14 Teaching: classes (`#classes`, `#classes/{id}`, `#classes/{id}/add`)
- Classes: header "Classes", trailing secondary S "New class". List rows: `School` icon, class name, meta "Code K7MP 2QXR · 18 children". Empty state with `School`.
- New class sheet: field "Class name" (placeholder "Room 4"), primary "Create class" → sheet content switches to the code display + "Copy code" secondary + line "Parents enter this code on their child's page in Minute Jar."
- Class page: header back "Classes", title = class name; code display row (code + Copy); section "Lessons" list rows (title, meta "4 questions · added Dec 1", trailing quiet danger "Remove"); primary M "Add a lesson"; section "Children" list (monogram 32 + nickname; no other data); empty roster line "No children yet. Share the code with parents."
- Add a lesson: header back "{class}", title "Add a lesson". Fields: Title (≤ 60), Reading text (textarea, ≤ 5000, counter), "Questions" segmented 3 / 5 / 8 / 10, secondary M "Make questions". Review list: each question in a bordered block (`--b-1`, `--r-lg`, padding 16): prompt textarea (2 rows), 2–4 choice inputs each with a radio "Correct" on the left (`role="radio"`, label "Mark as correct answer"), "Add choice" quiet (max 4), `Trash2` icon button "Delete question". If the generator makes fewer than requested: line "Made 3 questions from this text. Longer text with full sentences gives more." Sticky bar: primary "Publish to Room 4" (disabled until title + ≥ 1 valid question), validation listed above it.

---

## 15. Child screens

Phone layouts at 390 × 844; tablet adaptations as noted. The child app uses `--bg` as the page colour, the child type scale and 56 px targets.

### 15.1 Install first (iOS Safari, not standalone)
Centred column max 420. Wordmark 32 px glyph. h1 "Add Minute Jar to the Home Screen" `--k-title`. Three numbered rows (`--k-body`), each with the relevant lucide icon (`Share`, `SquarePlus`, `AppWindow` or nearest) at 24 px: "Tap the Share button at the bottom of Safari." / "Tap Add to Home Screen, then Add." / "Open Minute Jar from your Home Screen." Note `--k-small` `--ink-2`: "This keeps your link safe. Safari forgets it." Quiet "Continue in Safari".

### 15.2 Link
Centred column max 420, top third. Jar logo 48. h1 "Link this device". Help (§3.3). Code input. Status line (`role="status"`). Primary L "Link this device" (enabled at 8 characters; auto-submits). Quiet "Try the demo" (only when a backend is configured). Errors per K1.3 under the field.

### 15.3 Set PIN
Title "Grown-up: choose a 4-digit PIN", PIN pad, then "Type the PIN again". Help line.

### 15.4 Home (Learn tab)
- Top row (56 px, safe-top padded): "Hi, Maya" `--k-title`; trailing grown-up icon button (`Settings` 24 `--ink-3`, `aria-label="Grown-up settings, press and hold"`). Holding shows a 1.5 s ring progress around the icon (2 px `--primary` stroke) then opens the PIN pad.
- Jar block (24 px top): jar 120 × 150 left; right of it, vertically centred: number `--k-jar` "24", "minutes" `--k-body` 700 `--ink-2`, then 12 px, "Earned 20 of 60 today" `--k-small` `--ink-2` and the 8 px earned bar (`--jar` fill). If cap reached, the cap line (§3.3) replaces the earned line.
- Streak (24 px top): "4 days in a row" `--k-row` + streak row.
- "Practice" `--k-h2` (32 px top). List rows (72 px) on `--bg` with dividers: subject square 48 (`--r-md`, subject tint, subject icon 28 in subject colour), title `--k-row` ("Math"), sub `--k-small` "5 questions · about 3 min" (word list active: Words sub "5 questions · 3 from your word list"); trailing reward chip ("+10 min" minutes variant, or neutral "Cap reached") and `ChevronRight`.
- "From your teacher" `--k-h2` (if lessons): rows with `School` square (neutral tint), title = lesson title, sub "Ms. Rivera · 4 questions".
- First-run intro card (once): panel `--surface` `--b-1` `--r-lg` above Practice, three lines with jar-glyph/`Play`/`Users` icons, quiet "Got it".
- Offline banner at the very top when offline.
- Tablet: left column jar 160 × 200 + earned + streak; right column Practice + lessons.

### 15.5 Practice
- Top bar 56: close icon button (`X`, `aria-label="Leave this set"`), segments (flex 1, 12 px side gaps), count "2/5" `--k-chip` tabular.
- Subject line (16 px below): subject icon 20 + "Math" `--k-chip` in subject colour; lessons: "Plants and light".
- Passage (reading/lesson first screen): `--k-passage` on `--surface` panel `--b-1` `--r-lg` padding 20, with "Read to me" quiet button (`Volume2`). Reading questions show the passage collapsed to its first line with "Show the story" expander above the prompt on phone; on tablet the passage stays visible in a left column.
- Visual (if any): centred, 16 px top/bottom.
- Prompt: `--k-prompt`, left-aligned, max 28ch per line on tablet. "Read to me" quiet button under it (band 1 always; others on reading prompts).
- Choices (24 px below the prompt): stack or grid per §13.18.
- After a tap: choice state + sound + feedback bar (§13.19). Next → next question with the content fading in over `--d-fast`; the page scrolls to top.
- Hardware keyboard: 1–4 select choices, Enter = Next.

### 15.6 Results
Centred column max 440, top padded 32.
- Subject line, then the score `--k-title` 34/40 "4 of 5 right", then the outcome line `--k-body` (§3.4).
- Jar 160 × 200 centred, filling from the old level to the new over `--d-jar` with `tick` sounds; readout under it "24 → 34 minutes" during the fill, then "34 minutes". No fill if nothing was added (the jar shows its level without animation).
- Streak row (if this set extended the streak, today's dot fills with the `--d-base` animation).
- Buttons stacked, full width: primary L "Go play" (when play is allowed and jar > 0) else "Do another set"; secondary L the other ("Do another set" / "Back to practice").
- Quiet "See my answers" expands a list of the questions: prompt, "You picked 45" and "Answer 35", with `Check`/`X`.

### 15.7 Play hub (Play tab)
- Top row: "Play" `--k-title`, trailing jar chip (20 px glyph + "24:00").
- State panel (only when blocked; §3.4 copy): `--surface` `--b-1` `--r-lg` padding 20: 32 px state icon (`Lock`, `Pause`, `Clock`, `Moon`), title `--k-h2`, line `--k-body` `--ink-2`, primary L "Practice", and for empty/cap: secondary L "Ask for more time" when allowed.
- "Videos" `--k-h2`: grid of video tiles (phone 2 columns, gap 12): 16:9 thumbnail `--r-md`, a 36 px `--surface` circle with `CirclePlay` 20 at the bottom-left over the image, title `--k-small` 700 2-line clamp below. Blocked: tiles at opacity 0.5 with a 24 px `Lock` circle replacing the play circle; tapping shows the state panel's title as a toast.
- "Games" `--k-h2`: two list rows (88 px): square 56 (`--logic-tint` with `LayoutGrid` / `Grid3x3` 28 in `--logic`), title "Pairs" / "Toggle", sub "Find all 8 pairs · best 14 moves" / "Turn every square off · level 7".
- Quiet "Ask for more time" (`Hand`) at the bottom when allowed and the jar < 5 min but not empty.

### 15.8 Video player
- Top bar 56: back icon button, title `--k-row` 1-line truncate, jar chip.
- Before tap (lite facade): the 16:9 thumbnail full width (phone edge-to-edge, tablet `--r-lg`, max 960) with a 72 px `--surface` circle `CirclePlay` 36 centred; `<button aria-label="Play {title}">`. On tap: load the IFrame API, replace with the player (`youtube-nocookie.com`, `playsinline=1`, `rel=0`, `fs=0`, `modestbranding=1`, `iv_load_policy=3`), autoplay after the tap.
- Below: "More videos" row list (thumbnail 96 × 54 + title), tapping switches the video without leaving the screen.
- Problem states replace the facade with an empty-state block (§3.5 copy).
- Time's up: bottom sheet (§3.4), not dismissible by scrim; the video is paused under the scrim.

### 15.9 Pairs
- Top bar: back, "Pairs", jar chip.
- Line `--k-small` `--ink-2`: "Moves 12 · Best 14".
- Grid centred, max 420 wide (tablet 560): 4 × 4 (band 1: 3 × 4), gap 10, square cards `--r-lg`. Back face: `--surface` with `--b-choice` and a small jar glyph 20 `--line-strong`. Front: subject tint background with a lucide glyph 32 in the subject colour (pairs use 8 distinct glyph+colour combos: `Star` math, `Leaf` words, `Moon` reading, `Triangle` logic, `Sun` reading, `Square` math, `Circle` words, `Hexagon` logic). Matched: front stays with opacity 0.6 and `aria-disabled`. Cards are buttons with `aria-label` "Card 5, face down" / "Card 5, blue star".
- Win: inline panel under the grid: "All pairs in 14 moves." (+ "New best." when it is), primary L "Play again".

### 15.10 Toggle
- Top bar: back, "Toggle", jar chip. Line: "Level 7 · Turn every square off".
- Board centred, square, max 360 (tablet 480), N × N cells gap 6, `--r-md`. On cell: `--jar` fill with 2 px `--jar-edge` border; off cell: `--surface` with `--b-choice`. Each cell is a button `aria-pressed` ("Row 2, column 3, on").
- Below: secondary M "Restart", quiet "Skip level" (after 3 restarts). Solved: panel "Level 7 done in 9 taps." primary L "Next level".

### 15.11 Ask for more time
- Bottom sheet (§13.7). Title "Ask Alex for more time". Label "How many minutes?" + segmented 5 / 10 / 15 (52 px). Label "Why?" + reason chips (selectable, stacked full width on phone, 52 px each). Primary L "Send to Alex" (disabled until a reason is picked).
- Waiting (replaces sheet content, sheet stays open, can be closed; reopening from Play hub shows it again): compact jar 64 × 80 at current level, "Waiting for Alex." `--k-h2`, "Sent at 4:12 pm." `--k-body`, help line, secondary L "Cancel request". In demo: the demo tip line.
- Approved: the sheet shows the jar filling + bell + "Alex gave you 10 minutes." and primary L "Keep playing" (returns to where the child was).
- Denied / expired / limit: title + line (§3.4), primary L "Practice", secondary "Close".

### 15.12 Locked states
- Paused / before / after / empty: the state panel in the Play hub (§15.7); Home shows a single neutral line under the jar ("Play is paused until 8:15 pm" with `Pause` 16) so the child isn't surprised.
- If a block starts while a video or game is open: the video pauses, the game freezes, and the matching sheet appears ("Play is paused" / "Play is done for today") with primary "Back to practice".

### 15.13 Bedtime
Full screen, `--night` background, both tabs hidden. Centre: `Moon` 40 in `--jar`, 24 px gap, "It's bedtime" `--k-title` 32/38 in `--night-ink`, "Minute Jar opens again at 7:00 am." `--k-body` `--night-ink-2`, and the current time "8:12 pm" mono 18 `--night-ink-2`. Grown-up hold button top-right in `--night-ink-2`. Focus ring on this screen is 2 px `#FFFFFF`. No sound on entering bedtime.

### 15.14 Offline
Banner (§13.13) on Home and Play; practice notice line in the set; video tiles show a `WifiOff` circle instead of play, tap → toast "Videos need the internet."; Ask button disabled with the offline line. Games work.

### 15.15 Grown-up sheet (after PIN)
Bottom sheet titled "This device": rows: "Linked to Alex's family · Maya" (read-only), "Sounds" switch, "How to lock this device" (expands the Guided Access steps), "Unlink this device" (danger-quiet → confirm "Unlink this device? You'll need a new code to link it again."). Footer `--k-small` `--ink-3`: app version.

---

## 16. Accessibility rules (WCAG 2.2 AA, both apps)

1. **Contrast**: only the token pairs in §5.3 may carry text or meaningful graphics; the contrast unit test enforces them. No text on images; video titles sit under thumbnails, never over them.
2. **Focus**: every interactive element shows a 2 px `--primary` outline with 2 px offset on `:focus-visible` (white on the bedtime screen). Never `outline: none` without this replacement. Sticky bars and the tab bar must not cover the focused element: set `scroll-padding-bottom` to their height (2.4.11).
3. **Order and keyboard**: DOM order = visual order. Everything works with a keyboard: tab bars are links, segmented controls are radio groups with arrow keys, sheets trap focus and close on Escape, choices respond to 1–4, Enter = Next.
4. **Targets**: §12.5 (exceeds 2.5.8's 24 px minimum). No drag-only interactions.
5. **Names and roles**: icon buttons have `aria-label`; the jar has `role="img"` with minutes; progress has `role="progressbar"`; charts have a text summary and a table alternative; question visuals have descriptive `aria-label`s; shapes in choices are named ("blue circle").
6. **Math for screen readers**: the visible prompt uses − × ÷; an `aria-label` on the prompt spells operators ("52 minus 17 equals what?") via `spokenMath()` in `src/logic/bank/speech.ts`, also used for "Read to me".
7. **Live regions**: one polite region per app for toasts and answer feedback; the countdown chip is not live (announces only at 60 s and 0); new requests announce via toast; never move focus on realtime updates.
8. **Motion**: §9 reduced-motion rules; nothing flashes more than 3 times a second; no auto-playing media (videos start only on tap).
9. **Text**: supports 200% zoom and iOS Dynamic Type equivalents (all sizes in rem; layouts reflow to one column at 320 px CSS width without horizontal scroll except the video grid row); `lang="en"` on `<html>`; line-height ≥ 1.4 for body.
10. **Forms**: visible labels (no placeholder-only fields), errors in text next to the field and linked with `aria-describedby`, `autocomplete` on auth fields, paste allowed everywhere (codes too), password show/hide toggle (3.3.8 accessible authentication).
11. **Time limits**: the 10-minute request expiry is shown; the parent can always answer from Requests history before expiry; pairing codes can be regenerated with one tap (2.2.1 adjustable via "New code").
12. **Colour independence**: right/wrong use icon + colour + text; status dots always have text; chart series are labelled in the legend and tooltip.
13. **Audio**: every sound duplicates visible feedback; nothing depends on hearing.
14. **Testing**: run axe (`@axe-core/playwright`, devDependency) on every route in both apps in the E2E suite; zero serious/critical violations. Manually check VoiceOver on iPhone for: link, one practice set, results, ask for time, Today approval.

---

## 17. Slop checklist (fail a screen if any answer is "yes")

A critic reviews every screen at 390 × 844 and 1280 × 800. One "yes" fails the screen.

1. **Decoration**: is there any gradient, glassmorphism/backdrop blur, decorative blob, background pattern, mascot, emoji, or illustration that carries no information?
2. **Generic copy**: does any string use a superlative or pet name ("Awesome!", "Great job, superstar!", "Oops!"), marketing filler ("seamless", "unlock", "journey", "AI-powered"), Title Case buttons, ALL-CAPS labels or more than one exclamation mark?
3. **Vague numbers**: is any stat shown that isn't backed by real data, rounded into meaninglessness, or a 0 caused by missing data (instead of "—")? Is anything called a "score" or "level up" that the product doesn't define?
4. **Card soup**: are there more than two container styles on the screen, nested panels, every list item in its own rounded card, pills used as buttons, or shadows on in-page panels?
5. **Competing actions**: is there more than one primary (filled blue) button in the view, or is it unclear what the one main action is within 3 seconds?
6. **Off-token values**: does any colour, font size, radius, shadow, spacing or duration not come from the tokens (check computed styles against `tokens.css`)? Is any font other than Atkinson Hyperlegible Next/Mono rendered?
7. **Undesigned states**: does the screen lack a designed loading, empty, error or offline state (spinner-only, blank area, raw error message, "undefined", "null", "NaN", "Invalid Date")?
8. **Gratuitous motion**: does anything loop, shimmer, bounce, wiggle, parallax, rain confetti, or animate on route change; does reduced motion still show transforms?
9. **Accessibility misses**: any text pair not in §5.3, any target under 44 px (parent) / 56 px (child), any icon-only control without a label, any focus state missing, any information carried by colour alone?
10. **Babyish or cold**: would a 10-year-old be embarrassed to be seen using it (cartoonish shapes, bubbly fonts, primary-colour rainbow, sing-song copy), or would a 6-year-old fail to use it (text below 15 px, prompts without "Read to me" at K–1, targets packed together, jargon like "balance" or "session")?
