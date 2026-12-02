# Minute Jar components: how to use the shared kit

This is the working manual for `src/shared/ui/**`, `src/shared/icons.ts` and `src/shared/sound.ts`. The spec is `DESIGN.md`. This file explains how to call what is built. To see every component in every state, run `npm run dev` and open **`/styleguide/`**. It has Parent/Child scale and System/Light/Dark switches.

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
<link rel="preload" href="/fonts/AtkinsonHyperlegibleNext-latin.woff2" as="font" type="font/woff2" crossorigin>
```

- **Fonts.** Replace the Google Fonts `<link>`s with the preload above.
- **CSP.** Change `font-src https://fonts.gstatic.com` to `font-src 'self'` and drop `fonts.googleapis.com` from `style-src`.
- **`theme-color`.** `initUi` keeps `<meta name="theme-color">` in sync with `--bg`.

### Rules that keep you on-spec

- **No values of your own.** Never write a colour, font size, radius, shadow, duration or z-index in app CSS. Use the tokens (`var(--s-4)`, `var(--r-lg)`, `var(--d-fast)`, ...). If one is missing, add it to `DESIGN.md` and `src/shared/ui/tokens.css` together.
- **Type tokens are `font` shorthands.** Write `font: var(--p-title)`. The shorthand resets `font-variant-numeric`, so add `font-variant-numeric: tabular-nums` after it for numbers. Also add `letter-spacing: var(--tracking-tight)` at 24 px and up.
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

- **Variants:** `primary | secondary | quiet | danger | danger-quiet`.
- **Sizes:** `L` 56, `M` 48 (default), `S` 36 with a full-height hit area.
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

- **Errors are wired for you.** They set `aria-invalid` and `aria-describedby` (error first, then help).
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

### Content (`list.ts`, `display.ts`, 13.8-13.11, 13.16, 13.24, 13.27)

```ts
list([listRow({ title: 'Maya', sub: 'Grade 3 level', lead: monogram('Maya', 'blue'), href: '#child/1' }), …])
listRow({ title: 'Math', sub: '5 questions · about 3 min',
          lead: iconSquare(Calculator, { subject: 'math', size: 48 }), trail: chip('+10 min', 'minutes'), href })
sectionHeader({ title: 'Practice', link: { label: 'All activity', href: '#activity' } })  // wrap in .section
sectionLabel('Waiting for you')
panel(inner, { tone: 'jar' | 'default', label? })              // border, no shadow; never nest panels
pageHeader('Today', 'Wed, Dec 2')                              // h1 is tabindex=-1, focus it on route change
chip('Gave 10 min', 'success')                                 // neutral | minutes | success | danger, optional icon
statusLine('Playing · How Volcanoes Work', 'online')           // online | practising | offline
monogram(name, avatarColor, 32 | 40 | 44 | 56)
stat({ label: 'Played', value: null })                         // null -> "—" + "No data", never a fake 0
statRow([...]); `<div class="stat-grid">…</div>`               // 2x2 phone, 4x1 >= 768
progressBar({ value: 20, max: 60, label: 'Earned today', earned: true, valueText: '20 of 60 minutes' })
progressSegments(['right', 'wrong', 'current', 'upcoming', 'upcoming'], 3)
stepSegments(3, 2)                                             // onboarding
streakRow(4, ['done', 'done', 'today', 'future', …], band1?)   // Monday first
codeDisplay('K7MP2QXR', metaMarkup)                            // "K7MP 2QXR", spelled for screen readers
badge(1)                                                       // put the count in the parent's aria-label
```

- **Rows:** a row is a link (`href`) or a button (`action: true`) as a whole. Never put a switch or button in `trail` of an interactive row. For a switch row inside a list, use `<div class="list-row">${switchRow(…)}</div>`.
- **Narrow stat rows:** a stat row narrower than 420 px drops values to 17 px so they never wrap. Keep each value short ("3 sets") and put the rest in `sub` ("87% right").
- **Utility classes:** `.page` (gutters, safe areas, max width), `.section`, `.stack`, `.row`, `.t-*` / `.k-*` type classes, `.ink-2`, `.ink-3`, `.tnum`, `.mono`, `.visually-hidden`, `.fade-in` (route content, `--d-fast`).
- **Top bars and sticky bars:** `.top-bar` (child, 56 px, safe-top) with `.top-bar__title`, and `.sticky-bar` (save bar) with `.sticky-bar__text`.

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

- **Layout:** a bottom sheet on phone, and a centred 480 px dialog (640 px with `wide`) from 768 px.
- **Focus on open:** focus goes to the title, Tab is trapped, Escape and scrim taps close it unless `dismissible: false`, and the rest of the page becomes `inert`.
- **Focus on close:** focus returns to the opener. Safari does not focus buttons on click, so the kit remembers the last pressed control.
- **Buttons:** put a primary at the bottom with `button({ …, size: 'L', block: true })` inside `<div class="sheet__actions">`. Use `class="sheet__line"` for the consequence line.

### Time jar (`jar.ts`, `jarMotion.ts`, 13.17)

```ts
jar({ balance: 24, cap: 60, withCap: true })                   // Home: 120x150 (160x200 tablet), readout beside
jar({ balance: 34, cap: 60, size: 'results' })                 // 160x200, readout below
jar({ balance: 24, cap: 60, size: 'compact' })                 // 40x50 Today; pair with .t-stat-lg "24 min"
jar({ balance: 0.7, cap: 60, seconds: 42 })                    // readout "0:42"
await animateJar(jarRoot, { from: 24, to: 34, cap: 60, onTick: (i) => sound.tick(i), onFrame: (m) => … })
jarChip(secondsLeft, cap); updateJarChip(chipEl, secondsLeft, cap)    // call every second
jarGlyph(level, size); wordmark({ size: 24, href: '/' })
```

- **Overflow:** a balance over the cap fills the jar to 100% and shows the "+15 min extra" chip.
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
- **Shape choices:** pass `svg` with `text` as the accessible name.

### Request approval card (`request.ts`, 13.21)

```ts
requestCard({ id, childName: 'Maya', avatar: 'blue', minutes: 10, reason: 'To finish my video',
              context: 'Played 45 min today · Earned 60 of 60 · 3 sets', expiresInMs })
revealRequestCard(cardEl)                                      // after inserting: height + fade in
updateRequestExpiry(cardEl, msLeft)                            // every 30 s
// on click of [data-give]:  setRequestBusy(card, btn); await api…; await resolveRequestCard(card, 'Gave Maya 10 minutes.')
```

- **Buttons:** they carry `data-give="0|5|10"`. The requested amount is the single primary.
- **After a decision:** `resolveRequestCard` keeps focus on the outcome line, holds it for 4 s, then collapses the card and removes it.

### Navigation (`nav.ts`, 13.25, 12.2)

```ts
tabBar(items, activeId)                                        // parent: 56 px; items { id, label, href, icon, badge? }
tabBar([{ id: 'learn', … }, { id: 'play', …, minutes: 24 }], 'learn', 'kid')   // "Play · 24 min"
sidebar(mainItems, [settingsItem], activeId)                   // >= 1024 px only; the tab bar hides there
setActiveTab(navEl, id)
```

- **Layout:** wrap page content in `<div class="shell__main">` so it clears the sidebar and tab bar.
- **Badges:** they set the accessible name for you, for example "Today, 1 request waiting".

### Theme (`theme.ts`)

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
