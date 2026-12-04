/**
 * The demo backend's single stored document: one array per database table, rows in the same snake_case shape
 * as Postgres. Timestamps are stored as ISO strings with `Z`; read paths reformat them like PostgREST.
 */

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json }
export type JsonObject = { [key: string]: Json }

export interface UserRow {
  id: string
  email: string | null
  is_anonymous: boolean
  user_metadata: JsonObject
  created_at: string
}

export interface ProfileRow {
  id: string
  display_name: string
  timezone: string
  teaching: boolean
  onboarded: boolean
  created_at: string
}

export interface ChildRecord {
  id: string
  owner_id: string
  nickname: string
  avatar: string
  settings: JsonObject
  schedule: JsonObject
  word_list: string[]
  videos: { id: string; title: string }[]
  balance_seconds: number
  earned_date: string | null
  earned_seconds: number
  stars: number
  quests_done: number
  locked: boolean
  locked_until: string | null
  created_at: string
  updated_at: string
  /** Family-local day the play counter belongs to, and the seconds played that day (daily play cap). */
  played_date: string | null
  played_seconds: number
  /** Last family-local day the carry-over trim ran. */
  rolled_date: string | null
  /** Seconds the last `roll_day` trimmed away (carry-over), still available to pay for late play of the day before. */
  rolled_trim_seconds: number
  /** Seconds played per family-local day (the play cap is judged on the day a batch really happened). */
  played_by_day: Record<string, number>
  /** Who set the pause in force and when (internal; a requests-only member cannot lift or shorten someone else's). */
  locked_by: string | null
  locked_at: string | null
}

export interface DeviceRow {
  user_id: string
  child_id: string
  label: string
  paired_at: string
  last_seen: string
}

export interface PairingCodeRow {
  code: string
  child_id: string
  created_by: string
  expires_at: string
}

export interface PairAttemptRow {
  user_id: string
  at: string
}

export interface ClassRow {
  id: string
  teacher_id: string
  name: string
  join_code: string
  created_at: string
}

export interface ClassMemberRow {
  class_id: string
  child_id: string
  added_by: string
}

export interface MaterialRow {
  id: string
  author_id: string
  title: string
  content: string
  created_at: string
}

export interface MaterialChunkRow {
  id: number
  material_id: string
  author_id: string
  chunk_index: number
  content: string
}

export interface LessonRow {
  id: string
  author_id: string
  title: string
  text: string
  questions: Json[]
  status: 'draft' | 'published'
  created_at: string
  updated_at: string
}

export interface AssignmentRow {
  id: string
  lesson_id: string
  class_id: string | null
  child_id: string | null
  assigned_by: string
  created_at: string
}

export interface DetailEntry {
  s: string
  ok: boolean
  q: string
  a: string
  c: string
}

export interface QuestLogRow {
  id: number
  child_id: string
  lesson_id: string | null
  subject: string
  correct: number
  total: number
  seconds_awarded: number
  created_at: string
  passed: boolean | null
  detail: DetailEntry[] | null
  duration_s: number | null
}

export interface QuestTokenRow {
  id: string
  child_id: string
  subject: string
  lesson_id: string | null
  expected_total: number
  started_at: string
  expires_at: string
  result: JsonObject | null
  /** Set when a newer set was started on another screen (one open quest per child). */
  voided_at: string | null
}

export interface SpendBatchRow {
  batch_id: string
  child_id: string
  created_at: string
}

export type RequestStatus = 'pending' | 'approved' | 'denied' | 'expired' | 'cancelled'

export interface TimeRequestRow {
  id: string
  child_id: string
  minutes: number
  reason: string
  status: RequestStatus
  granted_minutes: number | null
  created_at: string
  expires_at: string
  decided_at: string | null
  decided_by: string | null
  note: string | null
}

export interface ActivityRow {
  id: number
  child_id: string
  at: string
  ended_at: string | null
  kind: string
  actor: 'child' | 'parent' | 'system'
  actor_id: string | null
  data: JsonObject
}

export interface RateEventRow {
  user_id: string
  bucket: string
  at: string
}

export interface AiUsageRow {
  author_id: string
  day: string
  calls: number
}

export type FamilyRole = 'full' | 'requests'

export interface FamilyMemberRow {
  owner_id: string
  member_id: string
  role: FamilyRole
  created_at: string
}

export interface InviteCodeRow {
  code: string
  owner_id: string
  role: FamilyRole
  created_at: string
  expires_at: string
}

export interface Tables {
  profiles: ProfileRow[]
  children: ChildRecord[]
  devices: DeviceRow[]
  pairing_codes: PairingCodeRow[]
  pair_attempts: PairAttemptRow[]
  classes: ClassRow[]
  class_members: ClassMemberRow[]
  materials: MaterialRow[]
  material_chunks: MaterialChunkRow[]
  lessons: LessonRow[]
  assignments: AssignmentRow[]
  quest_log: QuestLogRow[]
  quest_tokens: QuestTokenRow[]
  spend_batches: SpendBatchRow[]
  time_requests: TimeRequestRow[]
  activity_events: ActivityRow[]
  rate_events: RateEventRow[]
  ai_usage: AiUsageRow[]
  family_members: FamilyMemberRow[]
  invite_codes: InviteCodeRow[]
}

export type TableName = keyof Tables

/** Which auth session each app holds (the apps keep separate logins, see `authStorageKey`). */
export type AppKey = 'grownup' | 'kid'

export const DEMO_DOC_VERSION = 1

export interface DemoDoc {
  v: typeof DEMO_DOC_VERSION
  seeded_at: string
  /** bigserial counters */
  seq: { activity_events: number; quest_log: number; material_chunks: number }
  users: UserRow[]
  sessions: Record<AppKey, string | null>
  tables: Tables
}

/** A database error in the shape PostgREST hands supabase-js. */
export interface DbErrorShape {
  readonly code: string
  readonly message: string
  readonly details: string | null
  readonly hint: string | null
}

export class DbError extends Error implements DbErrorShape {
  readonly code: string
  readonly details: string | null
  readonly hint: string | null
  constructor(code: string, message: string, details: string | null = null) {
    super(message)
    this.code = code
    this.details = details
    this.hint = null
  }
  toJSON(): DbErrorShape {
    return { code: this.code, message: this.message, details: this.details, hint: this.hint }
  }
}

/** `raise exception '<code>' using errcode = 'P0001'` */
export const raise = (code: string, details: string | null = null): never => {
  throw new DbError('P0001', code, details)
}

export const denied = (what: string): never => {
  throw new DbError('42501', `permission denied for ${what}`)
}

export const checkViolation = (table: string, constraint: string): never => {
  throw new DbError('23514', `new row for relation "${table}" violates check constraint "${constraint}"`)
}
