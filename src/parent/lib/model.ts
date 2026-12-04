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
  /** No-school days (holidays): these dates use the `free` window. Absent = none (API.md 14.6). */
  readonly overrides?: readonly Holiday[]
}

/** One no-school date range, both ends included (YYYY-MM-DD, family-local). */
export interface Holiday {
  readonly from: string
  readonly to: string
  readonly type: 'free'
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
  /** Most minutes of videos and games a day, 15..300 (feature 'play_cap'). Absent = no limit. */
  readonly dailyPlayMaxMinutes?: number
  /** Most minutes the jar keeps overnight, 0..120 (feature 'carry_over'). Absent = everything carries over. */
  readonly carryOverMaxMinutes?: number
}

export interface AutoAnswer {
  readonly mode: 'deny' | 'give'
  readonly upTo: 5 | 10 | 15
  readonly ifPassedToday: boolean
}

export type PlayBlock = 'ok' | 'paused' | 'bedtime' | 'before_window' | 'after_window' | 'play_cap' | 'empty'

export interface PlayState {
  readonly canPlay: boolean
  readonly canPractice: boolean
  readonly block: PlayBlock
  readonly until: string | null
}

export type RequestReason = 'finish_video' | 'finish_game' | 'weekend' | 'with_friend' | 'something_else'
export type RequestStatus = 'pending' | 'approved' | 'denied' | 'expired' | 'cancelled'
/** A short reason sent with an answer (decide_request p_note, API.md 14.5). */
export type RequestNote = 'do_a_set' | 'dinner' | 'homework' | 'bedtime_soon'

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
  readonly note: RequestNote | null
  /** Who answered (API.md 15.7): a grown-up's name; null while pending, for the automatic answer, expired or cancelled. */
  readonly answeredByName: string | null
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
  /** The grown-up's display name for parent events (null for child/system events or a removed account). */
  readonly actorName: string | null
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
          /** Seconds from start to finish, when the server recorded it. */
          readonly durationS: number | null
        }
      }
    | {
        readonly kind: 'play'
        readonly endedAt: string | null
        readonly data: {
          readonly type: 'video' | 'game'
          readonly ref: string
          readonly title: string
          readonly seconds: number
          /** Charged while play was closed (a device that caught up late, API.md 14.3). */
          readonly late: boolean
        }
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
        readonly data: {
          readonly requestId: string
          readonly approved: boolean
          readonly minutesRequested: number
          readonly minutesGranted: number
          /** Answered by the "If I don't answer" rule. */
          readonly auto: boolean
          readonly note: RequestNote | null
        }
      }
    | { readonly kind: 'adjust'; readonly data: { readonly minutes: number; readonly reason: AdjustReason | null } }
    | { readonly kind: 'pause'; readonly data: { readonly until: string | null; readonly mode: 'hour' | 'tomorrow' | 'indefinite' } }
    | { readonly kind: 'resume' | 'pause_ended'; readonly data: Record<string, never> }
    | {
        readonly kind: 'rules'
        readonly data: { readonly changes: readonly RuleChange[]; readonly truncated: boolean; readonly setup: boolean }
      }
    | { readonly kind: 'words'; readonly data: { readonly count: number } }
    | { readonly kind: 'device_linked' | 'device_unlinked'; readonly data: { readonly label: string } }
    | {
        readonly kind: 'member_joined' | 'member_left' | 'member_removed' | 'role_changed'
        readonly data: { readonly memberId: string; readonly name: string; readonly role: MemberRole; readonly from: MemberRole | null }
      }
  )

/** Why minutes were taken back (adjust_jar p_reason; 'carry_over' is the nightly trim). */
export type AdjustReason = 'undo' | 'consequence' | 'mistake' | 'carry_over'

/** The caller's role for a child (today_overview `role`, API.md 14.7). */
export type FamilyRole = 'owner' | 'full' | 'requests'
export type MemberRole = 'full' | 'requests'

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
  /** Server capabilities (API.md 14.1): 'auto_answer', 'jar_adjust', 'family_members', ... */
  readonly features: readonly string[]
  /** What the signed-in grown-up may do for this child ('owner' on servers without the key). */
  readonly role: FamilyRole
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
  readonly ownerId: string | null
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

// ------------------------------------------------------------------ family (API.md 14.7)

export interface FamilyMember {
  readonly memberId: string
  readonly displayName: string
  readonly role: MemberRole
  readonly createdAt: string
}

export interface FamilyInvite {
  readonly code: string
  readonly role: MemberRole
  readonly expiresAt: string
}

export interface Membership {
  readonly ownerId: string
  readonly ownerName: string
  readonly role: MemberRole
  readonly createdAt: string
}

export interface FamilyInfo {
  readonly members: readonly FamilyMember[]
  readonly invites: readonly FamilyInvite[]
  readonly memberOf: readonly Membership[]
}
