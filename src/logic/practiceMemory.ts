/**
 * Per-child practice memory on this device (PRODUCT 14.5, round-1 anti-gaming fixes). Pure
 * functions plus a storage wrapper; the kid app calls `setInput` before a set and `afterSet` /
 * `afterLeave` when it ends. Replaces src/kid/progress.ts (same storage key, old saves migrate).
 *
 * - Level: rolling accuracy with a floor (bank/adaptivity.ts).
 * - Memory window: question keys and passage ids from the last 30 sets, so nothing repeats while
 *   fresh items remain, and a passage only comes back after the rest of the band has been read.
 * - Leaving a set: every question in it counts as seen, the answers so far count toward the
 *   weakest skill (never the level), and the unanswered questions come back first in the next set
 *   of that subject for 30 minutes. Leaving can't re-roll a hard set into an easier one.
 */
import { adaptLevel, START_LEVEL, type LevelState } from './bank/adaptivity'
import type { Level } from './bank/math1'
import { HISTORY_SIZE, questionKey, recordAnswers, type Answer, type Band } from './bank/select'
import { cleanQuestion } from './cleanQuestion'
import { isRecord } from './sanitize'
import type { StorageLike } from './store'
import { ALL_SUBJECTS, type Question, type Subject } from './types'

export const SEEN_SETS = 30
export const CARRY_MS = 30 * 60 * 1000
const MAX_KEYS_PER_SET = 12
const MAX_CARRY = 10

export interface SubjectMemory extends LevelState {
  /** Last 20 answers in this subject, for the weakest-skill share. */
  readonly history: readonly Answer[]
  /** `questionKey`s per set, newest last (≤ SEEN_SETS sets). */
  readonly seen: readonly (readonly string[])[]
  /** Unanswered questions from a left set, and when they stop coming back (ms since epoch). */
  readonly carry: readonly Question[]
  readonly carryUntil: number
}

export interface PracticeMemory {
  readonly version: 2
  /** The grade band the levels belong to. A new band starts every subject at level 1 again. */
  readonly band: Band
  readonly subjects: Readonly<Record<Subject, SubjectMemory>>
  /** Passage ids per reading set (finished or left), newest last (≤ SEEN_SETS sets). */
  readonly passages: readonly (readonly string[])[]
}

const EMPTY_SUBJECT: SubjectMemory = Object.freeze({ ...START_LEVEL, history: [], seen: [], carry: [], carryUntil: 0 })

export const memoryKey = (childId: string): string => `mj.skillstats.${childId}`

export function emptyMemory(band: Band): PracticeMemory {
  return { version: 2, band, subjects: Object.fromEntries(ALL_SUBJECTS.map((s) => [s, EMPTY_SUBJECT])) as Record<Subject, SubjectMemory>, passages: [] }
}

const asLevel = (v: unknown): Level => (v === 2 || v === 3 ? v : 1)
const strings = (v: unknown, max: number, len = 40): string[] =>
  (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string').slice(0, max).map((x) => x.slice(0, len))
const lists = (v: unknown, perSet: number): string[][] =>
  (Array.isArray(v) ? v : []).slice(-SEEN_SETS).filter(Array.isArray).map((set) => strings(set, perSet))

function sanitizeSubject(raw: unknown, sameBand: boolean, now: number): SubjectMemory {
  if (!isRecord(raw)) return EMPTY_SUBJECT
  const history = (Array.isArray(raw.history) ? raw.history : [])
    .slice(-HISTORY_SIZE)
    .filter((a): a is Answer => isRecord(a) && typeof a.skill === 'string' && typeof a.ok === 'boolean')
    .map((a) => ({ skill: a.skill.slice(0, 40), ok: a.ok }))
  const level = sameBand ? asLevel(raw.level) : 1
  const peak = sameBand ? (Math.max(level, asLevel(raw.peak)) as Level) : 1
  const sinceMove = sameBand && Array.isArray(raw.sinceMove) ? raw.sinceMove.filter((x): x is boolean => typeof x === 'boolean').slice(-10) : []
  const setScores = sameBand && Array.isArray(raw.setScores) ? raw.setScores.filter((x): x is number => typeof x === 'number' && x >= 0 && x <= 1).slice(-5) : []
  // Carry-over can never outlive its 30 minutes, whatever storage says.
  const until = typeof raw.carryUntil === 'number' && Number.isFinite(raw.carryUntil) ? Math.min(raw.carryUntil, now + CARRY_MS) : 0
  const carry = until > now ? (Array.isArray(raw.carry) ? raw.carry : []).slice(0, MAX_CARRY).map(cleanQuestion).filter((q): q is Question => q !== null) : []
  const carryUntil = carry.length > 0 ? until : 0
  return { level, peak, sinceMove, setScores, history: recordAnswers([], history), seen: lists(raw.seen, MAX_KEYS_PER_SET), carry, carryUntil }
}

/** Accepts this format and the old src/kid/progress.ts format ({ subjects: { level, history }, passages }). */
export function sanitizeMemory(raw: unknown, band: Band, now = Date.now()): PracticeMemory {
  if (!isRecord(raw)) return emptyMemory(band)
  // Old saves have no band; keep their levels only if the band could not have changed (unknown → keep).
  const sameBand = raw.band === undefined || raw.band === band
  const subjects = isRecord(raw.subjects) ? raw.subjects : {}
  return {
    version: 2,
    band,
    subjects: Object.fromEntries(ALL_SUBJECTS.map((s) => [s, sanitizeSubject(subjects[s], sameBand, now)])) as Record<Subject, SubjectMemory>,
    passages: lists(raw.passages, MAX_KEYS_PER_SET),
  }
}

export function loadMemory(storage: StorageLike, childId: string, band: Band, now = Date.now()): PracticeMemory {
  try {
    return sanitizeMemory(JSON.parse(storage.getItem(memoryKey(childId)) ?? 'null'), band, now)
  } catch {
    return emptyMemory(band)
  }
}

export function saveMemory(storage: StorageLike, childId: string, memory: PracticeMemory): void {
  try {
    storage.setItem(memoryKey(childId), JSON.stringify(memory))
  } catch {
    /* private mode: adaptivity resets next time, nothing else breaks */
  }
}

export interface MemoryInput {
  readonly level: Level
  readonly history: readonly Answer[]
  readonly recentPassages: readonly string[]
  readonly seenKeys: readonly string[]
  readonly carryOver: readonly Question[]
}

/** What `makeSet` needs for this subject (spread it into the SetInput). */
export function setInput(memory: PracticeMemory, subject: Subject, now: number): MemoryInput {
  const m = memory.subjects[subject]
  return {
    level: m.level,
    history: m.history,
    recentPassages: memory.passages.flat(),
    seenKeys: m.seen.flat(),
    carryOver: now < m.carryUntil ? m.carry : [],
  }
}

const passageIds = (questions: readonly Question[]): string[] => [...new Set(questions.map((q) => q.passageId).filter((id): id is string => Boolean(id)))]

function remember(memory: PracticeMemory, subject: Subject, questions: readonly Question[], next: SubjectMemory): PracticeMemory {
  const ids = passageIds(questions)
  const passages = ids.length > 0 ? [...memory.passages, ids].slice(-SEEN_SETS) : memory.passages
  return { ...memory, subjects: { ...memory.subjects, [subject]: next }, passages }
}

const keysOf = (questions: readonly Question[]): string[] => questions.map(questionKey).slice(0, MAX_KEYS_PER_SET)

/** A finished set: moves the level by the rolling rule, records the answers, marks everything seen. */
export function afterSet(memory: PracticeMemory, subject: Subject, questions: readonly Question[], answers: readonly Answer[]): PracticeMemory {
  const m = memory.subjects[subject]
  const level = adaptLevel(m, answers.map((a) => a.ok))
  return remember(memory, subject, questions, {
    ...m,
    ...level,
    history: recordAnswers(m.history, answers),
    seen: [...m.seen, keysOf(questions)].slice(-SEEN_SETS),
    carry: [],
    carryUntil: 0,
  })
}

/**
 * A set left part-way (after at least one answer, or before any): every question counts as seen,
 * the answers so far feed the weakest-skill history (not the level), and the unanswered
 * questions come back first in this subject's next set for 30 minutes.
 */
export function afterLeave(memory: PracticeMemory, subject: Subject, questions: readonly Question[], answers: readonly Answer[], now: number): PracticeMemory {
  const m = memory.subjects[subject]
  // Any earlier carry-over was put at the front of this set, so it is in `questions` already.
  const carry = questions.slice(answers.length).slice(0, MAX_CARRY)
  return remember(memory, subject, questions, {
    ...m,
    history: recordAnswers(m.history, answers),
    seen: [...m.seen, keysOf(questions)].slice(-SEEN_SETS),
    carry,
    carryUntil: carry.length > 0 ? now + CARRY_MS : 0,
  })
}
