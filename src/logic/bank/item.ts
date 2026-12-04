/** Turns a generated answer + misconception list into a Question with four distinct choices. */
import type { Question, Rng, Visual } from '../types'
import { mix } from './util'

export interface NumberItem {
  readonly skill: string
  readonly prompt: string
  readonly answer: number
  /** Misconception answers in priority order (PRODUCT 14.4). */
  readonly wrong: readonly number[]
  readonly explain: string
  readonly visual?: Visual
  /** "47 + 38 = 85" for the right-answer line; defaults to the answer. */
  readonly restate?: string
  readonly speak?: string
  readonly level?: 1 | 2 | 3
  /** Upper bound for fallback distractors (e.g. 10 for make-10). */
  readonly max?: number
  /** Fallback distractors move in multiples of this (rounding to 10 pads with 20, 30, never 911). */
  readonly unit?: number
}

const FALLBACK_STEPS = [1, -1, 2, -2, 10, -10, 3, -3, 5, 4]

/** Three distinct wrong numbers: the recipe first, then near misses (±1, ±2, ±10). Never negative. */
export function pickWrongNumbers(answer: number, recipe: readonly number[], max = Number.POSITIVE_INFINITY, unit = 1): number[] {
  const ok = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= max && n !== answer
  const out: number[] = []
  for (const n of [...recipe, ...FALLBACK_STEPS.map((s) => answer + s * unit)]) {
    if (out.length === 3) break
    if (ok(n) && !out.includes(n)) out.push(n)
  }
  for (let n = 0; out.length < 3 && n <= answer + 20 * unit; n += unit) if (ok(n) && !out.includes(n)) out.push(n)
  return out
}

export function numberItem(rng: Rng, o: NumberItem): Question {
  const wrong = pickWrongNumbers(o.answer, o.wrong, o.max, o.unit)
  return {
    prompt: o.prompt,
    answer: String(o.answer),
    choices: mix(rng, [o.answer, ...wrong].map(String)),
    skill: o.skill,
    explain: o.explain,
    visual: o.visual,
    restate: o.restate ?? String(o.answer),
    speak: o.speak,
    level: o.level,
  }
}

export interface TextItem {
  readonly skill: string
  readonly prompt: string
  readonly answer: string
  readonly wrong: readonly string[]
  readonly explain: string
  readonly visual?: Visual
  readonly restate?: string
  readonly speak?: string
  readonly sentence?: string
  readonly level?: 1 | 2 | 3
}

/** Up to three distinct wrong strings (≥ 1 required). */
export function textItem(rng: Rng, o: TextItem): Question {
  const wrong = [...new Set(o.wrong.filter((w) => w !== o.answer))].slice(0, 3)
  if (wrong.length === 0) throw new Error(`No distractors for ${o.skill}`)
  return {
    prompt: o.prompt,
    answer: o.answer,
    choices: mix(rng, [o.answer, ...wrong]),
    skill: o.skill,
    explain: o.explain,
    visual: o.visual,
    restate: o.restate ?? o.answer,
    speak: o.speak,
    sentence: o.sentence,
    level: o.level,
  }
}

/** Level → value from a 3-step table (levels 1..3). */
export function byLevel<T>(level: 1 | 2 | 3, table: readonly [T, T, T]): T {
  return table[level - 1] as T
}
