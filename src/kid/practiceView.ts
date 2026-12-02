/** Markup for one practice question (DESIGN 15.5) and the practice top bar. */
import type { Question } from '../logic/types'
import { spokenMath } from '../logic/bank/speech'
import { esc } from '../shared/dom'
import { BookOpen, Calculator, ChevronDown, icon, School, Shapes, SpellCheck, Volume2, X, type IconNode } from '../shared/icons'
import { answerChoices, chip, iconButton, progressSegments, type SegmentState } from '../shared/ui'
import type { QuestSource } from './app'
import { SUBJECT_NAMES } from './copy'
import { shapeSvg } from './shapes'
import { canSpeak } from './speech'
import { visualHtml } from './visuals'

export const PROMPT_ID = 'q-prompt'

const ICONS: Record<string, IconNode> = { math: Calculator, spelling: SpellCheck, reading: BookOpen, patterns: Shapes, lesson: School }
const TONES: Record<string, string> = { math: 'math', spelling: 'words', reading: 'reading', patterns: 'logic', lesson: 'ink' }

export function practiceTopBar(states: SegmentState[], index: number): string {
  return `
    <header class="top-bar kid-top-bar kid-practice-bar">
      ${iconButton({ icon: X, label: 'Leave this set', attrs: { 'data-leave': '' } })}
      <div class="kid-practice-bar__segments" data-segments>${progressSegments(states, index + 1)}</div>
      <span class="k-chip tnum kid-practice-bar__count" data-count>${index + 1}/${states.length}</span>
    </header>`
}

export function subjectLine(source: QuestSource, lessonTitle: string | null, heading = false): string {
  const key = source.kind === 'subject' ? source.subject : 'lesson'
  const label = source.kind === 'lesson' ? (lessonTitle ?? 'Lesson') : SUBJECT_NAMES[source.subject]
  const tag = heading ? 'h1' : 'p'
  return `<${tag} class="kid-subject kid-subject--${TONES[key]}"${heading ? ' tabindex="-1"' : ''}>${icon(ICONS[key] ?? School, { size: 20 })}<span>${esc(label)}</span></${tag}>`
}

function readButton(label = 'Read to me'): string {
  return `<button type="button" class="btn btn--quiet btn--flush kid-read" data-read>${icon(Volume2, { size: 20 })}<span class="btn__label">${esc(label)}</span></button>`
}

function passageBlock(q: Question, open: boolean, speakable: boolean): string {
  if (!q.passage) return ''
  const paragraphs = q.passage
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p)}</p>`)
    .join('')
  const title = q.passageTitle ? `<h2 class="k-h2 kid-passage__title">${esc(q.passageTitle)}</h2>` : ''
  return `
    <details class="panel kid-passage"${open ? ' open' : ''}>
      <summary class="kid-passage__summary"><span>Show the story</span>${icon(ChevronDown, { size: 20 })}</summary>
      <div class="kid-passage__body">
        ${title}<div class="kid-passage__text">${paragraphs}</div>
        ${speakable ? `<button type="button" class="btn btn--quiet btn--flush kid-read" data-read-passage>${icon(Volume2, { size: 20 })}<span class="btn__label">Read the story to me</span></button>` : ''}
      </div>
    </details>`
}

export interface QuestionViewOptions {
  readonly band1: boolean
  readonly lesson: boolean
  /** Reading: first question of a passage shows it open. */
  readonly passageOpen: boolean
}

/** Whether "Read to me" shows: always for band 1, and for reading, spelling and lessons. */
export function wantsReadAloud(q: Question, o: QuestionViewOptions): boolean {
  return canSpeak() && (o.band1 || Boolean(q.passage) || Boolean(q.speak) || o.lesson)
}

export function questionHtml(q: Question, o: QuestionViewOptions): string {
  const speakable = canSpeak()
  const items = q.choices.map((text, i) => {
    const shape = q.shapes?.[i]
    return shape ? { text, svg: shapeSvg(shape) } : { text }
  })
  const answerIndex = q.choices.indexOf(q.answer)
  const choices = answerChoices({ items, promptId: PROMPT_ID, band1: o.band1 })
  const marked = import.meta.env.DEV ? choices.replace('role="group"', `role="group" data-e2e-answer="${answerIndex}"`) : choices
  const sentence = q.sentence ? `<p class="kid-sentence">${esc(q.sentence)}</p>` : ''
  const listChip = q.fromList ? `<p class="kid-from-list">${chip('From your word list')}</p>` : ''
  return `
    <div class="kid-q${q.passage ? ' kid-q--passage' : ''}">
      ${q.passage ? `<div class="kid-q__side">${passageBlock(q, o.passageOpen, speakable)}</div>` : ''}
      <div class="kid-q__main">
        ${listChip}
        ${q.visual ? `<div class="kid-q__visual">${visualHtml(q.visual)}</div>` : ''}
        <p class="k-prompt kid-prompt${o.band1 ? ' kid-prompt--b1' : ''}" id="${PROMPT_ID}" aria-label="${esc(spokenMath(q.prompt))}">${esc(q.prompt)}</p>
        ${sentence}
        ${wantsReadAloud(q, o) ? readButton(q.autoSpeak ? 'Hear it' : 'Read to me') : ''}
        <div class="kid-q__choices">${marked}</div>
      </div>
    </div>`
}

/** Text for the parent's activity detail: prompt plus the example sentence or a visual's words. */
export function detailPrompt(q: Question, visualText: string): string {
  const extra = q.sentence ?? visualText
  return extra ? `${q.prompt} ${extra}` : q.prompt
}
