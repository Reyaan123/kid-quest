import { Check, icon, Lightbulb, X } from '../icons'
import { esc } from '../dom'
import { attrs, cx, uid } from './attrs'
import { button } from './button'
import { openSheetCount } from './sheet'

export interface ChoiceItem {
  /** Visible text. For shape choices pass `svg` and use `text` as the accessible name. */
  text: string
  /** Trusted SVG markup (48 px shape) for logic shape choices. */
  svg?: string
}

export type ChoiceLayout = 'stack' | 'grid' | 'shapes'

/** Grid when every choice is 6 characters or fewer (numbers), stack otherwise. */
export function choiceLayout(items: ChoiceItem[]): ChoiceLayout {
  if (items.some((i) => i.svg)) return 'shapes'
  return items.length > 0 && items.every((i) => [...i.text].length <= 6) ? 'grid' : 'stack'
}

export interface ChoicesOptions {
  items: ChoiceItem[]
  /** id of the prompt element (role=group is labelled by it). */
  promptId: string
  layout?: ChoiceLayout
  /** Band 1 (K-1): 72 px stack choices. */
  band1?: boolean
}

/** DESIGN 13.18. Each choice is a <button data-choice="i">. Keys 1-4 are handled by bindChoiceKeys. */
export function answerChoices(o: ChoicesOptions): string {
  const layout = o.layout ?? choiceLayout(o.items)
  const buttons = o.items
    .map((item, i) => {
      const content = item.svg ? item.svg : `<span class="choice__text">${esc(item.text)}</span>`
      return `<button${attrs({
        type: 'button',
        class: 'choice',
        'data-choice': i,
        'aria-label': item.svg ? item.text : undefined,
      })}>${content}<span class="choice__mark" aria-hidden="true"></span></button>`
    })
    .join('')
  const cls = cx('choices', layout !== 'stack' && `choices--${layout}`, o.band1 && 'choices--b1')
  return `<div class="${cls}" role="group" aria-labelledby="${esc(o.promptId)}">${buttons}</div>`
}

/**
 * Apply the answered states: right, wrong-picked (with marks), the other wrong choices dim,
 * all disabled. The picked button gets aria-describedby -> feedback region.
 */
export function markAnswer(group: HTMLElement, picked: number, correct: number, feedbackId?: string): void {
  const choices = [...group.querySelectorAll<HTMLElement>('[data-choice]')]
  choices.forEach((el, i) => {
    el.setAttribute('aria-disabled', 'true')
    const mark = el.querySelector('.choice__mark')
    if (i === correct) {
      el.classList.add('choice--right')
      if (mark) mark.innerHTML = icon(Check, { size: 16 })
    } else if (i === picked) {
      el.classList.add('choice--wrong')
      if (mark) mark.innerHTML = icon(X, { size: 16 })
    } else {
      el.classList.add('choice--dim')
    }
  })
  const pickedEl = choices[picked]
  if (pickedEl && feedbackId) pickedEl.setAttribute('aria-describedby', feedbackId)
}

/** Click and 1-4 keyboard selection. Ignores input after the first answer. */
export function bindChoices(group: HTMLElement, onPick: (index: number) => void): () => void {
  let answered = false
  const pick = (i: number) => {
    if (answered) return
    const el = group.querySelector<HTMLElement>(`[data-choice="${i}"]`)
    if (!el || el.getAttribute('aria-disabled') === 'true') return
    answered = true
    onPick(i)
  }
  const onClick = (e: Event) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-choice]')
    if (el && group.contains(el)) pick(Number(el.dataset.choice))
  }
  const onKey = (e: KeyboardEvent) => {
    // Stale or covered groups ignore digits (unmounted screen, open sheet).
    if (!group.isConnected || openSheetCount() > 0) return
    if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return
    const n = Number(e.key)
    if (Number.isInteger(n) && n >= 1 && n <= 4) {
      e.preventDefault()
      pick(n - 1)
    }
  }
  group.addEventListener('click', onClick)
  document.addEventListener('keydown', onKey)
  return () => {
    group.removeEventListener('click', onClick)
    document.removeEventListener('keydown', onKey)
  }
}

const LEADS = ['Right', 'Yes', 'Correct', "That's it"] as const

/**
 * DESIGN 3.4 lead word: rotate in order by the count of correct answers so far in the set,
 * replaced by "Three in a row" / "Five in a row" on those streaks.
 */
export function correctLead(correctSoFar: number, streak: number): string {
  if (streak === 5) return 'Five in a row'
  if (streak === 3) return 'Three in a row'
  return LEADS[correctSoFar % LEADS.length] ?? 'Right'
}

export function correctHeadline(correctSoFar: number, streak: number, restated: string): string {
  return `${correctLead(correctSoFar, streak)}: ${restated}`
}

export function wrongHeadline(answer: string, teacherLesson = false): string {
  return teacherLesson ? `The answer is ${answer}.` : `Not this one. The answer is ${answer}.`
}

/** Empty live region placed once at the bottom of the practice screen. */
export function feedbackRegion(id = uid('feedback')): string {
  return `<div class="feedback" id="${esc(id)}" role="status" aria-live="polite"></div>`
}

export interface FeedbackOptions {
  right: boolean
  headline: string
  /** Wrong answers only. */
  explanation?: string
  /** "Next" or "See my score". */
  nextLabel: string
}

/** Fill the region, move focus to Next and keep content clear of the bar. */
export function showFeedback(region: HTMLElement, o: FeedbackOptions): HTMLButtonElement | null {
  region.classList.toggle('feedback--wrong', !o.right)
  const explain = !o.right && o.explanation ? `<p class="feedback__explain">${esc(o.explanation)}</p>` : ''
  region.innerHTML =
    `<div class="feedback__panel"><div class="feedback__inner">` +
    // Wrong answers get one gentle signal: a neutral hint glyph, no red (the picked choice carries it).
    `<div class="feedback__head"><span class="feedback__circle" aria-hidden="true">${icon(o.right ? Check : Lightbulb, { size: 20 })}</span>` +
    `<p class="feedback__headline">${esc(o.headline)}</p></div>${explain}` +
    `<div class="feedback__next">${button({ label: o.nextLabel, variant: 'primary', size: 'L', block: true, attrs: { 'data-next': '' } })}</div>` +
    `</div></div>`
  const next = region.querySelector<HTMLButtonElement>('[data-next]')
  next?.focus({ preventScroll: true })
  syncFeedbackSpace(region)
  return next
}

export function clearFeedback(region: HTMLElement): void {
  region.replaceChildren()
  region.classList.remove('feedback--wrong')
  document.documentElement.style.setProperty('--feedback-h', '0px')
}

/** Publishes the bar height as --feedback-h so `.has-feedback-space` content is never hidden. */
export function syncFeedbackSpace(region: HTMLElement): void {
  const h = region.firstElementChild instanceof HTMLElement ? region.firstElementChild.offsetHeight : 0
  document.documentElement.style.setProperty('--feedback-h', `${h}px`)
}
