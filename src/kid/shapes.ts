/**
 * Geometric shape tokens for logic questions and answer choices (DESIGN 8, v2: the --play-* content
 * palette, never right-green, wrong-red, action-indigo or minutes-orange).
 *
 * The bank names each tone with a colour word (TONE_WORD: "blue hexagon"), and the drawing must match
 * the word a child reads or hears, so the colour is chosen from the word, not the tone id.
 */
import type { ShapeKind, ShapeTone, ShapeToken } from '../logic/types'
import { shapeName, TONE_WORD } from '../logic/bank/logic'

/** Colour word -> paint. "green" and "orange" use child-app content colours a 5-year-old names that way, never the Words teal or the minutes orange (child critique N11, N22). */
const WORD_PAINT: Readonly<Record<string, string>> = {
  blue: 'var(--math)',
  teal: 'var(--play-teal)',
  pink: 'var(--play-pink)',
  purple: 'var(--play-purple)',
  gray: 'var(--play-slate)',
  grey: 'var(--play-slate)',
  green: 'var(--k-shape-green, #3f8f1f)',
  orange: 'var(--k-shape-orange, #e8590c)',
  black: 'var(--ink)',
}

export function tonePaint(tone: ShapeTone): string {
  return WORD_PAINT[TONE_WORD[tone]] ?? 'var(--play-slate)'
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
  const color = tonePaint(t.tone)
  const paint = t.filled ? `fill="${color}" stroke="${color}" stroke-width="2"` : `fill="var(--surface)" stroke="${color}" stroke-width="3.5"`
  return `<g ${paint} stroke-linejoin="round">${shapePath(t.shape, cx, cy, r)}</g>`
}

/** A standalone 48 px shape for answer choices (the button carries the name). */
export function shapeSvg(t: ShapeToken, size = 72): string {
  return `<svg class="kid-shape" viewBox="0 0 48 48" width="${size}" height="${size}" aria-hidden="true" focusable="false">${shapeGroup(t, 24, 24, 19)}</svg>`
}

/** Dashed gap with a question mark. */
export function gapGroup(cx: number, cy: number, r: number): string {
  return (
    `<rect x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" rx="${r * 0.3}" fill="var(--fill)" stroke="var(--ink-3)" stroke-width="2" stroke-dasharray="5 4"/>` +
    `<text x="${cx}" y="${cy + r * 0.38}" text-anchor="middle" font-size="${r * 1.1}" font-weight="700" fill="var(--ink-2)">?</text>`
  )
}

export { shapeName }
