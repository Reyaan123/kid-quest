/**
 * Question visuals as SVG (PRODUCT 14.1, DESIGN 8): 2 px ink strokes, jar amber for counting things,
 * subject colours for parts, max 320 × 200, role="img" with a plain-words label.
 */
import { esc } from '../shared/dom'
import type { ShapeToken, Visual } from '../logic/types'
import { gapGroup, shapeGroup, shapeName } from './shapes'

const DOT_R = 13
const DOT_GAP = 32

function svg(w: number, h: number, label: string, body: string, cls = ''): string {
  return `<svg class="kid-visual ${cls}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" style="--vw:${w}px">${body}</svg>`
}

const dot = (cx: number, cy: number): string => `<circle cx="${cx}" cy="${cy}" r="${DOT_R}" fill="var(--jar)" stroke="var(--jar-edge)" stroke-width="2"/>`

/** A group of up to 10 dots in rows of 5. Returns markup and width. */
function dotGroup(n: number, x0: number, y0: number): { body: string; w: number; h: number } {
  const cols = Math.min(5, Math.max(1, n))
  const rows = Math.ceil(n / 5)
  const body = Array.from({ length: n }, (_, i) => dot(x0 + DOT_R + (i % 5) * DOT_GAP, y0 + DOT_R + Math.floor(i / 5) * DOT_GAP)).join('')
  return { body, w: (cols - 1) * DOT_GAP + 2 * DOT_R, h: (rows - 1) * DOT_GAP + 2 * DOT_R }
}

function dots(groups: readonly number[]): string {
  const parts: string[] = []
  let x = 4
  let h = 0
  for (const n of groups.slice(0, 2)) {
    const g = dotGroup(Math.min(10, Math.max(0, n)), x, 4)
    parts.push(g.body)
    x += g.w + 36
    h = Math.max(h, g.h)
  }
  const label = groups.length === 2 ? `${groups[0]} dots and ${groups[1]} dots` : `${groups[0] ?? 0} dots`
  const many = groups.length === 1 && (groups[0] ?? 0) > 10
  if (many) return dots([10, (groups[0] ?? 10) - 10]).replace(/aria-label="[^"]*"/, `aria-label="${groups[0]} dots"`)
  return svg(Math.max(60, x - 36 + 4), h + 8, label, parts.join(''))
}

function tenframe(filled: number): string {
  const cell = 44
  const cells = Array.from({ length: 10 }, (_, i) => {
    const x = 2 + (i % 5) * cell
    const y = 2 + Math.floor(i / 5) * cell
    const inner = i < filled ? `<circle cx="${x + cell / 2}" cy="${y + cell / 2}" r="14" fill="var(--jar)" stroke="var(--jar-edge)" stroke-width="2"/>` : ''
    return `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="var(--surface)" stroke="var(--ink)" stroke-width="2"/>${inner}`
  }).join('')
  return svg(cell * 5 + 4, cell * 2 + 4, `A ten-frame with ${filled} of 10 spaces filled`, cells)
}

function clock(h: number, m: number): string {
  const c = 90
  const marks = Array.from({ length: 12 }, (_, i) => {
    const a = ((i + 1) / 12) * 2 * Math.PI - Math.PI / 2
    return `<text x="${(c + 66 * Math.cos(a)).toFixed(1)}" y="${(c + 66 * Math.sin(a) + 6).toFixed(1)}" text-anchor="middle" font-size="17" font-weight="700" fill="var(--ink)">${i + 1}</text>`
  }).join('')
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const a = (i / 60) * 2 * Math.PI
    const r1 = i % 5 === 0 ? 76 : 80
    return `<line x1="${(c + r1 * Math.sin(a)).toFixed(1)}" y1="${(c - r1 * Math.cos(a)).toFixed(1)}" x2="${(c + 84 * Math.sin(a)).toFixed(1)}" y2="${(c - 84 * Math.cos(a)).toFixed(1)}" stroke="var(--line-strong)" stroke-width="${i % 5 === 0 ? 2 : 1}"/>`
  }).join('')
  const hourA = (((h % 12) + m / 60) / 12) * 2 * Math.PI
  const minA = (m / 60) * 2 * Math.PI
  const hand = (a: number, len: number, w: number) =>
    `<line x1="${c}" y1="${c}" x2="${(c + len * Math.sin(a)).toFixed(1)}" y2="${(c - len * Math.cos(a)).toFixed(1)}" stroke="var(--ink)" stroke-width="${w}" stroke-linecap="round"/>`
  const label = `A clock showing ${h}:${String(m).padStart(2, '0')}`
  return svg(180, 180, label, `<circle cx="${c}" cy="${c}" r="86" fill="var(--surface)" stroke="var(--ink)" stroke-width="3"/>${ticks}${marks}${hand(hourA, 42, 7)}${hand(minA, 66, 4)}<circle cx="${c}" cy="${c}" r="6" fill="var(--ink)"/>`, 'kid-visual--square')
}

function fraction(shape: 'bar' | 'circle', parts: number, shaded: number): string {
  if (shape === 'bar') {
    const w = 280
    const pw = w / parts
    const cells = Array.from({ length: parts }, (_, i) => `<rect x="${2 + i * pw}" y="2" width="${pw}" height="64" fill="${i < shaded ? 'var(--math)' : 'var(--surface)'}" stroke="var(--ink)" stroke-width="2"/>`).join('')
    return svg(w + 4, 68, `A bar cut into ${parts} equal parts, ${shaded} shaded`, cells)
  }
  const c = 70
  const r = 66
  const slices = Array.from({ length: parts }, (_, i) => {
    const a0 = (i / parts) * 2 * Math.PI - Math.PI / 2
    const a1 = ((i + 1) / parts) * 2 * Math.PI - Math.PI / 2
    const large = a1 - a0 > Math.PI ? 1 : 0
    const p = (a: number) => `${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`
    return `<path d="M ${c} ${c} L ${p(a0)} A ${r} ${r} 0 ${large} 1 ${p(a1)} Z" fill="${i < shaded ? 'var(--math)' : 'var(--surface)'}" stroke="var(--ink)" stroke-width="2"/>`
  }).join('')
  return svg(140, 140, `A circle cut into ${parts} equal parts, ${shaded} shaded`, slices, 'kid-visual--square')
}

function array(rows: number, cols: number): string {
  const g = 30
  const body = Array.from({ length: rows * cols }, (_, i) => `<circle cx="${16 + (i % cols) * g}" cy="${16 + Math.floor(i / cols) * g}" r="11" fill="var(--math)"/>`).join('')
  return svg(cols * g + 2, rows * g + 2, `${rows} rows of ${cols} dots`, body)
}

function numberline(from: number, to: number, step: number, mark?: number): string {
  const n = Math.max(1, Math.round((to - from) / step))
  const w = 300
  const x = (v: number) => 10 + ((v - from) / (to - from)) * (w - 20)
  const ticks = Array.from({ length: n + 1 }, (_, i) => {
    const v = from + i * step
    return `<line x1="${x(v)}" y1="28" x2="${x(v)}" y2="44" stroke="var(--ink)" stroke-width="2"/><text x="${x(v)}" y="66" text-anchor="middle" font-size="16" fill="var(--ink)">${v}</text>`
  }).join('')
  const dotMark = mark !== undefined ? `<circle cx="${x(mark)}" cy="36" r="8" fill="var(--jar)" stroke="var(--jar-edge)" stroke-width="2"/>` : ''
  return svg(w, 72, `A number line from ${from} to ${to}`, `<line x1="10" y1="36" x2="${w - 10}" y2="36" stroke="var(--ink)" stroke-width="2"/>${ticks}${dotMark}`)
}

function shapesRow(items: readonly ShapeToken[], blank?: number): string {
  const step = 50
  const body = items.map((t, i) => (i === blank ? gapGroup(25 + i * step, 25, 20) : shapeGroup(t, 25 + i * step, 25, 18))).join('')
  const names = items.map((t, i) => (i === blank ? 'then a gap' : shapeName(t))).join(', ')
  return svg(items.length * step, 50, names, body, 'kid-visual--row')
}

function grid(cells: readonly (ShapeToken | null)[]): string {
  const cell = 64
  const body = cells
    .map((t, i) => {
      const cx = 2 + (i % 3) * cell + cell / 2
      const cy = 2 + Math.floor(i / 3) * cell + cell / 2
      const box = `<rect x="${cx - cell / 2}" y="${cy - cell / 2}" width="${cell}" height="${cell}" fill="var(--surface)" stroke="var(--line-strong)" stroke-width="1.5"/>`
      return box + (t ? shapeGroup(t, cx, cy, 20) : gapGroup(cx, cy, 20))
    })
    .join('')
  const rows = [0, 1, 2].map((r) => `Row ${r + 1}: ${cells.slice(r * 3, r * 3 + 3).map((t) => (t ? shapeName(t) : 'gap')).join(', ')}`).join('. ')
  return svg(cell * 3 + 4, cell * 3 + 4, `A 3 by 3 grid. ${rows}.`, body, 'kid-visual--square')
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
    `<rect x="40" y="10" width="${W}" height="${H}" fill="var(--math-tint)"/>${lines}` +
    `<rect x="40" y="10" width="${W}" height="${H}" fill="none" stroke="var(--ink)" stroke-width="2"/>` +
    `<text x="${40 + W / 2}" y="${10 + H + 24}" text-anchor="middle" font-size="17" font-weight="700" fill="var(--ink)">${w} ${esc(unit)}</text>` +
    `<text x="32" y="${10 + H / 2 + 6}" text-anchor="end" font-size="17" font-weight="700" fill="var(--ink)">${h} ${esc(unit)}</text>`
  return svg(40 + W + 10, H + 44, `A rectangle ${w} ${unit} long and ${h} ${unit} wide`, body)
}

function balance(left: string, right: string): string {
  const parse = (s: string): [ShapeToken['shape'], number] => {
    const [shape, n] = s.split(':')
    const kinds: ShapeToken['shape'][] = ['circle', 'square', 'triangle', 'diamond', 'hexagon']
    return [kinds.find((k) => k === shape) ?? 'circle', Math.max(1, Math.min(6, Number(n) || 1))]
  }
  const [ls, ln] = parse(left)
  const [rs, rn] = parse(right)
  const pan = (shape: ShapeToken['shape'], n: number, cx: number, tone: ShapeToken['tone']) =>
    Array.from({ length: n }, (_, i) => shapeGroup({ shape, tone, filled: true }, cx - ((n - 1) * 26) / 2 + i * 26, 52, 11)).join('') +
    `<line x1="${cx - 70}" y1="68" x2="${cx + 70}" y2="68" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>`
  const body =
    pan(ls, ln, 80, 'math') +
    pan(rs, rn, 240, 'logic') +
    `<line x1="80" y1="68" x2="240" y2="68" stroke="var(--ink)" stroke-width="3"/>` +
    `<path d="M 160 68 L 146 120 L 174 120 Z" fill="var(--ink)"/><line x1="120" y1="122" x2="200" y2="122" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/>`
  const word = (s: string, n: number) => `${n} ${s}${n === 1 ? '' : 's'}`
  return svg(320, 128, `A balance: ${word(ls, ln)} weigh the same as ${word(rs, rn)}`, body)
}

export function visualHtml(v: Visual): string {
  switch (v.kind) {
    case 'dots':
      return dots(v.groups)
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

/** Short text stand-in for the parent's activity detail (API 8.5: visual-only prompts need words). */
export function visualWords(v: Visual): string {
  const label = /aria-label="([^"]*)"/.exec(visualHtml(v))?.[1] ?? ''
  return label.replace(/&amp;/g, '&').replace(/&#39;/g, '’').replace(/&quot;/g, '"')
}
