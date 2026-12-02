/**
 * Question helpers shared with lessons, plus the entry point the child app uses to build a set.
 * The curated banks live in ./bank (PRODUCT 14).
 */
import { makeSet } from './bank/select'
import type { Difficulty, Question, Rng, Subject } from './types'

export { misspell } from './bank/wordList'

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

/** Four numeric choices near the answer (used by lesson questions with number answers). */
export function numberChoices(rng: Rng, answer: number): string[] {
  const candidates = [answer + 1, answer - 1, answer + 2, answer - 2, answer + 10, answer - 10, answer + 3, answer + 4]
  const distractors = [...new Set(shuffle(rng, candidates).filter((n) => n >= 0 && n !== answer))].slice(0, 3)
  return shuffle(rng, [answer, ...distractors].map(String))
}

/** A practice set at the band's first level with no history (see bank/select.ts for the full input). */
export function makeQuest(subject: Subject, count: number, difficulty: Difficulty, rng: Rng): Question[] {
  return makeSet({ subject, band: difficulty, count, rng })
}
