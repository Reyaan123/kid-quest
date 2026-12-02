import { esc } from '../shared/dom'
import { chip } from '../shared/ui'
import { contrast } from '../shared/ui/contrast'
import { demo, grid, sub, type SectionDef } from './kit'

const COLORS = [
  ['bg', 'Page background'],
  ['surface', 'Panels, sheets, inputs'],
  ['sunken', 'Pressed rows, tracks, skeletons'],
  ['line', 'Decorative dividers'],
  ['line-strong', 'Input and choice borders'],
  ['ink', 'Primary text'],
  ['ink-2', 'Secondary text'],
  ['ink-3', 'Tertiary text, 14 px and up'],
  ['primary', 'Actions, links, focus'],
  ['primary-press', 'Pressed / hover primary'],
  ['primary-tint', 'Selected rows and segments'],
  ['on-primary', 'Text on primary'],
  ['jar', 'Minutes fill (graphic only)'],
  ['jar-edge', 'Fill edge, amber outlines'],
  ['jar-ink', 'Amber text'],
  ['jar-tint', 'Request card, reward chips'],
  ['success', 'Correct, passed, online'],
  ['success-tint', 'Correct background'],
  ['danger', 'Wrong, errors, destructive'],
  ['danger-tint', 'Wrong background'],
] as const

const SUBJECTS = ['math', 'words', 'reading', 'logic'] as const
const AVATARS = ['blue', 'purple', 'teal', 'green', 'gold', 'red'] as const

const PAIRS: Array<[string, string, number]> = [
  ['ink', 'surface', 4.5],
  ['ink-2', 'bg', 4.5],
  ['ink-3', 'sunken', 4.5],
  ['primary', 'surface', 4.5],
  ['primary', 'primary-tint', 4.5],
  ['on-primary', 'primary', 4.5],
  ['jar-ink', 'jar-tint', 4.5],
  ['jar-ink', 'surface', 4.5],
  ['success', 'success-tint', 4.5],
  ['danger', 'danger-tint', 4.5],
  ['ink', 'jar', 4.5],
  ['line-strong', 'surface', 3],
  ['jar-edge', 'surface', 3],
  ['line-strong', 'primary-tint', 3],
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
  ['p-display', '32/38 800 (40/46 at 1024)', 'Screen time that’s earned, not argued about.'],
  ['p-title', '28/34 800', 'Today'],
  ['p-h2', '20/26 700', 'This week'],
  ['p-h3', '17/24 700', 'Maya asks for 10 more minutes'],
  ['p-body', '16/24 400', 'Videos and games stop right away. Practice stays open.'],
  ['p-body-strong', '16/24 700', 'Rules and schedule'],
  ['p-small', '14/20 400', 'Played 45 min today · Earned 60 of 60 · 3 sets'],
  ['p-label', '13/18 600', 'Earned today'],
  ['p-stat', '24/30 700 tabular', '40 / 60 min'],
  ['p-stat-lg', '32/36 800 tabular', '24 min'],
]

const KID_TYPE: Array<[string, string, string]> = [
  ['k-jar', '64/64 800 tabular', '24'],
  ['k-title', '28/34 800', 'Hi, Maya'],
  ['k-h2', '20/26 800', 'Practice'],
  ['k-prompt', '26/34 700', '52 − 17 = ?'],
  ['k-choice', '22/28 700', 'On the windowsill'],
  ['k-row', '19/24 700', 'Math'],
  ['k-body', '18/26 400', 'Finish a practice set to add 10 minutes.'],
  ['k-passage', '20/32 400', 'The seed sat on the windowsill for a week before the first green leaf came out.'],
  ['k-small', '15/22 400', '5 questions · about 3 min'],
  ['k-chip', '15/20 700', '+10 min'],
  ['k-clock', '18/24 600 mono', '24:00'],
]

function typeRows(rows: Array<[string, string, string]>): string {
  return rows
    .map(([name, spec, sample]) => {
      const tnum = /tabular|mono/.test(spec) ? 'font-variant-numeric:tabular-nums;' : ''
      const track = /^(p-display|p-title|p-stat|k-jar|k-title|k-prompt)/.test(name) ? 'letter-spacing:var(--tracking-tight);' : ''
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
  const rows = ['d-fast', 'd-base', 'd-sheet', 'd-sheet-out', 'd-jar', 'ease-out', 'ease-in', 'ease-std']
  return `<div class="sg-table-wrap"><table class="sg-table"><tbody>${rows
    .map((n) => `<tr><td>--${n}</td><td class="mono">${esc(token(n))}</td></tr>`)
    .join('')}</tbody></table></div>`
}

export const tokensSection: SectionDef = {
  id: 'tokens',
  title: 'Tokens',
  lede: 'Every value in both apps comes from src/shared/ui/tokens.css. Values below are read live from the page, so they follow the theme switch.',
  render: () =>
    sub('Colour', `<div class="sg-grid sg-grid--swatch">${COLORS.map(([n, r]) => swatch(n, r)).join('')}</div>`) +
    sub('Subjects and avatars', grid([...SUBJECTS.flatMap((s) => [swatch(s, `${s} text and icons`), swatch(`${s}-tint`, `${s} square`)]), ...AVATARS.map((a) => swatch(`avatar-${a}`, 'Monogram fill'))])) +
    sub('Contrast (WCAG 2.x, enforced by contrast.test.ts)', contrastTable()) +
    sub('Parent type scale', typeRows(PARENT_TYPE)) +
    sub('Child type scale', typeRows(KID_TYPE)) +
    sub('Space', `<div class="stack" style="--stack-gap:var(--s-2)">${spaceScale()}</div>`) +
    sub('Radius', grid(radii())) +
    sub('Elevation', grid([demo('--e-0 · in-page panels use a border, no shadow', '<div class="sg-elev" style="border:var(--b-1)"></div>'), demo('--e-1 · sheets, toasts, menus only', '<div class="sg-elev" style="box-shadow:var(--e-1)"></div>')])) +
    sub('Motion', motion()),
}
