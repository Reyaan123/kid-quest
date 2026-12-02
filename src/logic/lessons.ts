import type { Lesson, Question, Rng } from './types'
import { numberChoices, shuffle } from './questions'
import { cleanText, isRecord } from './sanitize'

export const LIMITS = {
  title: 60,
  teacher: 40,
  text: 5000,
  prompt: 300,
  choice: 80,
  questions: 20,
  lessons: 30,
} as const

export const BLANK = '_____'

const STOPWORDS = new Set(
  `about above after again against also among another because been before being below between both
  could does doing down during each every from further have having here into itself just like many more
  most much must only other ought over same should some such than that their theirs them themselves then
  there these they this those through under until very were what when where which while whom whose with
  would your yours always often never sometimes usually really thing things make made makes called something
  people using used uses each lots little very well even ever still upon onto within without around`.split(/\s+/),
)

const WORD_RE = /[A-Za-z][A-Za-z'’-]*[A-Za-z]|\d+(?:[.,]\d+)?/g

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“'])/)
    .map((s) => s.trim())
    .filter((s) => {
      const words = s.match(WORD_RE)?.length ?? 0
      return words >= 5 && words <= 35
    })
}

const isNumber = (w: string) => /^\d/.test(w)

export function isKeyword(word: string): boolean {
  if (isNumber(word)) return true
  return word.length >= 4 && !STOPWORDS.has(word.toLowerCase())
}

interface Candidate {
  readonly word: string
  readonly score: number
}

function candidatesIn(sentence: string, freq: Map<string, number>): Candidate[] {
  const words = sentence.match(WORD_RE) ?? []
  const counts = new Map<string, number>()
  for (const w of words) counts.set(w.toLowerCase(), (counts.get(w.toLowerCase()) ?? 0) + 1)
  return words
    .map((word, index) => ({ word, index }))
    .filter(({ word }) => isKeyword(word) && counts.get(word.toLowerCase()) === 1)
    .map(({ word, index }) => {
      const properNoun = index > 0 && /^[A-Z]/.test(word)
      const score = (isNumber(word) ? 3 : 0) + (properNoun ? 2 : 0) + Math.min(freq.get(word.toLowerCase()) ?? 0, 3) + word.length / 4
      return { word, score }
    })
    .sort((a, b) => b.score - a.score)
}

const SUFFIXES = ['tion', 'sion', 'ing', 'ed', 'ly', 'er', 'est', 'al', 'ness', 'ment']

/** Rough "shape" of a word so wrong answers look like the same kind of word. */
function shapeScore(answer: string, other: string): number {
  const a = answer.toLowerCase()
  const o = other.toLowerCase()
  let score = 0
  if (a.endsWith('s') === o.endsWith('s')) score += 2
  for (const suf of SUFFIXES) if (a.endsWith(suf) && o.endsWith(suf)) score += 3
  if (/^[A-Z]/.test(answer) === /^[A-Z]/.test(other)) score += 1
  score -= Math.abs(a.length - o.length) / 4
  return score
}

const stem = (w: string) => w.toLowerCase().replace(/(es|s|ed|ing)$/, '').slice(0, 6)

/** Choose up to `count` wrong answers that resemble `answer` but are not variants of it or each other. */
export function pickDistractors(rng: Rng, answer: string, options: readonly string[], count: number): string[] {
  const ranked = shuffle(rng, options)
    .map((w) => ({ w, s: shapeScore(answer, w) }))
    .sort((x, y) => y.s - x.s)
  const stems = new Set([stem(answer)])
  const out: string[] = []
  for (const { w } of ranked) {
    if (out.length >= count) break
    if (stems.has(stem(w))) continue
    stems.add(stem(w))
    out.push(w)
  }
  return out
}

const capitalize = (word: string) => (isNumber(word) ? word : word.charAt(0).toUpperCase() + word.slice(1))

function blankOut(sentence: string, word: string): string {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return sentence.replace(new RegExp(`(^|[^A-Za-z0-9])${escaped}(?![A-Za-z0-9])`), `$1${BLANK}`)
}

/**
 * Free, offline question maker: turns lesson sentences into fill-in-the-blank
 * questions. It picks one unambiguous keyword per sentence and takes wrong
 * answers from other keywords in the same lesson. Teachers review the result.
 */
export function generateLessonQuestions(text: string, max: number, rng: Rng): Question[] {
  const sentences = splitSentences(text)
  const freq = new Map<string, number>()
  const pool = new Map<string, string>()
  for (const w of text.match(WORD_RE) ?? []) {
    if (!isKeyword(w)) continue
    const key = w.toLowerCase()
    freq.set(key, (freq.get(key) ?? 0) + 1)
    if (!pool.has(key)) pool.set(key, w)
  }
  const used = new Set<string>()
  const out: Question[] = []
  for (const sentence of sentences) {
    if (out.length >= max) break
    const inSentence = new Set((sentence.match(WORD_RE) ?? []).map((w) => w.toLowerCase()))
    const pick = candidatesIn(sentence, freq).find((c) => !used.has(c.word.toLowerCase()))
    if (!pick) continue
    const answer = pick.word
    const sameKind = [...pool.values()].filter(
      (w) => isNumber(w) === isNumber(answer) && !inSentence.has(w.toLowerCase()) && w.toLowerCase() !== answer.toLowerCase(),
    )
    let wrong = pickDistractors(rng, answer, sameKind, 3)
    if (isNumber(answer) && wrong.length < 3 && /^\d+$/.test(answer)) {
      const extra = numberChoices(rng, Number(answer)).filter((n) => n !== answer && !wrong.includes(n))
      wrong = [...wrong, ...extra].slice(0, 3)
    }
    if (wrong.length < 2) continue
    const prompt = blankOut(sentence, answer)
    // A blank at the start of a sentence: every choice should be capitalised alike.
    if (prompt.startsWith(BLANK)) wrong = wrong.map(capitalize)
    used.add(answer.toLowerCase())
    out.push({ prompt, answer, choices: shuffle(rng, [answer, ...wrong]) })
  }
  return out
}

export function sanitizeQuestion(raw: unknown): Question | null {
  if (!isRecord(raw) || !Array.isArray(raw.choices)) return null
  const prompt = cleanText(raw.prompt, LIMITS.prompt)
  const choices = [...new Set(raw.choices.map((c) => cleanText(c, LIMITS.choice)).filter(Boolean))].slice(0, 4)
  const answer = cleanText(raw.answer, LIMITS.choice)
  if (!prompt || choices.length < 2 || !choices.includes(answer)) return null
  return { prompt, choices, answer }
}

export function sanitizeLesson(raw: unknown, fallbackId: string): Lesson | null {
  if (!isRecord(raw)) return null
  const title = cleanText(raw.title, LIMITS.title)
  const questions = (Array.isArray(raw.questions) ? raw.questions : [])
    .map(sanitizeQuestion)
    .filter((q): q is Question => q !== null)
    .slice(0, LIMITS.questions)
  if (!title || questions.length === 0) return null
  const id = typeof raw.id === 'string' && /^[a-z0-9-]{1,40}$/.test(raw.id) ? raw.id : fallbackId
  return {
    id,
    title,
    teacher: cleanText(raw.teacher, LIMITS.teacher),
    text: cleanText(raw.text, LIMITS.text, true),
    questions,
  }
}

export function sanitizeLessons(raw: unknown): Lesson[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: Lesson[] = []
  raw.forEach((item, i) => {
    const lesson = sanitizeLesson(item, `lesson-${i}`)
    if (!lesson || seen.has(lesson.id) || out.length >= LIMITS.lessons) return
    seen.add(lesson.id)
    out.push(lesson)
  })
  return out
}

export function newLessonId(now: Date, rng: Rng): string {
  return `l-${now.getTime().toString(36)}-${Math.floor(rng() * 36 ** 4).toString(36)}`
}

/** Add or replace a lesson by id (newest first), keeping the list capped. */
export function upsertLesson(lessons: readonly Lesson[], lesson: Lesson): Lesson[] {
  return [lesson, ...lessons.filter((l) => l.id !== lesson.id)].slice(0, LIMITS.lessons)
}
