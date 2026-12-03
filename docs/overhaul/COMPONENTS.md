# Minute Jar components: how to use the shared kit

This is the working manual for `src/shared/ui/**`, `src/shared/icons.ts` and `src/shared/sound.ts`. The spec is `DESIGN.md`; its first section, **Design v2 (iOS-native)**, overrides anything older in either file. This file explains how to call what is built. To see every component in every state, run `npm run dev` and open **`/styleguide/`**. It has Parent/Child scale and System/Light/Dark switches.

## 1. Boot (both apps)

```ts
import '../shared/theme.css'                 // tokens + base + components, the only stylesheet you import
import { initUi } from '../shared/ui'
import { sound } from '../shared/sound'

initUi('parent')                             // or 'kid': sets <html data-app>, theme, click guard, toast region
sound.installUnlock()                        // kid app only: unlocks WebAudio on the first gesture (iOS)
```

Each `index.html` needs:

```html
<html lang="en" data-app="parent">           <!-- or "kid"; initUi sets it too, this avoids a flash -->
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f2f2f7">
```

- **Fonts.** No preload. Apple devices use the system font (SF Pro, SF Pro Rounded) and never download a font. Windows and Android fetch the self-hosted Inter (`public/fonts/InterVariable-*.woff2`, OFL) only when the system stack misses. Keep `font-src 'self'` in the CSP.
- **`theme-color`.** `initUi` keeps `<meta name="theme-color">` in sync with `--bg`.
- **Large titles.** `initUi` also installs the inline title bar: when the page's large title (`.page-header__title`, `h1.t-title` or `h1.k-title`) scrolls under the top edge, a translucent bar fades in with the same title. Nothing to call.

### Rules that keep you on-spec

- **No values of your own.** Never write a colour, font size, radius, shadow, duration or z-index in app CSS. Use the tokens (`var(--s-4)`, `var(--r-lg)`, `var(--d-fast)`, ...). If one is missing, add it to `DESIGN.md` and `src/shared/ui/tokens.css` together.
- **Type tokens are `font` shorthands.** Prefer the iOS ramp: `font: var(--ios-large-title | --ios-title1 | --ios-title2 | --ios-title3 | --ios-headline | --ios-body | --ios-callout | --ios-subheadline | --ios-footnote | --ios-caption)`. The old `--p-*` / `--k-*` names still work and map onto it. The shorthand resets `font-variant-numeric`, so add `font-variant-numeric: tabular-nums` after it for times and numbers. No extra letter-spacing.
- **No borders, no outlines.** Containers are white cells on the gray grouped background (`--surface` on `--bg`). Separators are `var(--b-1)` (a 0.5 px hairline). Never draw a 1-2 px frame around a card, button, chip or choice.
- **One accent.** `--primary` (indigo) means "you can act here". `--jar` amber means minutes and nothing else. Green and red only mean right/wrong. Shapes, dots and game cells use the `--play-*` content palette.
- **Per-app metrics switch on `<html data-app>`.** Targets, button font, row height, segmented height, chip height, tab bar height and bar thickness all change there, so the same component is 44 px in the parent app and 56 px in the child app.
- **Dark theme is parent only.** The kid app is always light, whatever the OS says.

## 2. How the helpers work

- **They return HTML strings.** Mount them with `innerHTML` or `html()` from `src/shared/dom.ts`.
- **Text is escaped for you.** Every text option is escaped (`esc`), and `attrs()` drops `on*` handlers and `javascript:` / `data:` URLs.
- **Some options take trusted markup.** These options are documented as trusted: `lead`, `trail`, `body`, `inner`, `meta`, `svg`, `trailing`. Pass them other helpers' output, never raw user text.
- **Behaviour is a separate `bindX(root, onChange)` call.** It returns an unbind function. Delegate other clicks with `data-*` attributes.
- **`aria-disabled="true"` and `aria-busy="true"` controls swallow clicks.** The `initUi` guard does this, so you do not need to check in handlers. They stay focusable so they can explain why.

| Import | From |
|---|---|
| all helpers below | `src/shared/ui` (barrel) or the individual module |
| icons | `src/shared/icons` |
| sound | `src/shared/sound` |
| `esc`, `html`, `find`, `toast` (compat), `onLongPress` | `src/shared/dom` |

## 3. Components

### Buttons (`button.ts`, DESIGN 13.1-13.2)

```ts
button({ label: 'Give 10 min', variant: 'primary', size: 'L', icon: Plus, block: 'phone' })
button({ label: 'Save changes', variant: 'primary', disabled: true, describedBy: 'rules-error' })
button({ label: 'Sign in', variant: 'quiet', href: '#signin', flush: true })
iconButton({ icon: X, label: 'Close' })                        // 44 px parent / 56 px child, label required
setBusy(el, true)                                              // spinner replaces icon, aria-busy, clicks ignored
setDisabled(el, true, 'why-id')
```

- **Variants (iOS button styles):** `primary` = filled indigo, `secondary` = tinted (indigo text on a 15 % indigo fill), `gray` = neutral fill with label text (Cancel, No), `quiet` = plain text, `danger` = filled red, `danger-quiet` = plain red. There is no outlined button.
- **Sizes:** `L` 50 (child 56), `M` 44 (child 52, default), `S` a 32 px capsule (child 40) with a full 44 px hit area.
- **Press:** buttons dim (opacity) instead of scaling. Disabled filled buttons turn gray with secondary text.
- **Width:** `block: true` is always full width; `'phone'` is full width under 768 px.
- **Layout classes:** `btn-row`, `btn-row--equal`, `btn-row--end`, and `btn-stack btn-stack--row` for confirm sheets (action on top on phone).
- **One primary per view.**

### Inputs (`forms.ts`, 13.3)

```ts
textField({ label: 'Email', type: 'email', autocomplete: 'email', help: '…', error: '…' })
textField({ label: 'Password', type: 'password', trailing: iconButton({ icon: Eye, label: 'Show password' }) })
selectField({ label: 'Time zone', value, options: [{ value, label }] })
timeField({ label: 'Play ends', value: '19:30' })              // native, step 300
codeField({ label: 'Code' }); bindCodeInput(input, 8, submit)  // uppercase, auto-submits once per full code
textareaField({ label: 'Reading text', maxlength: 5000 }); bindTextareaCounter(fieldEl)
stepper({ label: 'Daily limit', value: 60, min: 5, max: 300, step: 5, unit: 'min a day' })
bindStepper(stepperEl, (v) => …, 5)                            // 3rd arg = step while long-pressing
checkLine({ label: 'Standard', type: 'radio', name: 'preset', checked: true })
```

- **Errors are wired for you.** They set `aria-invalid` and `aria-describedby` (error first, then help). The error is a red footnote and the field gets a hairline red ring; nothing else turns red.
- **Nothing red before interaction.** Wrap a form with `bindDeferredErrors(formEl)`: errors stay hidden until that field loses focus or the form is submitted (`revealErrors(formEl)` shows them all, for a non-submit Save). Do not pass `error` for empty fields the person has not touched.
- **Fields are iOS filled fields:** gray fill, no border, 10 pt corners, accent focus ring.
- **Stepper:** value on the leading side, then one `[− | +]` pill (UIStepper). Put the stepper at the trailing edge of a row so every pill lines up; keep units short ("60 min").
- **Labels are always visible.** There are no placeholder-only fields.

### Selection (`controls.ts`, 13.4-13.6)

```ts
segmented({ label: 'Questions per set', value: '5', options: [{ value: '3', label: '3' }, …] })
chipChoices({ labelledBy: 'why-label', value: '', stack: true, options })    // single choice (reasons)
chipToggles({ label: 'School days', days: true, values: ['mon'], options })  // multi, 7-up grid
bindRadioGroup(groupEl, (value) => …)                          // segmented + chipChoices: click, arrows, Home/End
bindChipToggles(groupEl, (values) => …)
switchRow({ label: 'Play hours', checked: true, help?: '…', disabled? }); bindSwitch(rowEl, (on) => …)
```

`option.ariaLabel` names abbreviated segments, for example `K` becomes "Kindergarten".

- **Segmented:** UISegmentedControl (gray track, raised white thumb; `#636366` thumb in dark).
- **Switch:** UISwitch, 51 x 31, green when on.
- **Single-choice chips with `stack: true`** render as an iOS selection list (white cell, hairlines, trailing checkmark). Inline chips are gray capsules that turn indigo-tinted with a trailing check. School days are seven circles.

### Content (`list.ts`, `display.ts`, 13.8-13.11, 13.16, 13.24, 13.27)

```ts
list([listRow({ title: 'Maya', sub: 'Grade 3 level', lead: monogram('Maya', 'blue'), href: '#child/1' }), …])
listRow({ title: 'Math', sub: '5 questions · about 3 min',
          lead: iconSquare(Calculator, { subject: 'math', size: 48 }), trail: chip('+10 min', 'minutes'), href })
sectionHeader({ title: 'Practice', link: { label: 'All activity', href: '#activity' } })  // wrap in .section
sectionLabel('Waiting for you')                                // grouped-list header: 13 px secondary, aligned with cell text
sectionFooter('Changes reach the device within seconds.')      // grouped-list footer (help text under a group)
panel(inner, { tone: 'jar' | 'default', flush?, label? })      // a white cell; flush = rows inside; never nest panels
pageHeader('Today', 'Wed, Dec 2')                              // h1 is tabindex=-1, focus it on route change
chip('Gave 10 min', 'success')                                 // neutral | minutes | success | danger, optional icon
statusLine('Playing · How Volcanoes Work', 'online')           // online | practising | offline
monogram(name, avatarColor, 32 | 40 | 44 | 56)
stat({ label: 'Played', value: null })                         // null -> "—" + "No data", never a fake 0
stat({ label: 'Earned', value: '40 / 60 min' })                // splits into "40" + smaller "/ 60 min"; or pass unit
statRow([...]); `<div class="stat-grid">…</div>`               // 2x2 phone, 4x1 >= 768
progressBar({ value: 20, max: 60, label: 'Earned today', earned: true, valueText: '20 of 60 minutes' })
progressSegments(['right', 'wrong', 'current', 'upcoming', 'upcoming'], 3)
stepSegments(3, 2)                                             // onboarding
streakRow(4, ['done', 'done', 'today', 'future', …], band1?)   // Monday first
codeDisplay('K7MP2QXR', metaMarkup)                            // "K7MP 2QXR", spelled for screen readers
badge(1)                                                       // put the count in the parent's aria-label
```

- **Inset-grouped lists:** a `list()` standing on the page background is drawn as an inset-grouped container (white, 10 pt corners). Inside a `panel` it is just rows. Separators are hairlines inset to the text; `listRow()` wraps text and trail in `.list-row__main` so the separator starts at the text. Hand-built rows still work (separator from the leading edge). Rows that navigate get a small gray chevron. Parent rows are 44 pt min, child rows 56. Long `value`s truncate.
- **Icon squircles:** `iconSquare()` is a Settings-style squircle. Subjects are filled with a white glyph; neutral is gray. Parent list leads render at 30 pt.
- **Rows:** a row is a link (`href`) or a button (`action: true`) as a whole. Never put a switch or button in `trail` of an interactive row. For a switch row inside a list, use `<div class="list-row">${switchRow(…)}</div>`.
- **Stats never wrap.** Values are SF Rounded, tabular, `nowrap`; a stat row narrower than 380 px steps values down to 20 px. Keep each value short ("3 sets") and put the rest in `sub` ("87% right"). Stat rows have no column rules.
- **Utility classes:** `.page` (gutters, safe areas, max width), `.section`, `.stack`, `.row`, `.t-*` / `.k-*` type classes, `.ink-2`, `.ink-3`, `.tnum`, `.mono`, `.visually-hidden`, `.fade-in` (route content, `--d-fast`).
- **Top bars and action bars:** `.top-bar` (child, 56 px material, safe-top) with `.top-bar__title`. `.sticky-bar` (save / publish bar) is now **fixed** above the tab bar, one row, 64 px, translucent; the page gets matching bottom padding automatically while a visible bar exists. Order: `.sticky-bar__text` (truncates), an optional plain button (pushed right), then the filled button.

### States (`states.ts`, 13.13-13.15)

```ts
emptyState({ icon: Hand, title: 'No requests yet', line: '…', action?: { label, attrs } })
banner({ kind: 'offline', text: 'You're offline. Showing what we had at 4:12 pm.' })
banner({ kind: 'error', text: 'Couldn't load this. …', retryAttrs: { 'data-retry': '' } })
demoStrip({ text: 'Demo · Sample family, saved only in this browser', actions: [{ label: 'Reset' }, { label: 'Exit demo' }] })
const region = html(skeletonRegion(skeleton({ kind: 'line', width: 60 }) + …)); mount(region)
const cancel = revealSkeletonAfterDelay(region)                // shows only after 150 ms; call cancel() when data lands
```

### Toasts (`toast.ts`, 13.12)

```ts
showToast('Added 10 minutes for Theo.')                         // 4 s
showToast('Removed "How Volcanoes Work".', { action: { label: 'Undo', onClick } })   // 8 s
```

- **One at a time.** A new toast replaces the old one.
- **One region.** It is the app's single polite live region, created by `initUi` so the first toast is announced.
- **Tab bar offset.** The toast sits above the tab bar. Add `class="no-tabbar"` on `<html>` for screens without one.
- **Old API.** The old `toast()` in `dom.ts` still works and calls this.

### Sheets and dialogs (`sheet.ts`, 13.7)

```ts
const s = openSheet({ title: 'Pause play for Maya', body: markup, wide?, dismissible?, onClose?, opener? })
s.body.querySelector(...)                                      // wire your controls
s.setContent(waitingMarkup, 'Waiting for Alex.')               // swap content, focus moves to title
await s.close()
const ok = await confirmSheet({ title: "Unlink Maya's iPad?", line: 'It will go back to the link screen.',
                                confirmLabel: 'Unlink', destructive: true })
```

- **Layout:** an iOS bottom sheet on phone (grabber, 16 pt top corners, grouped background so cells inside are white, bold leading title, gray circular close button), and a centred 480 px dialog (640 px with `wide`) from 768 px.
- **Confirm sheets** use the alert layout: centred question and line, the action filled on top, a gray Cancel below. Pass `primary: 'cancel'` when staying is the right default (a child leaving a practice set): Cancel becomes the filled button on top and the action goes plain below. `openSheet` also takes `className`.
- **Focus on open:** focus goes to the title, Tab is trapped, Escape and scrim taps close it unless `dismissible: false`, and the rest of the page becomes `inert`.
- **Focus on close:** focus returns to the opener. Safari does not focus buttons on click, so the kit remembers the last pressed control.
- **Buttons:** put a primary at the bottom with `button({ …, size: 'L', block: true })` inside `<div class="sheet__actions">`. Use `class="sheet__line"` for the consequence line.

### Time jar (`jar.ts`, `jarMotion.ts`, 13.17)

```ts
jar({ balance: 24, cap: 60, withCap: true })                   // Home: 112 pt ring (144 tablet), number beside
jar({ balance: 34, cap: 60, size: 'results' })                 // 176 pt ring, number centred inside
jar({ balance: 24, cap: 60, size: 'compact' })                 // 40 pt ring for Today; pair with .t-stat-lg "24 min"
jar({ balance: 0.7, cap: 60, seconds: 42 })                    // readout "0:42"
await animateJar(jarRoot, { from: 24, to: 34, cap: 60, onTick: (i) => sound.tick(i), onFrame: (m) => … })
jarChip(secondsLeft, cap); updateJarChip(chipEl, secondsLeft, cap)    // call every second
jarGlyph(level, size); wordmark({ size: 24, href: '/' })
```

- **Drawing (v2):** the jar is an activity ring: an amber arc (soft gradient inside the arc only) on an amber track, filling clockwise from 12 o'clock. The same ring is the logo glyph and the jar-chip glyph. The API, `data-jar-fill` and `data-jar-number` are unchanged; `ringDash(level)` is exported for custom rings.
- **Overflow:** a balance over the cap closes the ring and shows the "+15 min extra" chip.
- **Count-up:** `animateJar` counts up in sync with the fill, with up to 15 ticks.
- **Reduced motion:** the jar jumps to the final level and value; the ticks keep their spacing.
- **Cancel:** pass `signal` to cancel an animation.
- **Jar chip announcements:** it announces "1 minute left" once at 60 s and "No minutes left" at 0. Its name changes once per minute.

### Practice (`quiz.ts`, 13.18-13.19)

```ts
`<p class="k-prompt" id="q-prompt" aria-label="${esc(spokenMath(prompt))}">${esc(prompt)}</p>`
answerChoices({ promptId: 'q-prompt', items: [{ text: '35' }, …], band1? })   // grid when all <= 6 chars
bindChoices(groupEl, (i) => { markAnswer(groupEl, i, correctIndex, 'feedback'); sound.play(...); showFeedback(...) })
feedbackRegion('feedback')                                     // render once at the bottom of the screen
showFeedback(regionEl, { right, headline: correctHeadline(n, streak, '47 + 38 = 85') | wrongHeadline('35'), explanation, nextLabel: 'Next' | 'See my score' })
clearFeedback(regionEl)                                        // before the next question
```

- **Keyboard:** keys 1-4 pick a choice. They are ignored while a sheet is open or after the group is unmounted.
- **Room for the bar:** add `has-feedback-space` to the scrolling content so the bar never covers it.
- **Shape choices:** pass `svg` with `text` as the accessible name. Shape cells are square, up to 160 pt, two across; draw shapes 72 pt in the `--play-*` palette.
- **Feedback:** choices are white cells on the grouped background. The right answer gets a green ring and check; the wrong pick gets only a red ring and its small mark (no tint, no shake). The feedback card is a white floating panel; for a wrong answer its glyph is a neutral lightbulb. A missed progress segment is gray.

### Request approval card (`request.ts`, 13.21)

```ts
requestCard({ id, childName: 'Maya', avatar: 'blue', minutes: 10, reason: 'To finish my video',
              context: 'Played 45 min today · Earned 60 of 60 · 3 sets', expiresInMs })
revealRequestCard(cardEl)                                      // after inserting: height + fade in
updateRequestExpiry(cardEl, msLeft)                            // every 30 s
// on click of [data-give]:  setRequestBusy(card, btn); await api…; await resolveRequestCard(card, 'Gave Maya 10 minutes.')
```

- **Buttons:** they carry `data-give="0|5|10"`. The requested amount is the single filled button; "Give 5" is tinted and "No" is gray. Below 400 px the filled one takes the whole first row.
- **Look:** a plain white cell (no amber wash, no frame) in light and dark.
- **After a decision:** `resolveRequestCard` keeps focus on the outcome line, holds it for 4 s, then collapses the card and removes it.

### Navigation (`nav.ts`, 13.25, 12.2)

```ts
tabBar(items, activeId)                                        // parent: 50 px translucent; items { id, label, href, icon, badge? }
tabBar([{ id: 'learn', … }, { id: 'play', …, minutes: 24 }], 'learn', 'kid')   // "Play · 24 min"
sidebar(mainItems, [settingsItem], activeId)                   // >= 1024 px only; the tab bar hides there
setActiveTab(navEl, id)
```

- **Layout:** wrap page content in `<div class="shell__main">` so it clears the sidebar and tab bar.
- **Badges:** they set the accessible name for you, for example "Today, 1 request waiting".

### Theme (`theme.ts`)

Both apps are light by default. The parent app follows the OS into iOS dark (`#000` background, `#1C1C1E` cells, `#2C2C2E` cells inside sheets) when Appearance is System; the child app is always light.

`applyTheme('system' | 'light' | 'dark')` is for the parent Settings "Appearance" control. It persists `localStorage['mj.theme']`. `readThemePref()` reads it back.

## 4. Icons (`src/shared/icons.ts`)

```ts
import { icon, Clock, Trash2 } from '../shared/icons'
icon(Clock)                         // 20 px, stroke 2, aria-hidden
icon(Clock, { size: 32 })           // stroke 1.75 from 28 px
icon(Lock, { label: 'Locked' })     // role="img" + <title>, only when the icon stands alone
```

- **Names:** the DESIGN 7 names are re-exported. lucide 1.86.0 renamed two of them, and the kit maps `Trash2` to `Trash` and `TriangleAlert` to `TriangleExclamationPoint`.
- **Adding an icon:** add it to the export list in `icons.ts` so it is bundled.

## 5. Sound (`src/shared/sound.ts`, DESIGN 10-11)

```ts
sound.play('correct' | 'wrong' | 'streak3' | 'pass' | 'noPass' | 'approved' | 'warn' | 'timeUp' | 'flip' | 'match' | 'solved')
sound.tick(i)                     // from animateJar onTick
sound.setEnabled(on)              // grown-up "Sounds" switch, localStorage['mj.sound']
sound.isEnabled()
sound.setVideoPlaying(true|false) // call from the YouTube player state handler
```

- **When it stays silent:** in the parent app, when the setting is off, when the tab is hidden and while a video plays.
- **Limits:** at most 3 voices play at once. `warn` plays once per session.
- **Haptics:** Android haptics (wrong, pass, time's up) follow the same setting. iOS has none.
- **`approved`:** it plays the bell only. The tick series comes from the jar fill's `onTick`.

## 6. Tests

- `src/shared/ui/contrast.test.ts` parses `tokens.css` and checks every DESIGN 5.3 pair. It also checks that the forced-dark and system-dark blocks match, so if you change a token, change it in both.
- `src/shared/ui/ui.test.ts` covers the markup helpers, including escaping.
- `src/shared/ui/dom.test.ts` covers behaviour in happy-dom.
- `src/shared/sound.test.ts` runs the engine against a fake AudioContext.
