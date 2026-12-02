import type { Difficulty, Question, Rng, Subject } from './types'
import { PASSAGES, PATTERN_SHAPES, SPELLING_WORDS } from './content'

export function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1))
}

export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new Error('Cannot pick from an empty list')
  return items[Math.floor(rng() * items.length)] as T
}

/** Fisher–Yates on a copy; the input is never changed. */
export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = out[i] as T
    out[i] = out[j] as T
    out[j] = tmp
  }
  return out
}

export function numberChoices(rng: Rng, answer: number): string[] {
  const candidates = [answer + 1, answer - 1, answer + 2, answer - 2, answer + 10, answer - 10, answer + 3, answer + 4]
  const distractors = [...new Set(shuffle(rng, candidates).filter((n) => n >= 0 && n !== answer))].slice(0, 3)
  return shuffle(rng, [answer, ...distractors].map(String))
}

function numberQuestion(rng: Rng, prompt: string, answer: number, visual?: string): Question {
  return { prompt, answer: String(answer), choices: numberChoices(rng, answer), visual }
}

export function makeMath(rng: Rng, difficulty: Difficulty): Question {
  if (difficulty === 1) {
    const a = randInt(rng, 0, 5)
    const b = randInt(rng, 0, 5)
    const visual = `dots:${a} + dots:${b}`
    return numberQuestion(rng, `${a} + ${b} = ?`, a + b, visual)
  }
  if (difficulty === 2) {
    if (rng() < 0.5) {
      const a = randInt(rng, 2, 12)
      const b = randInt(rng, 2, 8)
      return numberQuestion(rng, `${a} + ${b} = ?`, a + b)
    }
    const a = randInt(rng, 5, 20)
    const b = randInt(rng, 1, a)
    return numberQuestion(rng, `${a} − ${b} = ?`, a - b)
  }
  if (rng() < 0.5) {
    const a = randInt(rng, 2, 10)
    const b = randInt(rng, 2, 10)
    return numberQuestion(rng, `${a} × ${b} = ?`, a * b)
  }
  const a = randInt(rng, 20, 99)
  const b = randInt(rng, 10, a)
  return numberQuestion(rng, `${a} − ${b} = ?`, a - b)
}

const VOWELS = 'aeiou'

function rawMisspell(rng: Rng, word: string, i: number): string {
  const kind = randInt(rng, 0, 3)
  if (kind === 0 && i < word.length - 1) return word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2)
  if (kind === 1 && word.length > 3) return word.slice(0, i) + word.slice(i + 1)
  if (kind === 2) return word.slice(0, i + 1) + word[i] + word.slice(i + 1)
  const vowelAt = [...word].findIndex((c, idx) => idx >= i && VOWELS.includes(c))
  if (vowelAt === -1) return word + 'e'
  const current = word[vowelAt] as string
  const swapped = pick(rng, [...VOWELS].filter((v) => v !== current))
  return word.slice(0, vowelAt) + swapped + word.slice(vowelAt + 1)
}

/** One plausible misspelling: swap, drop, double or vowel-swap a letter. Never returns `word`. */
export function misspell(rng: Rng, word: string): string {
  const i = randInt(rng, 0, word.length - 1)
  const attempt = rawMisspell(rng, word, i)
  // Swapping a double letter ("zz") changes nothing; doubling always does.
  return attempt === word ? word.slice(0, i + 1) + word[i] + word.slice(i + 1) : attempt
}

export function makeSpelling(rng: Rng): Question {
  const { word } = pick(rng, SPELLING_WORDS)
  const wrong = new Set<string>()
  for (let guard = 0; wrong.size < 3 && guard < 60; guard++) {
    const attempt = misspell(rng, word)
    if (attempt !== word) wrong.add(attempt)
  }
  for (let n = 1; wrong.size < 3; n++) wrong.add(word + 'e'.repeat(n))
  return { prompt: 'Which word is spelled right?', answer: word, choices: shuffle(rng, [word, ...wrong]) }
}

export function makeReading(rng: Rng, index: number, order: readonly number[]): Question {
  const p = PASSAGES[order[index % order.length] as number]
  if (!p) throw new Error('Reading passage missing')
  return { passage: p.passage, prompt: p.question, answer: p.answer, choices: shuffle(rng, [p.answer, ...p.wrong]) }
}

const SHAPES = ['AB', 'AAB', 'ABB', 'ABC'] as const

export function makePattern(rng: Rng, difficulty: Difficulty): Question {
  if (difficulty > 1 && rng() < 0.5) {
    const step = randInt(rng, 2, difficulty === 3 ? 10 : 5)
    const start = randInt(rng, 0, 10)
    const seq = [0, 1, 2, 3].map((k) => start + k * step)
    return numberQuestion(rng, 'What number comes next?', start + 4 * step, `${seq.join(' ')} ?`)
  }
  const shape = pick(rng, SHAPES)
  const symbols = shuffle(rng, PATTERN_SHAPES).slice(0, 4)
  const letterToEmoji = (c: string) => symbols['ABC'.indexOf(c)] as string
  const full = Array.from({ length: 7 }, (_, k) => letterToEmoji(shape[k % shape.length] as string))
  const shown = full.slice(0, 6)
  const answer = full[6] as string
  const distractors = [...new Set(symbols.filter((s) => s !== answer))].slice(0, 2)
  return { prompt: 'What comes next?', visual: `${shown.join(' ')} ?`, answer, choices: shuffle(rng, [answer, ...distractors]) }
}

export function makeQuest(subject: Subject, count: number, difficulty: Difficulty, rng: Rng): Question[] {
  const order = shuffle(rng, PASSAGES.map((_, i) => i))
  return Array.from({ length: count }, (_, i) => {
    switch (subject) {
      case 'math':
        return makeMath(rng, difficulty)
      case 'spelling':
        return makeSpelling(rng)
      case 'reading':
        return makeReading(rng, i, order)
      case 'patterns':
        return makePattern(rng, difficulty)
    }
  })
}
