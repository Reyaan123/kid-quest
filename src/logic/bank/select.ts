/**
 * Building a practice set (PRODUCT 14.5): round-robin over the band's skills, 40% of slots for the
 * weakest skill, 60% from the parent's word list in Words, no repeats inside a set, and a level
 * inside the band that moves up after ≥ 90% and down after < 60%.
 */
import type { Question, Rng, Subject } from '../types'
import { LOGIC } from './logic'
import type { Generator, Level } from './math1'
import { MATH_1 } from './math1'
import { MATH_2 } from './math2'
import { MATH_3 } from './math3'
import { readingSet } from './reading'
import { mix } from './util'
import { listQuestion, WORDS } from './words'

export type Band = 1 | 2 | 3

export interface Answer {
  readonly skill: string
  readonly ok: boolean
}

export const HISTORY_SIZE = 20
const WEAK_SHARE = 0.4
const LIST_SHARE = 0.6
const MAX_TRIES = 12

const LOGIC_BY_BAND: Record<Band, readonly string[]> = {
  1: ['logic.pattern', 'logic.numseq', 'logic.odd'],
  2: ['logic.pattern', 'logic.numseq', 'logic.odd', 'logic.grid', 'logic.balance'],
  3: ['logic.pattern', 'logic.numseq', 'logic.odd', 'logic.grid', 'logic.balance', 'logic.deduce'],
}

const MATH_BY_BAND: Record<Band, Readonly<Record<string, Generator>>> = { 1: MATH_1, 2: MATH_2, 3: MATH_3 }

/** The generators for a subject at a band (reading is passage-based and has none). */
export function generatorsFor(subject: Subject, band: Band): Readonly<Record<string, Generator>> {
  if (subject === 'math') return MATH_BY_BAND[band]
  if (subject === 'spelling') return WORDS[band]
  if (subject === 'patterns') return Object.fromEntries(LOGIC_BY_BAND[band].map((s) => [s, LOGIC[s] as Generator]))
  return {}
}

/** Lowest-accuracy skill among the given ones (needs ≥ 2 answers and at least one miss). */
export function weakestSkill(history: readonly Answer[], skills: readonly string[]): string | null {
  let worst: { skill: string; rate: number } | null = null
  for (const skill of skills) {
    const mine = history.filter((a) => a.skill === skill)
    if (mine.length < 2) continue
    const rate = mine.filter((a) => a.ok).length / mine.length
    if (rate < 1 && (!worst || rate < worst.rate)) worst = { skill, rate }
  }
  return worst?.skill ?? null
}

/** Keep the most recent answers only. */
export function recordAnswers(history: readonly Answer[], answers: readonly Answer[], max = HISTORY_SIZE): Answer[] {
  return [...history, ...answers].slice(-max)
}

/** PRODUCT 14.5: ≥ 90% → up one (max 3); < 60% → down one (min 1). */
export function nextLevel(level: Level, correct: number, total: number): Level {
  if (total <= 0) return level
  const rate = correct / total
  if (rate >= 0.9) return Math.min(3, level + 1) as Level
  if (rate < 0.6) return Math.max(1, level - 1) as Level
  return level
}

/** Slot plan: which skill each question uses. */
export function planSkills(rng: Rng, skills: readonly string[], count: number, weakest: string | null): string[] {
  if (skills.length === 0) return []
  const weakSlots = weakest && skills.includes(weakest) ? Math.round(count * WEAK_SHARE) : 0
  const rest = mix(rng, skills.filter((s) => s !== weakest || weakSlots === 0))
  const others = rest.length > 0 ? rest : [...skills]
  const plan = Array.from({ length: count - weakSlots }, (_, i) => others[i % others.length] as string)
  return mix(rng, [...plan, ...Array.from({ length: weakSlots }, () => weakest as string)])
}

const keyOf = (q: Question): string => `${q.prompt}|${q.sentence ?? ''}|${q.answer}`

function generateUnique(rng: Rng, gen: Generator, level: Level, seen: Set<string>): Question {
  let q = gen(rng, level)
  for (let i = 0; i < MAX_TRIES && seen.has(keyOf(q)); i++) q = gen(rng, level)
  seen.add(keyOf(q))
  return q
}

export interface SetInput {
  readonly subject: Subject
  readonly band: Band
  readonly count: number
  readonly rng: Rng
  readonly level?: Level
  /** This device's last answers in this subject. */
  readonly history?: readonly Answer[]
  /** Passage ids used in the last 5 reading sets. */
  readonly recentPassages?: readonly string[]
  /** Parent's spelling list (Words only). */
  readonly wordList?: readonly string[]
}

export function makeSet(input: SetInput): Question[] {
  const level = input.level ?? 1
  const count = Math.max(1, Math.floor(input.count))
  if (input.subject === 'reading') return readingSet(input.rng, input.band, count, input.recentPassages ?? [], level)
  const gens = generatorsFor(input.subject, input.band)
  const skills = Object.keys(gens)
  const seen = new Set<string>()
  const words = input.subject === 'spelling' ? mix(input.rng, [...new Set(input.wordList ?? [])]) : []
  const listSlots = Math.min(words.length, Math.round(count * LIST_SHARE))
  const fromList = words.slice(0, listSlots).map((w) => listQuestion(input.rng, w, level))
  const plan = planSkills(input.rng, skills, count - listSlots, weakestSkill(input.history ?? [], skills))
  const generated = plan.map((skill) => generateUnique(input.rng, gens[skill] as Generator, level, seen))
  return mix(input.rng, [...generated, ...fromList])
}
