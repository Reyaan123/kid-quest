/**
 * What the kid UI sees. Both modes (standalone and paired) implement KidStore,
 * so screens never care where the data comes from.
 */
import type { Lesson, Settings, Subject, Video } from '../logic/types'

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
  readonly name: string
  readonly avatar: Avatar
  readonly stars: number
  readonly questsDone: number
  /** Play time the child can spend right now. */
  readonly balanceSeconds: number
  readonly earnedTodaySeconds: number
  readonly settings: Settings
  readonly videos: readonly Video[]
  readonly lessons: readonly Lesson[]
  /** A parent paused play time (paired mode only). */
  readonly locked: boolean
  /** Finished quests waiting to sync (paired mode only). */
  readonly pendingQuests: number
}

export interface QuestResult {
  /** The server's quest token from startQuest; null when practising without one (standalone, or offline). */
  readonly questId: string | null
  readonly subject: Subject | 'lesson'
  readonly correct: number
  readonly total: number
  readonly lessonId: string | null
}

export interface QuestOutcome {
  readonly passed: boolean
  readonly stars: number
  readonly secondsAwarded: number
  /** The daily limit cut the reward short. */
  readonly capped: boolean
  /** Saved on the device; time is granted once it syncs. */
  readonly queued: boolean
  /** The server refused the result (it will not be retried). */
  readonly rejected: boolean
  /** Practised without a server token (offline start): stars only, no screen time. */
  readonly unrewarded: boolean
  /** The server said the quest was finished too quickly to count. */
  readonly tooFast: boolean
}

/** Answer to "may I start a practice set?" */
export interface QuestStart {
  /** Token to finish the quest with; null means this set earns stars only. */
  readonly questId: string | null
  /** Exactly how many questions to ask. */
  readonly total: number
  /** Shown above the questions, e.g. when offline. */
  readonly notice: string | null
}

export interface KidStore {
  model(): KidModel
  /** Ask the server for a quest token (paired) or just the question count (standalone). */
  startQuest(subject: Subject | 'lesson', lessonId: string | null): Promise<QuestStart>
  completeQuest(result: QuestResult): Promise<QuestOutcome>
  /** Spend whole seconds of play time. */
  spend(seconds: number): void
  /** Push spent time to the server (no-op when standalone). */
  flush(): Promise<void>
  /** Pull the latest state (no-op when standalone). */
  refresh(): Promise<void>
  /** Called when data changed from outside the current screen. */
  onChange(listener: () => void): () => void
  stop(): void
}

export function dailyFraction(model: KidModel): number {
  const cap = model.settings.dailyMaxMinutes * 60
  return cap <= 0 ? 0 : Math.max(0, Math.min(1, model.earnedTodaySeconds / cap))
}

/** Minutes, rounded for display ("3 min"). */
export function minutesLabel(seconds: number): string {
  return `${Math.round(seconds / 60)} min`
}
