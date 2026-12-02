/**
 * Pure lesson-draft logic: editing reducers, validation, the free fallback
 * generator and parsing of AI output. Nothing here touches the DOM or network.
 */
import { LIMITS, generateLessonQuestions, sanitizeQuestion } from '../logic/lessons'
import { cleanText } from '../logic/sanitize'
import type { Question, Rng } from '../logic/types'

export const MAX_CHOICES = 4
export const MIN_CHOICES = 2

export interface DraftQuestion {
  readonly prompt: string
  readonly choices: readonly string[]
  /** Index into `choices` of the right answer. */
  readonly correct: number
}

export interface Draft {
  readonly id: string | null
  readonly title: string
  readonly text: string
  readonly questions: readonly DraftQuestion[]
}

export type LessonStatus = 'draft' | 'published'

export const emptyDraft = (): Draft => ({ id: null, title: '', text: '', questions: [] })

export const blankQuestion = (): DraftQuestion => ({ prompt: '', choices: ['', ''], correct: 0 })

export function fromQuestion(q: Question): DraftQuestion {
  return { prompt: q.prompt, choices: [...q.choices], correct: Math.max(0, q.choices.indexOf(q.answer)) }
}

export function fromQuestions(raw: unknown): DraftQuestion[] {
  if (!Array.isArray(raw)) return []
  return raw.map(sanitizeQuestion).filter((q): q is Question => q !== null).map(fromQuestion)
}

export function draftFromRow(row: { id: string; title: string; text: string; questions: unknown }): Draft {
  return { id: row.id, title: row.title, text: row.text, questions: fromQuestions(row.questions) }
}

export const setTitle = (d: Draft, title: string): Draft => ({ ...d, title: title.slice(0, LIMITS.title) })
export const setText = (d: Draft, text: string): Draft => ({ ...d, text: text.slice(0, LIMITS.text) })

function mapQuestion(d: Draft, index: number, change: (q: DraftQuestion) => DraftQuestion): Draft {
  if (index < 0 || index >= d.questions.length) return d
  return { ...d, questions: d.questions.map((q, i) => (i === index ? change(q) : q)) }
}

export const setPrompt = (d: Draft, qi: number, prompt: string): Draft =>
  mapQuestion(d, qi, (q) => ({ ...q, prompt: prompt.slice(0, LIMITS.prompt) }))

export const setChoice = (d: Draft, qi: number, ci: number, value: string): Draft =>
  mapQuestion(d, qi, (q) => ({ ...q, choices: q.choices.map((c, i) => (i === ci ? value.slice(0, LIMITS.choice) : c)) }))

export const setCorrect = (d: Draft, qi: number, ci: number): Draft =>
  mapQuestion(d, qi, (q) => (ci >= 0 && ci < q.choices.length ? { ...q, correct: ci } : q))

export const addChoice = (d: Draft, qi: number): Draft =>
  mapQuestion(d, qi, (q) => (q.choices.length >= MAX_CHOICES ? q : { ...q, choices: [...q.choices, ''] }))

export function removeChoice(d: Draft, qi: number, ci: number): Draft {
  return mapQuestion(d, qi, (q) => {
    if (q.choices.length <= MIN_CHOICES || ci < 0 || ci >= q.choices.length) return q
    const correct = ci === q.correct ? 0 : ci < q.correct ? q.correct - 1 : q.correct
    return { ...q, choices: q.choices.filter((_, i) => i !== ci), correct }
  })
}

export const addQuestion = (d: Draft): Draft =>
  d.questions.length >= LIMITS.questions ? d : { ...d, questions: [...d.questions, blankQuestion()] }

export const removeQuestion = (d: Draft, qi: number): Draft => ({ ...d, questions: d.questions.filter((_, i) => i !== qi) })

export const replaceQuestions = (d: Draft, questions: readonly Question[]): Draft => ({
  ...d,
  questions: questions.slice(0, LIMITS.questions).map(fromQuestion),
})

export function toQuestion(q: DraftQuestion): Question | null {
  return sanitizeQuestion({ prompt: q.prompt, choices: q.choices, answer: q.choices[q.correct] ?? '' })
}

export interface Validation {
  readonly errors: readonly string[]
  readonly questions: readonly Question[]
}

/** Every question goes through sanitizeQuestion, the same gate the kid app uses. */
export function validateDraft(d: Draft, forPublish: boolean): Validation {
  const errors: string[] = []
  if (!cleanText(d.title, LIMITS.title)) errors.push('Give the lesson a title.')
  const questions: Question[] = []
  d.questions.forEach((dq, i) => {
    const q = toQuestion(dq)
    if (q) questions.push(q)
    else errors.push(`Question ${i + 1} needs a sentence, two different answers, and a marked correct answer.`)
  })
  if (forPublish && d.questions.length === 0) errors.push('Add at least one question before publishing.')
  return { errors, questions }
}

export interface LessonPayload {
  readonly title: string
  readonly text: string
  readonly questions: readonly Question[]
  readonly status: LessonStatus
}

export function toPayload(d: Draft, questions: readonly Question[], status: LessonStatus): LessonPayload {
  return { title: cleanText(d.title, LIMITS.title), text: cleanText(d.text, LIMITS.text, true), questions, status }
}

export interface FallbackInput {
  readonly topic: string
  readonly typedText: string
  readonly passages: readonly string[]
}

/** AI is off: use retrieved passages (or the typed text) with the free offline question maker. */
export function buildFallbackDraft(input: FallbackInput, count: number, rng: Rng): Draft {
  const joined = input.passages.map((p) => p.trim()).filter(Boolean).join('\n\n')
  const text = cleanText(joined || input.typedText, LIMITS.text, true)
  const questions = generateLessonQuestions(text, Math.min(Math.max(count, 1), LIMITS.questions), rng)
  return replaceQuestions({ ...emptyDraft(), title: cleanText(input.topic, LIMITS.title), text }, questions)
}

/** Parse a generate-lesson response ({title, text, questions}) into a draft, or null. */
export function parseGenerated(raw: unknown, topic: string): Draft | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const questions = fromQuestions(r.questions)
  if (questions.length === 0) return null
  return {
    id: null,
    title: cleanText(r.title, LIMITS.title) || cleanText(topic, LIMITS.title),
    text: cleanText(r.text, LIMITS.text, true),
    questions: questions.slice(0, LIMITS.questions),
  }
}

/** True when the backend says AI writing is switched off (503 / ai_not_configured). */
export function isAiOff(result: { ok: boolean; status?: number; error?: string }): boolean {
  if (result.ok) return false
  return result.status === 503 || /turned off|ai_not_configured/i.test(result.error ?? '')
}
