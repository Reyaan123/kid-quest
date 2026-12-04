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

/** Audio items: one round 120 pt "Hear the word" button, the hero of the screen (visual critique 1). */
function heroHearButton(label: string): string {
  return `<button type="button" class="kid-hero-hear" data-read><span class="kid-hero-hear__disc">${icon(Volume2, { size: 44 })}</span><span class="kid-hero-hear__label">${esc(label)}</span></button>`
}

/**
 * Title and main-idea questions hide the passage title, which would give the answer away (child
 * critique B4, N5): every `read.main` item by skill, plus any prompt that asks for a title or main idea.
 */
export const hidesTitle = (q: Question): boolean => q.skill === 'read.main' || /\btitle\b|main idea|mostly about|mainly about/i.test(q.prompt)

/** "What number comes next? 28, 38, 48, 58, ?" -> the question and its terms, drawn as tiles (visual 1). */
export function sequenceParts(prompt: string): { ask: string; terms: string[] } | null {
  const m = /^(.*\?)\s+((?:-?\d[\d.,/]*,\s*){2,})\?$/.exec(prompt.trim())
  if (!m) return null
  const terms = (m[2] ?? '').split(',').map((t) => t.trim()).filter(Boolean)
  return terms.length >= 2 ? { ask: m[1] ?? '', terms } : null
}

function sequenceTiles(terms: readonly string[]): string {
  const tiles = [...terms.map((t) => `<span class="kid-seq__tile tnum">${esc(t)}</span>`), '<span class="kid-seq__tile kid-seq__tile--gap">?</span>']
  return `<div class="kid-seq" aria-hidden="true">${tiles.join('')}</div>`
}

function passageBlock(q: Question, open: boolean, speakable: boolean, band1: boolean): string {
  if (!q.passage) return ''
  const paragraphs = q.passage
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p)}</p>`)
    .join('')
  const title = q.passageTitle && !hidesTitle(q) ? `<h2 class="kid-passage__title">${esc(q.passageTitle)}</h2>` : ''
  // K-1: a big "Hear the story" that replays only the story (child critique N2); older readers a quiet one.
  const read = !speakable ? '' : band1 ? readButton('Hear the story', 'data-read-passage', true) : readButton('Read the story', 'data-read-passage')
  const toggle = `<button type="button" class="btn btn--quiet btn--flush kid-passage__more" data-passage-toggle aria-expanded="${open}" aria-controls="q-passage"><span class="btn__label">${open ? 'Show less' : 'Show all'}</span></button>`
  return `
    <section class="kid-passage${open ? ' is-open' : ''}" aria-label="The text">
      ${title}
      <div class="kid-passage__text" id="q-passage">${paragraphs}</div>
      <div class="kid-passage__tools">
        ${open ? '' : toggle}
        ${read}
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

/** End a spoken part with a full stop so the voice pauses before the next one (child critique N19). */
export function endSentence(text: string): string {
  const t = text.trim()
  return !t || /[.?!:]["”’)]?$/.test(t) ? t : `${t}.`
}

/** A gap is a short pause and "what word?", never the word "blank" (child critique N19). */
export const spokenGap = (sentence: string): string => sentence.replace(/\s*_{2,}\s*/g, ' … what word? … ')

/** The story part of a read-aloud: the title (unless it gives the answer away) and the text. */
export function storyText(q: Question): string {
  if (!q.passage) return ''
  const title = q.passageTitle && !hidesTitle(q) ? endSentence(q.passageTitle) : ''
  return [title, ...q.passage.split(/\n+/).map((p) => endSentence(p))].filter(Boolean).join(' ')
}

/**
 * What "Read to me" says: the prompt, the sentence and (for early readers) the answers. `withStory`
 * reads the passage first (K-1, the first time a passage appears in a set: child critique N2).
 */
export function readAloudText(q: Question, o: QuestionViewOptions, withStory = false): string {
  if (q.autoSpeak) return q.speak ?? q.prompt
  const sequence = sequenceParts(q.prompt)
  const prompt = sequence ? `${sequence.ask} ${sequence.terms.join(', ')}, what number?` : q.prompt
  const base = endSentence(q.speak ?? [endSentence(prompt), q.sentence ? endSentence(spokenGap(q.sentence)) : ''].filter(Boolean).join(' '))
  const story = withStory ? storyText(q) : ''
  const lead = story ? `${story} ${base}` : base
  if (!speaksChoices(q, o)) return lead
  const list = q.choices.length > 1 ? `${q.choices.slice(0, -1).join(', ')}, or ${q.choices[q.choices.length - 1]}` : (q.choices[0] ?? '')
  return `${lead} Is it ${list}?`
}

function withSpeakers(group: string, q: Question): string {
  // Wrap each choice so a speaker can sit beside it (a button can't hold another button).
  let i = -1
  return group.replace(/<button type="button" class="choice"[\s\S]*?<\/button>/g, (choice) => {
    i += 1
    const label = q.choices[i] ?? ''
    // A 56 pt sibling beside the answer, never inside it: a slightly missed tap must not answer (visual 2).
    const speaker = `<button type="button" class="kid-say kid-choice__say" data-say="${i}" aria-label="Hear ${esc(label)}">${icon(Volume2, { size: 24 })}</button>`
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
  const sequence = q.visual ? null : sequenceParts(q.prompt)
  const listChip = q.fromList ? `<p class="kid-from-list">${chip('From your spelling list')}</p>` : ''
  const short = !q.passage && !q.sentence && /\d/.test(q.prompt) && [...q.prompt].length <= SHORT_PROMPT
  const promptCls = ['k-prompt', 'kid-prompt', o.band1 && 'kid-prompt--b1', short && 'kid-prompt--short', sequence && 'kid-prompt--seq'].filter(Boolean).join(' ')
  // Audio items get one big round "Hear the word" button; everything else a quiet read button, named for
  // what it reads when the story has its own (child critique N18).
  const read = q.autoSpeak && speakable ? heroHearButton('Hear the word') : wantsReadAloud(q, o) ? readButton(q.passage ? 'Read the question' : 'Read to me', 'data-read') : ''
  const noSound = q.autoSpeak && !speakable ? `<p class="k-small ink-2">This one needs sound. Ask a grown-up to read it to you.</p>` : ''
  return `
    <div class="kid-q${q.passage ? ' kid-q--passage' : ''}${q.autoSpeak ? ' kid-q--audio' : ''}${o.passageOpen ? ' kid-q--first' : ''}">
      ${q.passage ? `<div class="kid-q__side">${passageBlock(q, o.passageOpen, speakable, o.band1)}</div>` : ''}
      <div class="kid-q__main">
        <div class="kid-q__ask">
          ${listChip}
          ${q.visual ? `<div class="kid-q__visual kid-q__visual--${q.visual.kind}">${visualHtml(q.visual)}</div>` : ''}
          <p class="${promptCls}" id="${PROMPT_ID}" aria-label="${esc(spokenMath(q.prompt))}">${esc(sequence ? sequence.ask : q.prompt)}</p>
          ${sequence ? sequenceTiles(sequence.terms) : ''}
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
