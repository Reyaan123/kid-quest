import { Check, icon, type IconNode } from '../icons'
import { esc } from '../dom'
import { attrs, cx } from './attrs'

export type ChipTone = 'neutral' | 'minutes' | 'success' | 'danger'

/** DESIGN 13.6 static chip. One optional 16 px icon. */
export function chip(label: string, tone: ChipTone = 'neutral', glyph?: IconNode): string {
  const cls = cx('chip', tone !== 'neutral' && `chip--${tone}`)
  return `<span class="${cls}">${glyph ? icon(glyph, { size: 16 }) : ''}${esc(label)}</span>`
}

/** Count badge; `label` is the accessible text on the parent control, so the badge is aria-hidden. */
export function badge(count: number): string {
  return count > 0 ? `<span class="badge" aria-hidden="true">${esc(count > 99 ? '99+' : count)}</span>` : ''
}

export type StatusKind = 'online' | 'practising' | 'offline'

/** Status line with an 8 px dot. The text always carries the meaning. */
export function statusLine(text: string, kind: StatusKind): string {
  const cls = cx('status', kind !== 'offline' && `status--${kind}`)
  return `<span class="${cls}">${esc(text)}</span>`
}

export type AvatarColor = 'blue' | 'purple' | 'teal' | 'green' | 'gold' | 'red'
const AVATARS: readonly AvatarColor[] = ['blue', 'purple', 'teal', 'green', 'gold', 'red']

/** First letter of the nickname, uppercased; "?" when the name is empty. */
export function initial(name: string): string {
  const first = [...name.trim()][0]
  return first ? first.toLocaleUpperCase() : '?'
}

/** DESIGN 13.16. Sizes 32 (request card), 40 (rows), 44 (swatches), 56 (headers). Always aria-hidden. */
export function monogram(name: string, color: AvatarColor | string, size: 32 | 40 | 44 | 56 = 40): string {
  const safe = AVATARS.includes(color as AvatarColor) ? color : 'blue'
  const cls = cx('monogram', `monogram--${safe}`, size !== 40 && `monogram--${size}`)
  return `<span class="${cls}" aria-hidden="true">${esc(initial(name))}</span>`
}

export interface StatOptions {
  label: string
  /** null/undefined = no data: renders an em dash with aria-label "No data" (never a fake 0). */
  value: string | number | null | undefined
  sub?: string
  /** Smaller unit after the number ("/ 60 min"). Strings like "40 / 60 min" split on their own. */
  unit?: string
}

const NUMBER_LEAD = /^([−-]?\d[\d.,:]*%?)\s+((?:\/|of\b|min\b|minutes?\b|sets?\b|days?\b|right\b|passed\b).*)$/

/** "40 / 60 min" -> ["40", "/ 60 min"]; anything else stays whole. */
export function splitStatValue(value: string | number, unit?: string): [string, string] {
  const text = String(value)
  if (unit) return [text, unit]
  const m = NUMBER_LEAD.exec(text)
  return m ? [m[1] ?? text, m[2] ?? ''] : [text, '']
}

export function stat(o: StatOptions): string {
  const missing = o.value === null || o.value === undefined || o.value === ''
  const [num, unit] = missing ? ['', ''] : splitStatValue(o.value as string | number, o.unit)
  const unitHtml = unit ? `<span class="stat__unit">${esc(unit)}</span>` : ''
  const value = missing
    ? `<span class="stat__value"><span aria-hidden="true">—</span><span class="visually-hidden">No data</span></span>`
    : `<span class="stat__value"><span class="stat__num">${esc(num)}</span>${unitHtml}</span>`
  const sub = o.sub ? `<span class="stat__sub">${esc(o.sub)}</span>` : ''
  return `<div class="stat"><span class="stat__label">${esc(o.label)}</span>${value}${sub}</div>`
}

/** Equal columns with a gap (no rules); values never wrap. */
export function statRow(stats: StatOptions[]): string {
  return `<div class="stat-row">${stats.map(stat).join('')}</div>`
}

export interface BarOptions {
  value: number
  max: number
  label: string
  /** Earned-of-cap bars use jar amber with an edge. */
  earned?: boolean
  /** Human text for screen readers, e.g. "20 of 60 minutes". */
  valueText?: string
}

export function percent(value: number, max: number): number {
  if (!(max > 0)) return 0
  return Math.round(Math.min(1, Math.max(0, value / max)) * 1000) / 10
}

/** DESIGN 13.11 bar. */
export function progressBar(o: BarOptions): string {
  return `<div${attrs({
    class: cx('bar', o.earned && 'bar--earned'),
    role: 'progressbar',
    'aria-valuemin': 0,
    'aria-valuemax': o.max,
    'aria-valuenow': Math.min(o.value, o.max),
    'aria-valuetext': o.valueText,
    'aria-label': o.label,
  })}><div class="bar__fill" style="--value:${percent(o.value, o.max)}%"></div></div>`
}

export type SegmentState = 'upcoming' | 'current' | 'right' | 'wrong'

/** Practice segments; container label "Question 2 of 5". */
export function progressSegments(states: SegmentState[], current: number): string {
  const segs = states
    .map((s) => `<span class="${cx('segments__seg', s !== 'upcoming' && `segments__seg--${s}`)}"></span>`)
    .join('')
  return `<div class="segments" role="img" aria-label="Question ${esc(current)} of ${esc(states.length)}">${segs}</div>`
}

/** Onboarding steps: finished steps in primary, the current step in the shared current style. */
export function stepSegments(total: number, current: number): string {
  const segs = Array.from({ length: total }, (_, i) =>
    `<span class="${cx('segments__seg', i < current - 1 && 'segments__seg--done-primary', i === current - 1 && 'segments__seg--current')}"></span>`,
  ).join('')
  return `<div class="segments" role="img" aria-label="Step ${esc(current)} of ${esc(total)}">${segs}</div>`
}

/** Ring around trusted control markup (hold progress). Set `--progress` (0-1) on the wrapper to draw it. */
export function progressRing(inner: string, size = 44): string {
  return (
    `<span class="ring" style="width:${size}px;height:${size}px">${inner}` +
    `<svg class="ring__svg" viewBox="0 0 44 44" aria-hidden="true"><circle class="ring__value" cx="22" cy="22" r="20" fill="none" stroke-width="2" pathLength="100"/></svg></span>`
  )
}

export type StreakDay = 'done' | 'today' | 'future' | 'missed' | 'off'
const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const DAY_WORDS: Record<StreakDay, string> = {
  done: 'done',
  today: 'today, not yet',
  future: 'coming up',
  missed: 'missed',
  off: 'day off',
}

export function streakLabel(count: number, days: StreakDay[]): string {
  const lead = count === 1 ? '1 day in a row' : `${count} days in a row`
  const week = days.map((d, i) => `${DAY_NAMES[i]} ${DAY_WORDS[d]}`).join(', ')
  return `${lead}. This week: ${week}.`
}

/** DESIGN 13.24. Monday-first, 7 entries. */
export function streakRow(count: number, days: StreakDay[], band1 = false): string {
  const cells = days
    .slice(0, 7)
    .map((d, i) => {
      const glyph = d === 'done' ? icon(Check, { size: 16 }) : ''
      const dotCls = cx('streak__dot', d !== 'future' && `streak__dot--${d}`)
      return `<span class="streak__day"><span class="${dotCls}">${glyph}</span><span class="streak__label">${DAY_LETTERS[i]}</span></span>`
    })
    .join('')
  return `<div class="${cx('streak', band1 && 'streak--b1')}" role="img" aria-label="${esc(streakLabel(count, days))}">${cells}</div>`
}

/** "K7MP2QXR" -> "K7MP 2QXR" (two groups of 4 for reading aloud). */
export function groupCode(code: string): string {
  const c = code.toUpperCase()
  return c.length === 8 ? `${c.slice(0, 4)} ${c.slice(4)}` : c
}

/** DESIGN 13.27. `meta` is trusted markup (countdown + New code button) placed under the code. */
export function codeDisplay(code: string, meta = ''): string {
  const spelled = [...code.toUpperCase()].join(' ')
  return `<div class="code-display"><span class="code-display__code" aria-hidden="true">${esc(groupCode(code))}</span><span class="visually-hidden">${esc(spelled)}</span>${meta ? `<div class="code-display__meta">${meta}</div>` : ''}</div>`
}
