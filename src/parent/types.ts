import type { Question } from '../logic/types'
import type { LessonStatus } from './draft'

export interface Profile {
  readonly id: string
  readonly display_name: string | null
}

export interface ClassRow {
  readonly id: string
  readonly name: string
  readonly join_code: string
}

export interface MemberRow {
  readonly child_id: string
  readonly nickname: string
  readonly avatar: string
}

export interface MaterialRow {
  readonly id: string
  readonly title: string
  readonly created_at: string
  readonly chunks: number
}

export interface LessonRow {
  readonly id: string
  readonly title: string
  readonly text: string
  readonly questions: readonly Question[]
  readonly status: LessonStatus
  readonly updated_at: string
}

export interface QuestLogRow {
  readonly id: number
  readonly subject: string
  readonly correct: number
  readonly total: number
  readonly seconds_awarded: number
  readonly created_at: string
}

export interface DeviceRow {
  readonly user_id: string
  readonly label: string | null
  readonly paired_at: string
  readonly last_seen: string | null
}

/** An assignment with the names needed to show it. */
export interface AssignmentRow {
  readonly id: string
  readonly lesson_id: string
  readonly lesson_title: string
  readonly lesson_status: LessonStatus
  readonly class_id: string | null
  readonly child_id: string | null
  readonly target_name: string
}
