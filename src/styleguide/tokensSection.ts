import { esc } from '../shared/dom'
import { chip } from '../shared/ui'
import { contrast } from '../shared/ui/contrast'
import { demo, grid, sub, type SectionDef } from './kit'

const COLORS = [
  ['bg', 'Grouped background (systemGroupedBackground)'],
  ['surface', 'Cells and cards'],
  ['sheet-bg', 'Sheets (cells inside are --surface)'],
  ['fill', 'Inputs, segmented track, chips (alpha)'],
  ['fill-2', 'Pressed fills, switch off (alpha)'],
  ['pressed', 'Cell highlight'],
  ['sunken', 'Opaque well that carries text'],
  ['line', 'Hairline separators, 0.5 px'],
  ['line-strong', 'Selection-circle rims (3:1)'],
  ['ink', 'Label'],
  ['ink-2', 'Secondary label (AA)'],
  ['ink-3', 'Tertiary text that must be read (AA)'],
  ['ink-4', 'Chevrons, disabled glyphs (never text)'],
  ['primary', 'Indigo: actions, links, focus, selection'],
  ['primary-fill', 'Filled button background'],
  ['primary-press', 'Pressed / hover filled'],
  ['primary-tint', 'Tinted buttons, selected chips'],
  ['jar', 'Minutes: ring, earned bars (graphic)'],
  ['jar-track', 'Ring track'],
  ['jar-ink', 'Minutes text'],
  ['jar-tint', 'Minutes chips'],
  ['success', 'Correct text'],
  ['success-fill', 'Correct marks, switches on, streak'],
  ['danger', 'Wrong text, destructive'],
  ['danger-fill', 'Destructive buttons, badges'],
  ['data', 'Neutral data bars'],
] as const

const SUBJECTS = ['math', 'words', 'reading', 'logic'] as const
const AVATARS = ['blue', 'purple', 'teal', 'green', 'gold', 'red'] as const
const PLAY = ['teal', 'pink', 'slate', 'purple'] as const

const PAIRS: Array<[string, string, number]> = [
  ['ink', 'surface', 4.5],
  ['ink-2', 'bg', 4.5],
  ['ink-2', 'surface', 4.5],
  ['ink-3', 'sunken', 4.5],
  ['primary', 'surface', 4.5],
  ['primary', 'bg', 4.5],
  ['primary', 'primary-tint', 4.5],
  ['on-primary', 'primary-fill', 4.5],
  ['jar-ink', 'jar-tint', 4.5],
  ['jar-ink', 'surface', 4.5],
  ['success', 'surface', 4.5],
  ['danger', 'surface', 4.5],
  ['ink', 'jar', 4.5],
  ['line-strong', 'surface', 3],
]

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim()
}

function swatch(name: string, role: string): string {
  return `<div class="sg-swatch"><span class="sg-swatch__chip" style="background:var(--${esc(name)})"></span><span class="sg-swatch__text"><span class="sg-swatch__name">--${esc(name)}</span><span class="sg-swatch__hex">${esc(token(name))}</span><span class="t-small ink-2">${esc(role)}</span></span></div>`
}

function contrastTable(): string {
  const rows = PAIRS.map(([fg, bg, min]) => {
    const ratio = contrast(token(fg), token(bg))
    const ok = ratio >= min
    return `<tr><td><span class="sg-sample" style="color:var(--${fg});background:var(--${bg})">Aa 24</span></td><td>--${esc(fg)} on --${esc(bg)}</td><td>${ratio.toFixed(2)}</td><td>${min}</td><td>${ok ? chip('Pass', 'success') : chip('Fail', 'danger')}</td></tr>`
  }).join('')
  return `<div class="sg-table-wrap"><table class="sg-table"><thead><tr><th>Sample</th><th>Pair</th><th>Ratio</th><th>Needs</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table></div>`
}

const PARENT_TYPE: Array<[string, string, string]> = [
  ['ios-large-title', 'Large Title 34/41 bold', 'Today'],
  ['ios-title1', 'Title 1 28/34 bold', 'Maya'],
  ['ios-title2', 'Title 2 22/28 bold', 'This week'],
  ['ios-title3', 'Title 3 20/25 semibold', 'Rules and schedule'],
  ['ios-headline', 'Headline 17/22 semibold', 'Maya asks for 10 more minutes'],
  ['ios-body', 'Body 17/22', 'Videos and games stop right away. Practice stays open.'],
  ['ios-callout', 'Callout 16/21', 'Earn 10 minutes for each practice set.'],
  ['ios-subheadline', 'Subheadline 15/20', 'Played 36 min today · Earned 60 of 60 · 4 sets'],
  ['ios-footnote', 'Footnote 13/18', 'Earned today'],
  ['ios-caption', 'Caption 12/16', 'Updated 4:12 pm'],
  ['p-stat', '28/34 bold rounded, tabular', '40 / 60 min'],
  ['p-stat-lg', '34/41 bold rounded, tabular', '0 1 2 3 4 5 6 7 8 9'],
]

const KID_TYPE: Array<[string, string, string]> = [
  ['k-jar', '56/60 bold rounded, tabular', '10 20 30 60'],
  ['k-title', '34/41 bold rounded', 'Hi, Maya'],
  ['k-h2', '22/28 bold rounded', 'Practice'],
  ['k-prompt', '26/34 semibold rounded', '50 − 17 = ? · 8 + ? = 10'],
  ['k-choice', '21/26 semibold rounded', 'On the windowsill'],
  ['k-row', '19/24 semibold', 'Math'],
  ['k-body', '19/26', 'Finish a practice set to add 10 minutes.'],
  ['k-passage', '20/32', 'The seed sat on the windowsill for a week before the first green leaf came out.'],
  ['k-small', '16/21', '5 questions · about 3 min'],
  ['k-chip', '15/20 semibold', '+10 min'],
  ['k-clock', '17/22 semibold rounded, tabular', '10:00 · 0:40'],
]

function typeRows(rows: Array<[string, string, string]>): string {
  return rows
    .map(([name, spec, sample]) => {
      const tnum = /tabular|mono/.test(spec) ? 'font-variant-numeric:tabular-nums;' : ''
      const track = ''
      return `<div class="sg-type-row"><span class="sg-caption">--${esc(name)} · ${esc(spec)}</span><span style="font:var(--${name});${tnum}${track}">${esc(sample)}</span></div>`
    })
    .join('')
}

function spaceScale(): string {
  return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    .map((i) => `<div class="sg-space"><span class="sg-caption" style="width:56px">--s-${i}</span><span class="sg-space__bar" style="width:var(--s-${i})"></span><span class="sg-caption">${esc(token(`s-${i}`))}</span></div>`)
    .join('')
}

function radii(): string[] {
  return ['sm', 'md', 'lg', 'xl', 'full']
    .map((r) => demo(`--r-${r} · ${token(`r-${r}`)}`, `<span class="sg-radius" style="border-radius:var(--r-${r})"></span>`))
}

function motion(): string {
  const rows = ['d-fast', 'd-base', 'd-sheet', 'd-sheet-out', 'd-jar', 'ease-spring', 'ease-in', 'ease-std']
  return `<div class="sg-table-wrap"><table class="sg-table"><tbody>${rows
    .map((n) => `<tr><td>--${n}</td><td class="mono">${esc(token(n))}</td></tr>`)
    .join('')}</tbody></table></div>`
}

export const tokensSection: SectionDef = {
  id: 'tokens',
  title: 'Tokens',
  lede: 'Design v2 follows iOS 18: the system font, the iOS type ramp, the grouped palette, one indigo accent and amber for minutes. Values are read live from the page, so they follow the theme switch.',
  render: () =>
    sub('Colour', `<div class="sg-grid sg-grid--swatch">${COLORS.map(([n, r]) => swatch(n, r)).join('')}</div>`) +
    sub('Subjects, content palette and avatars', `<div class="sg-grid sg-grid--swatch">${[
      ...SUBJECTS.flatMap((s) => [swatch(`${s}-fill`, `${s} squircle`), swatch(s, `${s} text`)]),
      ...PLAY.map((c) => swatch(`play-${c}`, 'Shapes, dots, game cells (no status meaning)')),
      ...AVATARS.map((a) => swatch(`avatar-${a}`, 'Monogram fill')),
    ].join('')}</div>`) +
    sub('Contrast (WCAG 2.x, enforced by contrast.test.ts)', contrastTable()) +
    sub('Parent type scale', typeRows(PARENT_TYPE)) +
    sub('Child type scale', typeRows(KID_TYPE)) +
    sub('Space', `<div class="stack" style="--stack-gap:var(--s-2)">${spaceScale()}</div>`) +
    sub('Radius', grid(radii())) +
    sub('Elevation', grid([demo('--e-0 · cells and cards: grouped contrast only, no border, no shadow', '<div class="sg-elev"></div>'), demo('--e-1 · sheets and toasts only (things that float)', '<div class="sg-elev" style="box-shadow:var(--e-1)"></div>')])) +
    sub('Motion', motion()),
}
