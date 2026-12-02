/** Geometric shape tokens for logic questions and answer choices (DESIGN 8: functional graphics only). */
import type { ShapeKind, ShapeTone, ShapeToken } from '../logic/types'
import { shapeName } from '../logic/bank/logic'

const TONE_VAR: Record<ShapeTone, string> = {
  math: 'var(--math)',
  words: 'var(--words)',
  reading: 'var(--reading)',
  logic: 'var(--logic)',
  ink: 'var(--ink)',
}

/** The shape path inside a 48 × 48 box, centred on (cx, cy). */
function shapePath(shape: ShapeKind, cx: number, cy: number, r: number): string {
  switch (shape) {
    case 'circle':
      return `<circle cx="${cx}" cy="${cy}" r="${r}"/>`
    case 'square':
      return `<rect x="${cx - r * 0.86}" y="${cy - r * 0.86}" width="${r * 1.72}" height="${r * 1.72}" rx="2"/>`
    case 'triangle':
      return `<path d="M ${cx} ${cy - r} L ${cx + r * 0.98} ${cy + r * 0.78} L ${cx - r * 0.98} ${cy + r * 0.78} Z"/>`
    case 'diamond':
      return `<path d="M ${cx} ${cy - r} L ${cx + r * 0.85} ${cy} L ${cx} ${cy + r} L ${cx - r * 0.85} ${cy} Z"/>`
    case 'hexagon': {
      const pts = Array.from({ length: 6 }, (_, i) => {
        const a = (Math.PI / 3) * i
        return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`
      })
      return `<path d="M ${pts.join(' L ')} Z"/>`
    }
  }
}

/** One token as a <g>, sized by r. */
export function shapeGroup(t: ShapeToken, cx: number, cy: number, r: number): string {
  const color = TONE_VAR[t.tone]
  const paint = t.filled ? `fill="${color}" stroke="${color}" stroke-width="2"` : `fill="var(--surface)" stroke="${color}" stroke-width="3"`
  return `<g ${paint} stroke-linejoin="round">${shapePath(t.shape, cx, cy, r)}</g>`
}

/** A standalone 48 px shape for answer choices (the button carries the name). */
export function shapeSvg(t: ShapeToken, size = 48): string {
  return `<svg class="kid-shape" viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true" focusable="false">${shapeGroup(t, 24, 24, 19)}</svg>`
}

/** Dashed gap with a question mark. */
export function gapGroup(cx: number, cy: number, r: number): string {
  return (
    `<rect x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" rx="6" fill="none" stroke="var(--line-strong)" stroke-width="2" stroke-dasharray="5 4"/>` +
    `<text x="${cx}" y="${cy + r * 0.38}" text-anchor="middle" font-size="${r * 1.1}" font-weight="700" fill="var(--ink-2)">?</text>`
  )
}

export { shapeName }
