import { ALL_SUBJECTS, type AppState, type Difficulty, type Settings, type Subject, type Video } from './types'
import { STARTER_VIDEOS } from './content'
import { sanitizeLessons } from './lessonSanitize'
import { clampInt, cleanText, isRecord } from './sanitize'
import { isVideoId } from './youtube'

export { clampInt, cleanText }

export const STORAGE_KEY = 'kidquest.state.v1'
const MAX_VIDEOS = 60
const BACKUP_KIND = 'kid-quest-backup'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export const DEFAULT_SETTINGS: Settings = {
  minutesPerQuest: 10,
  dailyMaxMinutes: 60,
  questionsPerQuest: 5,
  passMark: 4,
  difficulty: 1,
  subjects: ALL_SUBJECTS,
}

/** 1–4 distinct known subjects, in catalogue order; anything missing or invalid means all four. */
export function sanitizeSubjects(raw: unknown): readonly Subject[] {
  if (!Array.isArray(raw)) return ALL_SUBJECTS
  const picked = ALL_SUBJECTS.filter((s) => raw.includes(s))
  return picked.length > 0 ? picked : ALL_SUBJECTS
}

export function defaultState(): AppState {
  return {
    version: 1,
    childName: '',
    pinHash: null,
    settings: DEFAULT_SETTINGS,
    videos: STARTER_VIDEOS,
    lessons: [],
    balanceSeconds: 0,
    earnedToday: { date: '', seconds: 0 },
    stars: 0,
    questsDone: 0,
  }
}

export function sanitizeSettings(raw: unknown): Settings {
  const r = isRecord(raw) ? raw : {}
  const d = DEFAULT_SETTINGS
  const questionsPerQuest = clampInt(r.questionsPerQuest, 3, 10, d.questionsPerQuest)
  return {
    minutesPerQuest: clampInt(r.minutesPerQuest, 1, 60, d.minutesPerQuest),
    dailyMaxMinutes: clampInt(r.dailyMaxMinutes, 5, 300, d.dailyMaxMinutes),
    questionsPerQuest,
    passMark: clampInt(r.passMark, 1, questionsPerQuest, Math.min(d.passMark, questionsPerQuest)),
    difficulty: clampInt(r.difficulty, 1, 3, d.difficulty) as Difficulty,
    subjects: sanitizeSubjects(r.subjects),
  }
}

export function sanitizeVideos(raw: unknown): Video[] {
  if (!Array.isArray(raw)) return [...STARTER_VIDEOS]
  const seen = new Set<string>()
  const out: Video[] = []
  for (const item of raw) {
    if (!isRecord(item) || typeof item.id !== 'string' || !isVideoId(item.id) || seen.has(item.id)) continue
    seen.add(item.id)
    out.push({ id: item.id, title: cleanText(item.title, 80) || 'Video' })
    if (out.length >= MAX_VIDEOS) break
  }
  return out
}

export function sanitizeState(raw: unknown): AppState {
  const base = defaultState()
  if (!isRecord(raw)) return base
  const ledger = isRecord(raw.earnedToday) ? raw.earnedToday : {}
  const date = typeof ledger.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ledger.date) ? ledger.date : ''
  return {
    version: 1,
    childName: cleanText(raw.childName, 20),
    pinHash: typeof raw.pinHash === 'string' && /^[0-9a-f]{64}$/.test(raw.pinHash) ? raw.pinHash : null,
    settings: sanitizeSettings(raw.settings),
    videos: sanitizeVideos(raw.videos),
    lessons: sanitizeLessons(raw.lessons),
    balanceSeconds: clampInt(raw.balanceSeconds, 0, 86_400, 0),
    earnedToday: { date, seconds: date ? clampInt(ledger.seconds, 0, 86_400, 0) : 0 },
    stars: clampInt(raw.stars, 0, 1_000_000, 0),
    questsDone: clampInt(raw.questsDone, 0, 1_000_000, 0),
  }
}

export interface LoadResult {
  readonly state: AppState
  /** True when saved data existed but could not be read. */
  readonly recovered: boolean
}

export function loadState(storage: StorageLike): LoadResult {
  let text: string | null
  try {
    text = storage.getItem(STORAGE_KEY)
  } catch {
    return { state: defaultState(), recovered: true }
  }
  if (text === null) return { state: defaultState(), recovered: false }
  try {
    return { state: sanitizeState(JSON.parse(text)), recovered: false }
  } catch {
    return { state: defaultState(), recovered: true }
  }
}

/** Returns false when the browser refuses to store (private mode, quota). */
export function saveState(storage: StorageLike, state: AppState): boolean {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export function exportBackup(state: AppState, now: Date): string {
  return JSON.stringify({ kind: BACKUP_KIND, exportedAt: now.toISOString(), state }, null, 2)
}

export function importBackup(text: string): AppState {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('That file is not valid JSON.')
  }
  if (!isRecord(parsed) || parsed.kind !== BACKUP_KIND || !isRecord(parsed.state)) {
    throw new Error('That file is not a Kid Quest backup.')
  }
  return sanitizeState(parsed.state)
}
