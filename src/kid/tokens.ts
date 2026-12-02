/**
 * Pure parsing of the visual tokens that src/logic/questions.ts emits:
 *   "dots:2 + dots:3"                        -> dot clusters with an operator
 *   "shape:circle:orange shape:square:sky ?" -> shapes with a blank to fill
 *   "2 4 6 8 ?"                              -> number tiles
 */

export type ShapeName = 'circle' | 'square' | 'triangle' | 'diamond'
export type ColorName = 'orange' | 'green' | 'sun' | 'sky' | 'brown'

export type VisualItem =
  | { readonly kind: 'dots'; readonly count: number }
  | { readonly kind: 'op'; readonly text: string }
  | { readonly kind: 'shape'; readonly shape: ShapeName; readonly color: ColorName }
  | { readonly kind: 'num'; readonly text: string }
  | { readonly kind: 'blank' }

const SHAPES: readonly string[] = ['circle', 'square', 'triangle', 'diamond']
const COLORS: readonly string[] = ['orange', 'green', 'sun', 'sky', 'brown']
const OPERATORS: readonly string[] = ['+', '-', '−', '×', '÷', '=']
const OP_WORDS: Record<string, string> = { '+': 'plus', '-': 'minus', '−': 'minus', '×': 'times', '÷': 'divided by', '=': 'equals' }
const COLOR_WORDS: Record<string, string> = { sun: 'yellow', sky: 'blue' }
export const BLANK_MARK = '_____'
const MAX_DOTS = 20

export function parseShapeToken(token: string): { shape: ShapeName; color: ColorName } | null {
  const [kind, shape, color, ...rest] = token.split(':')
  if (kind !== 'shape' || rest.length > 0 || !shape || !color) return null
  if (!SHAPES.includes(shape) || !COLORS.includes(color)) return null
  return { shape: shape as ShapeName, color: color as ColorName }
}

function parseToken(token: string): VisualItem {
  const shape = parseShapeToken(token)
  if (shape) return { kind: 'shape', ...shape }
  const dots = /^dots:(\d{1,3})$/.exec(token)
  if (dots) return { kind: 'dots', count: Math.min(MAX_DOTS, Number(dots[1])) }
  if (token === '?') return { kind: 'blank' }
  if (OPERATORS.includes(token)) return { kind: 'op', text: token }
  return { kind: 'num', text: token }
}

export function parseVisual(visual: string): VisualItem[] {
  return visual.split(/\s+/).filter(Boolean).map(parseToken)
}

export function shapeWords(shape: ShapeName, color: ColorName): string {
  return `${COLOR_WORDS[color] ?? color} ${shape}`
}

/** Plain-language description for screen readers. */
export function describeVisual(items: readonly VisualItem[]): string {
  return items
    .map((item) => {
      switch (item.kind) {
        case 'dots':
          return `${item.count} ${item.count === 1 ? 'dot' : 'dots'}`
        case 'op':
          return OP_WORDS[item.text] ?? item.text
        case 'shape':
          return shapeWords(item.shape, item.color)
        case 'num':
          return item.text
        case 'blank':
          return 'what comes next'
      }
    })
    .join(', ')
}

/** Split a prompt around the blank marker so each part can be escaped separately. */
export function splitBlank(prompt: string): string[] {
  return prompt.split(BLANK_MARK)
}
