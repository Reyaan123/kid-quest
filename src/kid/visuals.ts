/**
 * Question visuals as SVG (PRODUCT 14.1, DESIGN v2): ink strokes, the --play-* content palette for things to
 * count or compare (never the right/wrong, action or minutes colours), up to 340 px wide.
 *
 * The accessible name describes the picture without giving away the value the question asks for
 * ("Dots to count", "A clock face"), child critique 25. The parent's activity log gets the full
 * description from `visualWords`.
 */
import { esc } from '../shared/dom'
import type { ShapeToken, Visual } from '../logic/types'
import { gapGroup, shapeGroup, shapeName } from './shapes'

const DOT_R = 18
const DOT_GAP = 46
const DOT = 'var(--play-teal)'
const COUNT_FILL = 'var(--play-purple)'
const MARK = 'var(--play-pink)'

function svg(w: number, h: number, label: string, body: string, cls = ''): string {
  return `<svg class="kid-visual ${cls}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" style="--vw:${w}px">${body}</svg>`
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

function dot(cx: number, cy: number, taken: boolean): string {
  if (!taken) return `<circle cx="${cx}" cy="${cy}" r="${DOT_R}" fill="${DOT}"/>`
  const d = DOT_R * 0.72
  return (
    `<circle cx="${cx}" cy="${cy}" r="${DOT_R - 1.5}" fill="var(--surface)" stroke="var(--play-slate)" stroke-width="3" stroke-dasharray="5 4"/>` +
    `<line x1="${cx - d}" y1="${cy + d}" x2="${cx + d}" y2="${cy - d}" stroke="var(--play-slate)" stroke-width="3" stroke-linecap="round"/>`
  )
}

/** Up to 10 dots in rows of 5; the last `taken` are drawn hollow and crossed out (subtraction). */
function dotGroup(n: number, x0: number, y0: number, taken = 0): { body: string; w: number; h: number } {
  const cols = Math.min(5, Math.max(1, n))
  const rows = Math.max(1, Math.ceil(n / 5))
  const body = Array.from({ length: n }, (_, i) => dot(x0 + DOT_R + (i % 5) * DOT_GAP, y0 + DOT_R + Math.floor(i / 5) * DOT_GAP, i >= n - taken)).join('')
  return { body, w: (cols - 1) * DOT_GAP + 2 * DOT_R, h: (rows - 1) * DOT_GAP + 2 * DOT_R }
}

function dots(groups: readonly number[], taken = 0): string {
  const counts = groups.slice(0, 2).map((n) => Math.min(10, Math.max(0, n)))
  if (groups.length === 1 && (groups[0] ?? 0) > 10) return dots([10, (groups[0] ?? 10) - 10])
  const parts: string[] = []
  let x = 4
  let h = 0
  counts.forEach((n, i) => {
    if (i > 0) {
      parts.push(`<text x="${x + 14}" y="__PLUS_Y__" text-anchor="middle" font-size="30" font-weight="700" fill="var(--ink-2)">+</text>`)
      x += 40
    }
    const g = dotGroup(n, x, 4, i === 0 ? Math.min(taken, n) : 0)
    parts.push(g.body)
    x += g.w + 12
    h = Math.max(h, g.h)
  })
  const body = parts.join('').replace(/__PLUS_Y__/g, String(4 + h / 2 + 10))
  const label = taken > 0 ? `${plural(counts[0] ?? 0, 'dot')}, take away ${taken}` : counts.length === 2 ? 'Two groups of dots' : 'Dots to count'
  return svg(Math.max(60, x - 12 + 4), h + 8, label, body)
}

function tenframe(filled: number): string {
  const cell = 52
  const cells = Array.from({ length: 10 }, (_, i) => {
    const x = 2 + (i % 5) * cell
    const y = 2 + Math.floor(i / 5) * cell
    const inner = i < filled ? `<circle cx="${x + cell / 2}" cy="${y + cell / 2}" r="17" fill="${DOT}"/>` : ''
    return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="var(--surface)" stroke="var(--ink)" stroke-width="2"/>${inner}`
  }).join('')
  return svg(cell * 5 + 4, cell * 2 + 4, 'A ten-frame with some spaces filled', cells)
}

function clock(h: number, m: number): string {
  const c = 90
  const marks = Array.from({ length: 12 }, (_, i) => {
    const a = ((i + 1) / 12) * 2 * Math.PI - Math.PI / 2
    return `<text x="${(c + 64 * Math.cos(a)).toFixed(1)}" y="${(c + 64 * Math.sin(a) + 6).toFixed(1)}" text-anchor="middle" font-size="18" font-weight="600" fill="var(--ink)">${i + 1}</text>`
  }).join('')
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * 2 * Math.PI
    const r1 = i % 5 === 0 ? 76 : 80
    return `<line x1="${(c + r1 * Math.sin(a)).toFixed(1)}" y1="${(c - r1 * Math.cos(a)).toFixed(1)}" x2="${(c + 84 * Math.sin(a)).toFixed(1)}" y2="${(c - 84 * Math.cos(a)).toFixed(1)}" stroke="var(--ink-4)" stroke-width="${i % 5 === 0 ? 2 : 1}"/>`
  }).join('')
  const hourA = (((h % 12) + m / 60) / 12) * 2 * Math.PI
  const minA = (m / 60) * 2 * Math.PI
  const hand = (a: number, len: number, w: number, color: string) =>
    `<line x1="${c}" y1="${c}" x2="${(c + len * Math.sin(a)).toFixed(1)}" y2="${(c - len * Math.cos(a)).toFixed(1)}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`
  return svg(
    180,
    180,
    'A clock face',
    `<circle cx="${c}" cy="${c}" r="86" fill="var(--surface)" stroke="var(--ink)" stroke-width="3"/>${ticks}${marks}${hand(hourA, 42, 7, 'var(--ink)')}${hand(minA, 66, 4, 'var(--ink)')}<circle cx="${c}" cy="${c}" r="6" fill="var(--ink)"/>`,
    'kid-visual--square',
  )
}

function fraction(shape: 'bar' | 'circle', parts: number, shaded: number): string {
  const label = shape === 'bar' ? 'A bar cut into parts, some shaded' : 'A circle cut into parts, some shaded'
  if (shape === 'bar') {
    const w = 300
    const pw = w / parts
    const cells = Array.from({ length: parts }, (_, i) => `<rect x="${2 + i * pw}" y="2" width="${pw}" height="64" fill="${i < shaded ? COUNT_FILL : 'var(--surface)'}" stroke="var(--ink)" stroke-width="2"/>`).join('')
    return svg(w + 4, 68, label, cells)
  }
  const c = 70
  const r = 66
  const slices = Array.from({ length: parts }, (_, i) => {
    const a0 = (i / parts) * 2 * Math.PI - Math.PI / 2
    const a1 = ((i + 1) / parts) * 2 * Math.PI - Math.PI / 2
    const large = a1 - a0 > Math.PI ? 1 : 0
    const p = (a: number) => `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`
    return `<path d="M ${c} ${c} L ${p(a0)} A ${r} ${r} 0 ${large} 1 ${p(a1)} Z" fill="${i < shaded ? COUNT_FILL : 'var(--surface)'}" stroke="var(--ink)" stroke-width="2"/>`
  }).join('')
  return svg(140, 140, label, slices, 'kid-visual--square')
}

function array(rows: number, cols: number): string {
  const g = 34
  const body = Array.from({ length: rows * cols }, (_, i) => `<circle cx="${18 + (i % cols) * g}" cy="${18 + Math.floor(i / cols) * g}" r="13" fill="${DOT}"/>`).join('')
  return svg(cols * g + 2, rows * g + 2, 'Rows of dots', body)
}

function numberline(from: number, to: number, step: number, mark?: number): string {
  const n = Math.max(1, Math.round((to - from) / step))
  const w = 320
  const x = (v: number) => 14 + ((v - from) / (to - from)) * (w - 28)
  const ticks = Array.from({ length: n + 1 }, (_, i) => {
    const v = from + i * step
    return `<line x1="${x(v)}" y1="28" x2="${x(v)}" y2="44" stroke="var(--ink)" stroke-width="2"/><text x="${x(v)}" y="68" text-anchor="middle" font-size="17" font-weight="600" fill="var(--ink)">${v}</text>`
  }).join('')
  const dotMark = mark !== undefined ? `<circle cx="${x(mark)}" cy="36" r="9" fill="${MARK}"/>` : ''
  return svg(w, 76, mark !== undefined ? 'A number line with a point on it' : 'A number line', `<line x1="14" y1="36" x2="${w - 14}" y2="36" stroke="var(--ink)" stroke-width="2"/>${ticks}${dotMark}`)
}

function shapesRow(items: readonly ShapeToken[], blank?: number): string {
  const step = 56
  const body = items.map((t, i) => (i === blank ? gapGroup(28 + i * step, 28, 22) : shapeGroup(t, 28 + i * step, 28, 20))).join('')
  const names = items.map((t, i) => (i === blank ? 'then a gap' : shapeName(t))).join(', ')
  return svg(items.length * step, 56, names, body, 'kid-visual--row')
}

function grid(cells: readonly (ShapeToken | null)[]): string {
  const cell = 72
  const body = cells
    .map((t, i) => {
      const cx = 2 + (i % 3) * cell + cell / 2
      const cy = 2 + Math.floor(i / 3) * cell + cell / 2
      const box = `<rect x="${cx - cell / 2 + 2}" y="${cy - cell / 2 + 2}" width="${cell - 4}" height="${cell - 4}" rx="10" fill="var(--surface)"/>`
      return box + (t ? shapeGroup(t, cx, cy, 22) : gapGroup(cx, cy, 22))
    })
    .join('')
  const rows = [0, 1, 2].map((r) => `Row ${r + 1}: ${cells.slice(r * 3, r * 3 + 3).map((t) => (t ? shapeName(t) : 'gap')).join(', ')}`).join('. ')
  return svg(cell * 3 + 4, cell * 3 + 4, `A 3 by 3 grid. ${rows}.`, body, 'kid-visual--grid')
}

function rect(w: number, h: number, unit: string): string {
  const scale = Math.min(240 / w, 130 / h)
  const W = w * scale
  const H = h * scale
  const lines = [
    ...Array.from({ length: w - 1 }, (_, i) => `<line x1="${40 + (i + 1) * scale}" y1="10" x2="${40 + (i + 1) * scale}" y2="${10 + H}" stroke="var(--line)" stroke-width="1"/>`),
    ...Array.from({ length: h - 1 }, (_, i) => `<line x1="40" y1="${10 + (i + 1) * scale}" x2="${40 + W}" y2="${10 + (i + 1) * scale}" stroke="var(--line)" stroke-width="1"/>`),
  ].join('')
  const body =
    `<rect x="40" y="10" width="${W}" height="${H}" fill="var(--play-teal-tint)"/>${lines}` +
    `<rect x="40" y="10" width="${W}" height="${H}" fill="none" stroke="var(--ink)" stroke-width="2"/>` +
    `<text x="${40 + W / 2}" y="${10 + H + 24}" text-anchor="middle" font-size="17" font-weight="600" fill="var(--ink)">${w} ${esc(unit)}</text>` +
    `<text x="32" y="${10 + H / 2 + 6}" text-anchor="end" font-size="17" font-weight="600" fill="var(--ink)">${h} ${esc(unit)}</text>`
  return svg(40 + W + 10, H + 44, `A rectangle ${w} ${unit} long and ${h} ${unit} wide`, body)
}

function parseBalance(s: string): [ShapeToken['shape'], number] {
  const [shape, n] = s.split(':')
  const kinds: ShapeToken['shape'][] = ['circle', 'square', 'triangle', 'diamond', 'hexagon']
  return [kinds.find((k) => k === shape) ?? 'circle', Math.max(1, Math.min(6, Number(n) || 1))]
}

function balance(left: string, right: string): string {
  const [ls, ln] = parseBalance(left)
  const [rs, rn] = parseBalance(right)
  const pan = (shape: ShapeToken['shape'], n: number, cx: number, tone: ShapeToken['tone']) =>
    Array.from({ length: n }, (_, i) => shapeGroup({ shape, tone, filled: true }, cx - ((n - 1) * 26) / 2 + i * 26, 52, 11)).join('') +
    `<line x1="${cx - 70}" y1="68" x2="${cx + 70}" y2="68" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>`
  const body =
    pan(ls, ln, 80, 'math') +
    pan(rs, rn, 240, 'logic') +
    `<line x1="80" y1="68" x2="240" y2="68" stroke="var(--ink)" stroke-width="3"/>` +
    `<path d="M 160 68 L 146 120 L 174 120 Z" fill="var(--ink)"/><line x1="120" y1="122" x2="200" y2="122" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>`
  return svg(320, 128, `A balance: ${plural(ln, ls)} weigh the same as ${plural(rn, rs)}`, body)
}

export function visualHtml(v: Visual): string {
  switch (v.kind) {
    case 'dots':
      return dots(v.groups, v.taken ?? 0)
    case 'tenframe':
      return tenframe(v.filled)
    case 'clock':
      return clock(v.h, v.m)
    case 'fraction':
      return fraction(v.shape, v.parts, v.shaded)
    case 'array':
      return array(v.rows, v.cols)
    case 'numberline':
      return numberline(v.from, v.to, v.step, v.mark)
    case 'shapes':
      return shapesRow(v.items, v.blank)
    case 'grid':
      return grid(v.cells)
    case 'rect':
      return rect(v.w, v.h, v.unit)
    case 'balance':
      return balance(v.left, v.right)
  }
}

/** Full words for the parent's activity detail (API 8.5: visual-only prompts need words). Includes the values. */
export function visualWords(v: Visual): string {
  switch (v.kind) {
    case 'dots': {
      const [a = 0, b] = v.groups
      if (v.taken) return `${plural(a, 'dot')}, take away ${v.taken}`
      return b === undefined ? plural(a, 'dot') : `${plural(a, 'dot')} and ${plural(b, 'dot')}`
    }
    case 'tenframe':
      return `A ten-frame with ${v.filled} of 10 spaces filled`
    case 'clock':
      return `A clock showing ${v.h}:${String(v.m).padStart(2, '0')}`
    case 'fraction':
      return `A ${v.shape} cut into ${v.parts} equal parts, ${v.shaded} shaded`
    case 'array':
      return `${plural(v.rows, 'row')} of ${plural(v.cols, 'dot')}`
    case 'numberline':
      return `A number line from ${v.from} to ${v.to}${v.mark !== undefined ? `, marked at ${v.mark}` : ''}`
    default: {
      const label = /aria-label="([^"]*)"/.exec(visualHtml(v))?.[1] ?? ''
      return label.replace(/&amp;/g, '&').replace(/&#39;/g, '’').replace(/&quot;/g, '"')
    }
  }
}
