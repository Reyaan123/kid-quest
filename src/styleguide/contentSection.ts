import * as Icons from '../shared/icons'
import {
  BookOpen, Calculator, CalendarDays, Clapperboard, Hand, List, ListChecks, NotebookPen, Pause, Play, School, Settings, Shapes,
  SlidersHorizontal, SpellCheck, Sun, TabletSmartphone, Users, icon, type IconNode,
} from '../shared/icons'
import { esc } from '../shared/dom'
import {
  badge, banner, chip, demoStrip, emptyState, iconSquare, list, listRow, monogram, panel, progressBar, progressSegments,
  sectionFooter, sectionHeader, sectionLabel, sidebar, skeleton, skeletonRegion, stat, statRow, statusLine, stepSegments, switchRow, tabBar,
} from '../shared/ui'
import { demo, grid, sub, type SectionDef } from './kit'

function rows(): string {
  const parentRows = list([
    listRow({ title: 'Maya', sub: 'Grade 3 level · Maya’s iPad', lead: monogram('Maya', 'blue'), href: '#rows' }),
    listRow({ title: 'Rules and schedule', sub: '10 min per set · 60 min a day', lead: iconSquare(SlidersHorizontal, { size: 40 }), href: '#rows' }),
    listRow({ title: 'Word list', value: 'Not set', lead: iconSquare(ListChecks, { size: 40 }), href: '#rows' }),
    listRow({ title: 'Time zone', value: 'Central Time', action: true, chevron: true }),
    listRow({ title: 'Theo', sub: 'Gave 10 min', lead: monogram('Theo', 'teal', 32), trail: chip('Gave 10 min', 'success') }),
  ])
  const kidRows = list([
    listRow({ title: 'Math', sub: '5 questions · about 3 min', lead: iconSquare(Calculator, { subject: 'math', size: 48 }), trail: chip('+10 min', 'minutes'), href: '#rows' }),
    listRow({ title: 'Words', sub: '5 questions · 3 from your word list', lead: iconSquare(SpellCheck, { subject: 'words', size: 48 }), trail: chip('+10 min', 'minutes'), href: '#rows' }),
    listRow({ title: 'Reading', sub: '5 questions · about 4 min', lead: iconSquare(BookOpen, { subject: 'reading', size: 48 }), trail: chip('Cap reached'), href: '#rows' }),
    listRow({ title: 'Logic', sub: '5 questions · about 3 min', lead: iconSquare(Shapes, { subject: 'logic', size: 48 }), trail: chip('+10 min', 'minutes'), href: '#rows' }),
  ])
  const inPanel = panel(
    list([
        `<div class="list-row">${switchRow({ label: 'Play hours', checked: true })}</div>`,
        listRow({ title: 'Videos', value: '12', lead: iconSquare(Clapperboard, { size: 40, subject: 'reading' }), href: '#rows' }),
        listRow({ title: 'Devices', sub: 'Maya’s iPad · active 4 min ago', lead: iconSquare(TabletSmartphone, { size: 40, subject: 'math' }), href: '#rows' }),
      ]),
    { flush: true },
  )
  return sub(
    'Lists, rows and sections',
    grid(
      [
        demo('inset-grouped list · 44 pt rows, separators inset to the text', sectionHeader({ title: 'Family', link: { label: 'Add a child', href: '#rows' } }) + parentRows, true),
        demo('child rows · subject squircles 48', sectionHeader({ title: 'Practice' }) + kidRows, true),
        demo('grouped header and footer · Settings style', sectionLabel('Maya’s iPad') + inPanel + sectionFooter('Changes reach the device within a few seconds.'), true),
      ],
      true,
    ),
  )
}

function stats(): string {
  return sub(
    'Stats and progress',
    grid(
      [
        demo('stat row · three columns at 390, values never wrap', panel(statRow([{ label: 'Earned', value: '40 / 60 min' }, { label: 'Played', value: '36 min' }, { label: 'Practice', value: '3 sets', sub: '87% right' }])), true),
        demo('missing data shows a dash, never 0', panel(statRow([{ label: 'Accuracy', value: '87%', sub: '61 of 70 right' }, { label: 'Played', value: null }])), true),
        demo('earned-of-cap bar (minutes amber) and a neutral data bar', progressBar({ value: 20, max: 60, label: 'Earned today', earned: true, valueText: '20 of 60 minutes' }) + progressBar({ value: 4, max: 9, label: 'Subtracting with regrouping' }), true),
        demo('practice segments · right, miss (neutral), current, upcoming', progressSegments(['right', 'wrong', 'current', 'upcoming', 'upcoming'], 3), true),
        demo('onboarding steps', `<span class="t-label ink-2">Step 2 of 3</span>${stepSegments(3, 2)}`, true),
        demo('single stat', stat({ label: 'Practice sets', value: '12 of 14', sub: 'passed' })),
      ],
      true,
    ),
  )
}

function tags(): string {
  const avatars = (['blue', 'purple', 'teal', 'green', 'gold', 'red'] as const).map((c, i) => monogram(['Maya', 'Theo', 'Ana', 'Sam', 'Lu', 'Ravi'][i] ?? 'A', c)).join('')
  return sub(
    'Chips, badges, monograms, status',
    grid([
      demo('chips · neutral, minutes, success, danger', chip('Recommended') + chip('+10 min', 'minutes') + chip('Gave 10 min', 'success') + chip('Didn’t pass', 'danger') + chip('Paused until 8:15 pm', 'neutral', Pause)),
      demo('count badge', `<span class="row">${icon(Sun, { size: 24 })}${badge(1)}</span><span class="row">${icon(Sun, { size: 24 })}${badge(12)}</span>`),
      demo('monograms · six identity colours (no status colours)', avatars),
      demo('monogram sizes 32 / 40 / 56', monogram('Maya', 'purple', 32) + monogram('Maya', 'purple') + monogram('Maya', 'purple', 56)),
      demo('status lines', statusLine('Playing · How Volcanoes Work', 'online') + statusLine('Practising Math', 'practising') + statusLine('Last seen 2 h ago', 'offline'), true),
    ]),
  )
}

function states(): string {
  const skel = skeletonRegion(
    `<div class="row" style="--row-gap:var(--s-3)">${skeleton({ kind: 'circle' })}<div style="flex:1">${skeleton({ kind: 'line', width: 60 })}${skeleton({ kind: 'line', width: 85 })}</div></div>${skeleton({ kind: 'stat' })}${skeleton({ kind: 'block', height: 96 })}`,
  ).replace(' data-pending', '')
  return sub(
    'States',
    grid(
      [
        demo('empty state · centred (ContentUnavailableView)', emptyState({ icon: Hand, title: 'No requests yet', line: 'When Maya asks for more time, it shows up here.' }), true),
        demo('empty state with action', emptyState({ icon: TabletSmartphone, title: 'No device linked yet.', line: 'Link Maya’s iPad to start.', action: { label: 'Link a device' } }), true),
        demo('offline banner', banner({ kind: 'offline', text: 'You’re offline. Showing what we had at 4:12 pm.' }), true),
        demo('error banner', banner({ kind: 'error', text: 'Couldn’t load this. Check your connection and try again.' }), true),
        demo('demo strip', `<div class="sg-frame">${demoStrip({ text: 'Demo · Sample family, saved only in this browser', actions: [{ label: 'Reset' }, { label: 'Exit demo' }] })}</div>`, true),
        demo('skeleton · static, real sizes, after 150 ms', skel, true),
      ],
      true,
    ),
  )
}

function nav(): string {
  const parentItems = [
    { id: 'today', label: 'Today', href: '#nav', icon: Sun, badge: 1 },
    { id: 'activity', label: 'Activity', href: '#nav', icon: List },
    { id: 'week', label: 'Week', href: '#nav', icon: CalendarDays },
    { id: 'family', label: 'Family', href: '#nav', icon: Users },
    { id: 'classes', label: 'Classes', href: '#nav', icon: School },
  ]
  const kidItems = [
    { id: 'learn', label: 'Learn', href: '#nav', icon: NotebookPen },
    { id: 'play', label: 'Play', href: '#nav', icon: Play, minutes: 24 },
  ]
  return sub(
    'Navigation',
    grid(
      [
        demo('parent tab bar · 50 px material + safe area', `<div class="sg-frame sg-phone">${tabBar(parentItems, 'today')}</div>`, true),
        demo('child tab bar · 60 px, 28 px glyphs', `<div class="sg-frame sg-phone" data-kid-preview>${tabBar(kidItems, 'learn', 'kid')}</div>`, true),
        demo('parent sidebar · iPadOS style at 1024 and up', `<div class="sg-frame" style="width:auto">${sidebar(parentItems, [{ id: 'settings', label: 'Settings', href: '#nav', icon: Settings }], 'today')}</div>`, true),
      ],
      true,
    ),
  )
}

const ICON_NAMES = Object.entries(Icons)
  .filter(([name, value]) => Array.isArray(value) && /^[A-Z]/.test(name))
  .sort(([a], [b]) => a.localeCompare(b)) as Array<[string, IconNode]>

function icons(): string {
  const cells = ICON_NAMES.map(([name, node]) => `<span class="sg-icon">${icon(node, { size: 20 })}${esc(name)}</span>`).join('')
  const sizes = [16, 20, 24, 28, 32].map((s) => demo(`${s} px · stroke ${s >= 28 ? '1.75' : '2'}`, icon(Calculator, { size: s }))).join('')
  return sub('Icons (lucide, only these are bundled)', `<div class="sg-icons">${cells}</div><div style="margin-top:var(--s-6)">${grid([sizes])}</div>`)
}

function contentPalette(): string {
  const shape = (c: string, path: string) =>
    `<svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true"><path d="${path}" fill="var(--play-${c})"/></svg>`
  const circle = 'M24 4a20 20 0 1 1 0 40a20 20 0 1 1 0-40z'
  const square = 'M10 6h28a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z'
  const tri = 'M24 6l20 36H4z'
  const dots = Array.from({ length: 5 }, () => '<span style="width:28px;height:28px;border-radius:50%;background:var(--play-teal)"></span>').join('')
  return sub(
    'Content palette (shapes, dots, games)',
    grid([
      demo('teal, pink, slate, purple · never green, red, indigo or amber', shape('teal', circle) + shape('pink', square) + shape('slate', tri) + shape('purple', circle)),
      demo('counting dots', `<span class="row" style="--row-gap:var(--s-2)">${dots}</span>`),
    ]),
  )
}

export const contentSection: SectionDef = {
  id: 'content',
  title: 'Content',
  lede: 'Inset-grouped lists on the grouped background: white cells, 10 pt corners, hairline separators inset to the text, chevrons on rows that navigate.',
  render: () => rows() + stats() + tags() + contentPalette() + states() + nav() + icons(),
}
