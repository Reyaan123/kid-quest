/** Turns parsed visual tokens and question text into safe HTML for the quest screen. */
import { esc } from '../shared/dom'
import { dotsSvg, shapeSvg } from './kidArt'
import { describeVisual, parseShapeToken, parseVisual, shapeWords, splitBlank, type VisualItem } from './tokens'

function itemHtml(item: VisualItem): string {
  switch (item.kind) {
    case 'dots':
      return `<span class="vis-dots">${dotsSvg(item.count)}</span>`
    case 'op':
      return `<span class="vis-op">${esc(item.text)}</span>`
    case 'shape':
      return `<span class="vis-tile">${shapeSvg(item.shape, item.color, 44)}</span>`
    case 'num':
      return `<span class="vis-tile vis-num">${esc(item.text)}</span>`
    case 'blank':
      return '<span class="vis-tile vis-blank">?</span>'
  }
}

/** The picture above a question prompt. */
export function visualHtml(visual: string): string {
  const items = parseVisual(visual)
  if (items.length === 0) return ''
  return `<div class="visual" role="img" aria-label="${esc(describeVisual(items))}">${items.map(itemHtml).join('')}</div>`
}

/** Prompt text with every "_____" shown as a styled gap. */
export function promptHtml(prompt: string): string {
  return splitBlank(prompt)
    .map((part) => esc(part))
    .join('<span class="gap" aria-label="blank"></span>')
}

export interface ChoiceFace {
  /** Inner HTML for the button. */
  readonly inner: string
  /** Accessible name; null when the visible text is already enough. */
  readonly label: string | null
  readonly isShape: boolean
}

/** Shape tokens render as shapes (with a spoken colour name); anything else is text. */
export function choiceFace(choice: string): ChoiceFace {
  const shape = parseShapeToken(choice)
  if (!shape) return { inner: esc(choice), label: null, isShape: false }
  return { inner: shapeSvg(shape.shape, shape.color, 52), label: shapeWords(shape.shape, shape.color), isShape: true }
}

/** Human-readable text for a choice, used in feedback ("It was …"). */
export function choiceText(choice: string): string {
  const shape = parseShapeToken(choice)
  return shape ? shapeWords(shape.shape, shape.color) : choice
}
