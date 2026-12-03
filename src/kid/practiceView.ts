/**
 * Markup for one practice question (DESIGN 15.5, v2) and the practice top bar.
 *
 * Composition: the prompt and its picture at the top, the answers anchored low in the thumb zone.
 * Early readers (K–1) get a speaker on every text answer and the whole question read aloud; reading
 * passages stay partly visible on later questions with "Show all".
 */
import type { Question } from '../logic/types'
import { spokenMath } from '../logic/bank/speech'
import { esc } from '../shared/dom'
import { BookOpen, Calculator, icon, School, Shapes, SpellCheck, Volume2, X, type IconNode } from '../shared/icons'
import { answerChoices, chip, iconButton, progressSegments, type SegmentState } from '../shared/ui'
import type { QuestSource } from './app'
import { SUBJECT_NAMES } from './copy'
import { shapeSvg } from './shapes'
import { canSpeak } from './speech'
import { visualHtml } from './visuals'

export const PROMPT_ID = 'q-prompt'
/** Prompts this short ("47 + 38 = ?") are set in the large title size. */
const SHORT_PROMPT = 18
/** Word problems and other long prompts offer "Read to me" in every band (child critique A7). */
const LONG_PROMPT = 60

const ICONS: Record<string, IconNode> = { math: Calculator, spelling: SpellCheck, reading: BookOpen, patterns: Shapes, lesson: School }
const TONES: Record<string, string> = { math: 'math', spelling: 'words', reading: 'reading', patterns: 'logic', lesson: 'ink' }

export function practiceTopBar(states: SegmentState[], index: number): string {
  return `
    <header class="top-bar kid-top-bar kid-practice-bar">
      ${iconButton({ icon: X, label: 'Leave this set', attrs: { 'data-leave': '' } })}
      <div class="kid-practice-bar__segments" data-segments>${progressSegments(states, index + 1)}</div>
      <span class="k-chip tnum kid-practice-bar__count" data-count aria-hidden="true">${index + 1} of ${states.length}</span>
    </header>`
}

export function subjectLine(source: QuestSource, lessonTitle: string | null, heading = false): string {
  const key = source.kind === 'subject' ? source.subject : 'lesson'
  const label = source.kind === 'lesson' ? (lessonTitle ?? 'Lesson') : SUBJECT_NAMES[source.subject]
  const tag = heading ? 'h1' : 'p'
  return `<${tag} class="kid-subject kid-subject--${TONES[key]}"${heading ? ' tabindex="-1"' : ''}>${icon(ICONS[key] ?? School, { size: 20 })}<span>${esc(label)}</span></${tag}>`
}

function readButton(label: string, attr: string, big = false): string {
  return `<button type="button" class="btn ${big ? 'btn--secondary btn--l kid-hear' : 'btn--quiet btn--flush kid-read'}" ${attr}>${icon(Volume2, { size: big ? 24 : 20 })}<span class="btn__label">${esc(label)}</span></button>`
}

/** Title and main-idea questions hide the passage title, which would give the answer away (child critique B4). */
const asksForTitle = (q: Question): boolean => /\btitle\b|main idea|mostly about/i.test(q.prompt)

function passageBlock(q: Question, open: boolean, speakable: boolean): string {
  if (!q.passage) return ''
  const paragraphs = q.passage
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p)}</p>`)
    .join('')
  const title = q.passageTitle && !asksForTitle(q) ? `<h2 class="kid-passage__title">${esc(q.passageTitle)}</h2>` : ''
  const toggle = `<button type="button" class="btn btn--quiet btn--flush kid-passage__more" data-passage-toggle aria-expanded="${open}" aria-controls="q-passage"><span class="btn__label">${open ? 'Show less' : 'Show all'}</span></button>`
  return `
    <section class="kid-passage${open ? ' is-open' : ''}" aria-label="The text">
      ${title}
      <div class="kid-passage__text" id="q-passage">${paragraphs}</div>
      <div class="kid-passage__tools">
        ${open ? '' : toggle}
        ${speakable ? readButton('Read it to me', 'data-read-passage') : ''}
      </div>
    </section>`
}

export interface QuestionViewOptions {
  readonly band1: boolean
  readonly lesson: boolean
  /** Reading: the first question of a passage shows it in full. */
  readonly passageOpen: boolean
}

/** Whether "Read to me" shows: K–1 always, plus passages, audio items, lessons and long word problems. */
export function wantsReadAloud(q: Question, o: QuestionViewOptions): boolean {
  return canSpeak() && (o.band1 || Boolean(q.passage) || Boolean(q.speak) || o.lesson || q.prompt.length > LONG_PROMPT)
}

/**
 * Each answer gets its own speaker for early readers (child critique 3, A2, A3). Never for audio
 * items ("Tap the word you hear", spelling), where hearing the choices would give the answer away.
 */
export function speaksChoices(q: Question, o: QuestionViewOptions): boolean {
  return canSpeak() && o.band1 && !q.autoSpeak && !q.fromList
}

/** What "Read to me" says: the prompt, the sentence and (for early readers) the answers. */
export function readAloudText(q: Question, o: QuestionViewOptions): string {
  if (q.autoSpeak) return q.speak ?? q.prompt
  const base = q.speak ?? [q.prompt, q.sentence?.replace(/_{2,}/g, 'blank')].filter(Boolean).join(' ')
  if (!speaksChoices(q, o)) return base
  const list = q.choices.length > 1 ? `${q.choices.slice(0, -1).join(', ')}, or ${q.choices[q.choices.length - 1]}` : (q.choices[0] ?? '')
  return `${base} Is it ${list}?`
}

function withSpeakers(group: string, q: Question): string {
  // Wrap each choice so a speaker can sit beside it (a button can't hold another button).
  let i = -1
  return group.replace(/<button type="button" class="choice"[\s\S]*?<\/button>/g, (choice) => {
    i += 1
    const label = q.choices[i] ?? ''
    const speaker = `<button type="button" class="kid-say" data-say="${i}" aria-label="Hear ${esc(label)}">${icon(Volume2, { size: 22 })}</button>`
    return `<div class="kid-choice kid-choice--say">${choice.replace('class="choice"', 'class="choice kid-choice__btn"')}${speaker}</div>`
  })
}

export function questionHtml(q: Question, o: QuestionViewOptions): string {
  const speakable = canSpeak()
  const items = q.choices.map((text, i) => {
    const shape = q.shapes?.[i]
    return shape ? { text, svg: shapeSvg(shape) } : { text }
  })
  const answerIndex = q.choices.indexOf(q.answer)
  const raw = answerChoices({ items, promptId: PROMPT_ID, band1: o.band1 })
  const choices = speaksChoices(q, o) ? withSpeakers(raw, q) : raw
  const marked = import.meta.env.DEV ? choices.replace('role="group"', `role="group" data-e2e-answer="${answerIndex}"`) : choices
  const sentence = q.sentence ? `<p class="kid-sentence">${esc(q.sentence)}</p>` : ''
  const listChip = q.fromList ? `<p class="kid-from-list">${chip('From your spelling list')}</p>` : ''
  const short = !q.passage && !q.sentence && /\d/.test(q.prompt) && [...q.prompt].length <= SHORT_PROMPT
  const promptCls = ['k-prompt', 'kid-prompt', o.band1 && 'kid-prompt--b1', short && 'kid-prompt--short'].filter(Boolean).join(' ')
  // Audio items get one big "Hear it" button; everything else a quiet "Read to me".
  const read = q.autoSpeak && speakable ? readButton('Hear the word', 'data-read', true) : wantsReadAloud(q, o) ? readButton('Read to me', 'data-read') : ''
  const noSound = q.autoSpeak && !speakable ? `<p class="k-small ink-2">This one needs sound. Ask a grown-up to read it to you.</p>` : ''
  return `
    <div class="kid-q${q.passage ? ' kid-q--passage' : ''}">
      ${q.passage ? `<div class="kid-q__side">${passageBlock(q, o.passageOpen, speakable)}</div>` : ''}
      <div class="kid-q__main">
        <div class="kid-q__ask">
          ${listChip}
          ${q.visual ? `<div class="kid-q__visual kid-q__visual--${q.visual.kind}">${visualHtml(q.visual)}</div>` : ''}
          <p class="${promptCls}" id="${PROMPT_ID}" aria-label="${esc(spokenMath(q.prompt))}">${esc(q.prompt)}</p>
          ${sentence}
          ${read}${noSound}
        </div>
        <div class="kid-q__choices">${marked}</div>
      </div>
    </div>`
}

/** Text for the parent's activity detail: prompt plus the example sentence or a visual's words. */
export function detailPrompt(q: Question, visualText: string): string {
  const extra = q.sentence ?? visualText
  return extra ? `${q.prompt} ${extra}` : q.prompt
}
