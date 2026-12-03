/**
 * The child app's side of src/logic/practiceMemory.ts (anti-gaming levels, seen questions, passage
 * memory, left sets). Loaded with the practice code, never in the first load.
 */
import type { Answer, Band } from '../logic/bank/select'
import { afterLeave, afterSet, loadMemory, saveMemory, setInput } from '../logic/practiceMemory'
import { isRecord } from '../logic/sanitize'
import type { StorageLike } from '../logic/store'
import type { Question, Subject } from '../logic/types'
import { activeSetKey, clearActiveSet, PAGE_TOKEN, type SetStorage } from './stoppedSet'

type Store = StorageLike & SetStorage

const SUBJECTS: readonly Subject[] = ['math', 'spelling', 'reading', 'patterns']

interface ActiveSet {
  readonly owner?: string
  readonly subject: Subject
  readonly questions: readonly Question[]
  readonly answers: readonly Answer[]
}

/** What makeSet needs for this child, band and subject. */
export function memoryInput(storage: Store, childId: string, band: Band, subject: Subject, now: number) {
  return setInput(loadMemory(storage, childId, band), subject, now)
}

/** Current level (1–3) per subject, for the Home rows. */
export function levelOf(storage: Store, childId: string, band: Band, subject: Subject): 1 | 2 | 3 {
  return loadMemory(storage, childId, band).subjects[subject].level
}

export function recordFinished(storage: Store, childId: string, band: Band, subject: Subject, questions: readonly Question[], answers: readonly Answer[]): void {
  saveMemory(storage, childId, afterSet(loadMemory(storage, childId, band), subject, questions, answers))
  clearActiveSet(storage, childId)
}

export function recordLeft(storage: Store, childId: string, band: Band, subject: Subject, questions: readonly Question[], answers: readonly Answer[], now: number): void {
  saveMemory(storage, childId, afterLeave(loadMemory(storage, childId, band), subject, questions, answers, now))
  clearActiveSet(storage, childId)
}

/** Save the open set after every answer, so a reload counts as leaving it. */
export function saveActiveSet(storage: Store, childId: string, set: ActiveSet): void {
  try {
    storage.setItem(activeSetKey(childId), JSON.stringify({ ...set, owner: PAGE_TOKEN }))
  } catch {
    /* blocked storage: the set simply isn't remembered */
  }
}

function readActiveSet(storage: Store, childId: string): ActiveSet | null {
  try {
    const raw: unknown = JSON.parse(storage.getItem(activeSetKey(childId)) ?? 'null')
    if (!isRecord(raw) || !SUBJECTS.includes(raw.subject as Subject) || !Array.isArray(raw.questions) || !Array.isArray(raw.answers)) return null
    const answers = raw.answers.filter((a): a is Answer => isRecord(a) && typeof a.skill === 'string' && typeof a.ok === 'boolean')
    return { owner: typeof raw.owner === 'string' ? raw.owner : undefined, subject: raw.subject as Subject, questions: raw.questions as Question[], answers }
  } catch {
    return null
  }
}

/** On launch: a set that was open when the app closed counts as left. Returns true when there was one. */
export function settleStoppedSet(storage: Store, childId: string, band: Band, now: number): boolean {
  const set = readActiveSet(storage, childId)
  // A set started by this page load is running right now: leave it alone.
  if (set?.owner === PAGE_TOKEN) return false
  clearActiveSet(storage, childId)
  if (!set) return false
  // Every question answered (closed on the last feedback card): that set was finished, not left.
  if (set.answers.length >= set.questions.length) {
    recordFinished(storage, childId, band, set.subject, set.questions, set.answers)
    return false
  }
  recordLeft(storage, childId, band, set.subject, set.questions, set.answers, now)
  return true
}
