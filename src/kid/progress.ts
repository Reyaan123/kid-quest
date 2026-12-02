/**
 * Per-child practice memory on this device (PRODUCT 14.5): last 20 answers per subject (for the
 * weakest-skill share), the level inside the band, and the passages of the last 5 reading sets.
 */
import { nextLevel, recordAnswers, type Answer } from '../logic/bank/select'
import { isRecord } from '../logic/sanitize'
import type { StorageLike } from '../logic/store'
import { ALL_SUBJECTS, type Subject } from '../logic/types'

type Level = 1 | 2 | 3
const RECENT_SETS = 5

export interface SubjectProgress {
  readonly level: Level
  readonly history: readonly Answer[]
}

export interface Progress {
  readonly subjects: Readonly<Record<Subject, SubjectProgress>>
  /** Passage ids per reading set, newest last. */
  readonly passages: readonly (readonly string[])[]
}

const EMPTY_SUBJECT: SubjectProgress = { level: 1, history: [] }

export const progressKey = (childId: string): string => `mj.skillstats.${childId}`

function emptyProgress(): Progress {
  return { subjects: Object.fromEntries(ALL_SUBJECTS.map((s) => [s, EMPTY_SUBJECT])) as Record<Subject, SubjectProgress>, passages: [] }
}

function sanitizeSubject(raw: unknown): SubjectProgress {
  if (!isRecord(raw)) return EMPTY_SUBJECT
  const level = raw.level === 2 || raw.level === 3 ? raw.level : 1
  const history = (Array.isArray(raw.history) ? raw.history : [])
    .filter((a): a is Answer => isRecord(a) && typeof a.skill === 'string' && typeof a.ok === 'boolean')
    .map((a) => ({ skill: a.skill.slice(0, 40), ok: a.ok }))
  return { level, history: recordAnswers([], history) }
}

export function loadProgress(storage: StorageLike, childId: string): Progress {
  try {
    const raw: unknown = JSON.parse(storage.getItem(progressKey(childId)) ?? 'null')
    if (!isRecord(raw)) return emptyProgress()
    const subjects = isRecord(raw.subjects) ? raw.subjects : {}
    const passages = (Array.isArray(raw.passages) ? raw.passages : [])
      .filter(Array.isArray)
      .map((set) => (set as unknown[]).filter((id): id is string => typeof id === 'string').slice(0, 10))
      .slice(-RECENT_SETS)
    return { subjects: Object.fromEntries(ALL_SUBJECTS.map((s) => [s, sanitizeSubject(subjects[s])])) as Record<Subject, SubjectProgress>, passages }
  } catch {
    return emptyProgress()
  }
}

/** Fold a finished set into the progress (new level, history, recent passages). */
export function afterSet(p: Progress, subject: Subject, answers: readonly Answer[], passageIds: readonly string[]): Progress {
  const current = p.subjects[subject]
  const correct = answers.filter((a) => a.ok).length
  const updated: SubjectProgress = { level: nextLevel(current.level, correct, answers.length), history: recordAnswers(current.history, answers) }
  const passages = passageIds.length > 0 ? [...p.passages, [...new Set(passageIds)]].slice(-RECENT_SETS) : p.passages
  return { subjects: { ...p.subjects, [subject]: updated }, passages }
}

export function saveProgress(storage: StorageLike, childId: string, p: Progress): void {
  try {
    storage.setItem(progressKey(childId), JSON.stringify(p))
  } catch {
    /* private mode: adaptivity resets next time, nothing else breaks */
  }
}

export const recentPassages = (p: Progress): string[] => p.passages.flat()
