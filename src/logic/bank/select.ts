/**
 * Building a practice set (PRODUCT 14.5): round-robin over the band's skills, 40% of slots for the
 * weakest skill, 60% from the parent's word list in Words, no repeats inside a set, and nothing the
 * child saw in the last 30 sets while the generator still has fresh questions. Questions left
 * unanswered in an abandoned set come back first (see practiceMemory.ts), so leaving a set never
 * re-rolls it into an easier one. Level rules live in adaptivity.ts.
 */
import type { Question, Rng, Subject } from '../types'
import { LOGIC_BY_BAND } from './logic'
import type { Generator, Level } from './math1'
import { MATH_1 } from './math1'
import { MATH_2 } from './math2'
import { MATH_3 } from './math3'
import { readingSet } from './reading'
import { mix } from './util'
import { usableListWords } from './wordList'
import { listQuestion, WORDS } from './words'

import type { Band } from './logic'
export type { Band }

export interface Answer {
  readonly skill: string
  readonly ok: boolean
}

export const HISTORY_SIZE = 20
const WEAK_SHARE = 0.4
const LIST_SHARE = 0.6
const MAX_TRIES = 24

const MATH_BY_BAND: Record<Band, Readonly<Record<string, Generator>>> = { 1: MATH_1, 2: MATH_2, 3: MATH_3 }

/** The generators for a subject at a band (reading is passage-based and has none). */
export function generatorsFor(subject: Subject, band: Band): Readonly<Record<string, Generator>> {
  if (subject === 'math') return MATH_BY_BAND[band]
  if (subject === 'spelling') return WORDS[band]
  if (subject === 'patterns') return LOGIC_BY_BAND[band]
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

/**
 * @deprecated One-set rule kept for old callers: ≥ 90% → up one (max 3); < 60% → down one (min 1).
 * It can be gamed (miss one per set to stay easy). Use `adaptLevel` from adaptivity.ts, or
 * `afterSet` from src/logic/practiceMemory.ts, which wraps it.
 */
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

const fullKey = (q: Question): string => `${q.prompt}|${q.sentence ?? ''}|${q.answer}|${JSON.stringify(q.visual ?? null)}`

/** Short stable key for "has the child seen this question?" (FNV-1a over prompt, sentence, answer, visual). */
export function questionKey(q: Question): string {
  let h = 0x811c9dc5
  const s = fullKey(q)
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(36)
}

/** A fresh question: not in this set, and not seen recently unless the generator has run dry. */
function generateUnique(rng: Rng, gen: Generator, level: Level, inSet: Set<string>, seen: ReadonlySet<string>): Question {
  let fallback: Question | null = null
  for (let i = 0; i < MAX_TRIES; i++) {
    const q = gen(rng, level)
    const key = questionKey(q)
    if (inSet.has(key)) continue
    fallback ??= q
    if (seen.has(key)) continue
    inSet.add(key)
    return q
  }
  const q = fallback ?? gen(rng, level)
  inSet.add(questionKey(q))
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
  /** Passage ids read in recent sets, oldest first (≥ 30 sets). */
  readonly recentPassages?: readonly string[]
  /** Parent's spelling list (Words only). */
  readonly wordList?: readonly string[]
  /** `questionKey`s shown in recent sets (finished or left), avoided while fresh ones exist. */
  readonly seenKeys?: readonly string[]
  /** Unanswered questions from a set the child left; they come first, unchanged. */
  readonly carryOver?: readonly Question[]
}

export function makeSet(input: SetInput): Question[] {
  const level = input.level ?? 1
  const count = Math.max(1, Math.floor(input.count))
  const carry = (input.carryOver ?? []).slice(0, count)
  if (input.subject === 'reading') {
    const carriedIds = new Set(carry.map((q) => q.passageId).filter(Boolean))
    // Whole passages come back together; the rest of the set avoids recently read passages.
    const rest = readingSet(input.rng, input.band, count - carry.length, [...(input.recentPassages ?? []), ...carriedIds] as string[], level)
    return [...carry, ...rest.filter((q) => !carriedIds.has(q.passageId))].slice(0, count)
  }
  const remaining = count - carry.length
  const gens = generatorsFor(input.subject, input.band)
  const skills = Object.keys(gens)
  const inSet = new Set<string>(carry.map(questionKey))
  const seen = new Set(input.seenKeys ?? [])
  const words = input.subject === 'spelling' ? mix(input.rng, usableListWords(input.wordList ?? [])) : []
  const listSlots = Math.min(words.length, Math.round(remaining * LIST_SHARE))
  const listLower = new Set(words.flatMap((w) => w.toLowerCase().split(' ')))
  const fromList = words.slice(0, listSlots).map((w) => listQuestion(input.rng, w, level, listLower))
  const plan = planSkills(input.rng, skills, remaining - listSlots, weakestSkill(input.history ?? [], skills))
  const generated = plan.map((skill) => generateUnique(input.rng, gens[skill] as Generator, level, inSet, seen))
  return [...carry, ...mix(input.rng, [...generated, ...fromList])]
}
