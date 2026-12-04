/** What the child UI sees. The paired store implements KidStore, so screens never touch the network. */
import type { Schedule } from '../logic/schedule'
import type { StreakDay } from '../logic/streak'
import type { Lesson, Settings, Subject, Video } from '../logic/types'
import type { QuestDetail, SpendKind } from './cache'
import type { KidPlayState } from './playRules'
import type { Holiday, JarEvent, RequestReason, TimeRequest } from './state'

export const AVATAR_COLORS = ['blue', 'purple', 'teal', 'green', 'gold', 'red'] as const
export type Avatar = (typeof AVATAR_COLORS)[number]

/** Older saves stored an animal name; map those onto an accent colour. */
const LEGACY_AVATARS: Readonly<Record<string, Avatar>> = {
  fox: 'gold',
  owl: 'purple',
  bear: 'teal',
  frog: 'green',
  bunny: 'red',
  croc: 'green',
  orange: 'gold',
  pink: 'red',
}

export function asAvatar(raw: unknown): Avatar {
  const direct = AVATAR_COLORS.find((c) => c === raw)
  if (direct) return direct
  return typeof raw === 'string' ? (LEGACY_AVATARS[raw] ?? 'blue') : 'blue'
}

export interface KidModel {
  readonly childId: string
  readonly name: string
  readonly avatar: Avatar
  readonly stars: number
  readonly questsDone: number
  /** Play time the child can spend right now (server balance minus unsent spending). */
  readonly balanceSeconds: number
  /** Earned today in the family's day (counts against the cap). */
  readonly earnedTodaySeconds: number
  readonly settings: Settings
  readonly subjects: readonly Subject[]
  readonly videos: readonly Video[]
  readonly lessons: readonly Lesson[]
  readonly locked: boolean
  readonly lockedUntil: string | null
  readonly schedule: Schedule
  /** The grown-up's holiday ranges (family-local days). */
  readonly holidays: readonly Holiday[]
  readonly timeZone: string
  readonly parentName: string
  /** Local schedule clock (same rules as the server's play_state) plus the server-only blocks (play cap). */
  readonly playState: KidPlayState
  readonly streakDays: number
  readonly streakWeek: readonly StreakDay[]
  readonly wordList: readonly string[]
  readonly pendingRequest: TimeRequest | null
  readonly lastRequest: TimeRequest | null
  readonly requestsToday: number
  readonly serverOffsetMs: number
  /** Finished sets waiting to sync. */
  readonly pendingQuests: number
  /** A set passed today is known on this device (synced or still queued): today's streak dot is lit. */
  readonly passedToday: boolean
  /** Jar changes by grown-ups or rules, newest first (round 2 `jar_events`; empty for an older server). */
  readonly jarEvents: readonly JarEvent[]
  /** `kid_state.features`: which round-2 server behaviours are on. */
  readonly features: readonly string[]
}

export interface QuestResult {
  /** The server's quest token from startQuest; null when practising without one (offline start). */
  readonly questId: string | null
  readonly subject: Subject | 'lesson'
  readonly correct: number
  readonly total: number
  readonly lessonId: string | null
  readonly detail?: readonly QuestDetail[]
}

export interface QuestOutcome {
  readonly passed: boolean
  readonly stars: number
  readonly secondsAwarded: number
  /** The daily limit cut the reward short or to zero. */
  readonly capped: boolean
  /** Saved on the device; time is granted once it syncs. */
  readonly queued: boolean
  /** The server refused the result (it will not be retried). */
  readonly rejected: boolean
  /** Practised without a server token (offline start): no minutes. */
  readonly unrewarded: boolean
  /** The server said the set was finished too quickly to count. */
  readonly tooFast: boolean
  /** The set was replaced by a newer one started on another screen (`quest_replaced`). */
  readonly replaced?: boolean
  /** Streak after this set, when the server said so. */
  readonly streakDays: number | null
}

export type StartBlock = 'bedtime' | 'subject_off' | null

/** Answer to "may I start a practice set?" */
export interface QuestStart {
  /** Token to finish the set with; null means this set is practice only. */
  readonly questId: string | null
  /** Exactly how many questions to ask. */
  readonly total: number
  /** Shown above the questions, e.g. when offline. */
  readonly notice: string | null
  /** The server refused to start: show that state instead of questions. */
  readonly blocked?: StartBlock
}

export type AskResult =
  | { readonly ok: true; readonly request: TimeRequest }
  | { readonly ok: false; readonly code: 'not_now' | 'daily_limit' | 'offline' | 'error'; readonly error: string }

export interface KidStore {
  model(): KidModel
  /** Ask the server for a quest token and the question count. */
  startQuest(subject: Subject | 'lesson', lessonId: string | null): Promise<QuestStart>
  completeQuest(result: QuestResult): Promise<QuestOutcome>
  /** Spend whole seconds of play time on a video or game. */
  spend(seconds: number, kind?: SpendKind, ref?: string): void
  /** Push spent time to the server. */
  flush(): Promise<void>
  /** Pull the latest state. */
  refresh(): Promise<void>
  requestTime(minutes: 5 | 10 | 15, reason: RequestReason): Promise<AskResult>
  cancelRequest(id: string): Promise<boolean>
  /** Called when data changed from outside the current screen. */
  onChange(listener: () => void): () => void
  stop(): void
}

export function dailyFraction(model: KidModel): number {
  const cap = model.settings.dailyMaxMinutes * 60
  return cap <= 0 ? 0 : Math.max(0, Math.min(1, model.earnedTodaySeconds / cap))
}

export const capReached = (model: KidModel): boolean => model.earnedTodaySeconds >= model.settings.dailyMaxMinutes * 60

/** The server's limit on asks per family day (API 4.5, `daily_limit`). */
export const ASKS_PER_DAY = 5

/** Server-corrected "now" for schedule and request expiry checks. */
export const serverNow = (model: KidModel, deviceNow: number = Date.now()): Date => new Date(deviceNow + model.serverOffsetMs)
