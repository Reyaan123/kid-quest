/**
 * Parent-app view of the family contract (docs/overhaul/API.md, PRODUCT.md 13.2), camelCase.
 * Local to src/parent until src/shared/contracts.ts exists; keep the shapes identical to it.
 */
export type Subject = 'math' | 'spelling' | 'reading' | 'patterns'
export type SubjectOrLesson = Subject | 'lesson'
export type GradeBand = 1 | 2 | 3
export type AvatarColor = 'blue' | 'purple' | 'teal' | 'green' | 'gold' | 'red'
export type HHMM = string

export interface DayWindow {
  readonly playFrom: HHMM
  readonly playUntil: HHMM
  readonly bedtime: HHMM
}

export interface Schedule {
  readonly v: 1
  readonly enabled: boolean
  /** ISO weekdays, Monday = 1. */
  readonly schoolDays: readonly number[]
  readonly school: DayWindow
  readonly free: DayWindow
  readonly wake: HHMM
}

/** children.settings. `subjects` is absent when all four are on. */
export interface Rules {
  readonly minutesPerQuest: number
  readonly dailyMaxMinutes: number
  readonly questionsPerQuest: number
  readonly passMark: number
  readonly difficulty: GradeBand
  readonly subjects?: readonly Subject[]
  /** "If I don't answer" rule; needs the server feature 'auto_answer' (BACKEND-TODO 1). */
  readonly autoAnswer?: AutoAnswer
}

export interface AutoAnswer {
  readonly mode: 'deny' | 'give'
  readonly upTo: 5 | 10 | 15
  readonly ifPassedToday: boolean
}

export type PlayBlock = 'ok' | 'paused' | 'bedtime' | 'before_window' | 'after_window' | 'empty'

export interface PlayState {
  readonly canPlay: boolean
  readonly canPractice: boolean
  readonly block: PlayBlock
  readonly until: string | null
}

export type RequestReason = 'finish_video' | 'finish_game' | 'weekend' | 'with_friend' | 'something_else'
export type RequestStatus = 'pending' | 'approved' | 'denied' | 'expired' | 'cancelled'

export interface TimeRequest {
  readonly id: string
  readonly childId: string
  readonly minutes: number
  readonly reason: RequestReason
  readonly status: RequestStatus
  readonly grantedMinutes: number | null
  readonly createdAt: string
  readonly expiresAt: string
  readonly decidedAt: string | null
}

export interface NamedRequest extends TimeRequest {
  readonly nickname: string
}

export type ChildStatus = 'playing' | 'practising' | 'online' | 'offline' | 'no_device'

export interface QuestionDetail {
  readonly s: string
  readonly ok: boolean
  readonly q: string
  readonly a: string
  readonly c: string
}

interface ItemBase {
  readonly id: string
  readonly childId: string
  readonly nickname: string
  readonly at: string
  readonly actorId: string | null
}

export type ActivityItem = ItemBase &
  (
    | {
        readonly kind: 'practice'
        readonly data: {
          readonly subject: SubjectOrLesson
          readonly lessonTitle?: string
          readonly correct: number
          readonly total: number
          readonly passed: boolean
          readonly secondsAwarded: number
          readonly capped: boolean
          readonly detail: readonly QuestionDetail[] | null
        }
      }
    | {
        readonly kind: 'play'
        readonly endedAt: string | null
        readonly data: { readonly type: 'video' | 'game'; readonly ref: string; readonly title: string; readonly seconds: number }
      }
    | { readonly kind: 'bonus'; readonly data: { readonly minutes: number } }
    | {
        readonly kind: 'request'
        readonly data: {
          readonly requestId: string
          readonly minutes: number
          readonly reason: RequestReason
          readonly status: RequestStatus | null
          readonly grantedMinutes: number | null
        }
      }
    | {
        readonly kind: 'decision'
        readonly data: { readonly requestId: string; readonly approved: boolean; readonly minutesRequested: number; readonly minutesGranted: number }
      }
    | { readonly kind: 'pause'; readonly data: { readonly until: string | null; readonly mode: 'hour' | 'tomorrow' | 'indefinite' } }
    | { readonly kind: 'resume' | 'pause_ended'; readonly data: Record<string, never> }
    | {
        readonly kind: 'rules'
        readonly data: { readonly changes: readonly RuleChange[]; readonly truncated: boolean }
      }
    | { readonly kind: 'words'; readonly data: { readonly count: number } }
    | { readonly kind: 'device_linked' | 'device_unlinked'; readonly data: { readonly label: string } }
  )

export interface RuleChange {
  readonly key: string
  readonly from: unknown
  readonly to: unknown
}

export interface ChildToday {
  readonly id: string
  readonly nickname: string
  readonly avatar: AvatarColor
  readonly rules: Rules
  readonly schedule: Schedule
  readonly balanceSeconds: number
  readonly locked: boolean
  readonly lockedUntil: string | null
  readonly earnedTodaySeconds: number
  readonly setsToday: number
  readonly passedToday: number
  readonly correctToday: number
  readonly totalToday: number
  readonly playedTodaySeconds: number
  readonly givenTodaySeconds: number
  readonly status: ChildStatus
  readonly statusDetail: { readonly title?: string; readonly subject?: SubjectOrLesson }
  readonly lastSeen: string | null
  readonly playState: PlayState
  readonly pendingRequest: TimeRequest | null
  readonly streakDays: number
  readonly recent: readonly ActivityItem[]
  /** Server capabilities (docs/overhaul/BACKEND-TODO.md): 'auto_answer', 'jar_adjust'. */
  readonly features: readonly string[]
}

export interface Video {
  readonly id: string
  readonly title: string
}

/** A children row as the owner reads it. */
export interface ChildRecord {
  readonly id: string
  readonly nickname: string
  readonly avatar: AvatarColor
  readonly rules: Rules
  readonly schedule: Schedule
  readonly wordList: readonly string[]
  readonly videos: readonly Video[]
  readonly balanceSeconds: number
  readonly locked: boolean
  readonly lockedUntil: string | null
  readonly createdAt: string | null
}

export interface Device {
  readonly userId: string
  readonly label: string
  readonly pairedAt: string
  readonly lastSeen: string | null
}

export interface Profile {
  readonly id: string
  readonly displayName: string
  readonly timezone: string
  readonly teaching: boolean
  readonly onboarded: boolean
}

export interface WeekTotals {
  readonly sets: number
  readonly passed: number
  readonly correct: number
  readonly total: number
  readonly earnedS: number
  readonly playedS: number
  readonly givenS: number
}

export interface WeekDay {
  readonly date: string
  readonly sets: number
  readonly passed: number
  readonly earnedS: number
  readonly playedS: number
}

export interface SkillScore {
  readonly skill: string
  readonly correct: number
  readonly total: number
}

export interface WeeklySummary {
  readonly weekStart: string
  readonly hasPrevData: boolean
  readonly totals: WeekTotals
  readonly prevTotals: WeekTotals
  readonly days: readonly WeekDay[]
  readonly subjects: readonly { readonly subject: SubjectOrLesson; readonly sets: number; readonly correct: number; readonly total: number }[]
  readonly skills: readonly SkillScore[]
  readonly videos: readonly { readonly id: string; readonly title: string; readonly seconds: number }[]
  readonly requests: { readonly asked: number; readonly approved: number; readonly denied: number }
  readonly streakDays: number
}

export interface ChildInsights {
  readonly subjects: readonly {
    readonly subject: Subject
    readonly weeks: readonly { readonly weekStart: string; readonly correct: number; readonly total: number }[]
  }[]
  readonly skills: readonly SkillScore[]
}

export interface ClassRow {
  readonly id: string
  readonly name: string
  readonly joinCode: string
}
