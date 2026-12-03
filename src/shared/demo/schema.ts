/** Column lists, keys, foreign-key relations and output formatting of the tables the demo serves. */
import { pgTs } from './time'
import type { TableName } from './types'

export const COLUMNS: Readonly<Record<TableName, readonly string[]>> = {
  profiles: ['id', 'display_name', 'created_at', 'timezone', 'teaching', 'onboarded'],
  children: ['id', 'owner_id', 'nickname', 'avatar', 'settings', 'videos', 'balance_seconds', 'earned_date', 'earned_seconds',
    'stars', 'quests_done', 'locked', 'updated_at', 'schedule', 'word_list', 'locked_until', 'created_at', 'played_date', 'played_seconds',
    'rolled_date'],
  devices: ['user_id', 'child_id', 'label', 'paired_at', 'last_seen'],
  pairing_codes: ['code', 'child_id', 'created_by', 'expires_at'],
  pair_attempts: ['user_id', 'at'],
  classes: ['id', 'teacher_id', 'name', 'join_code', 'created_at'],
  class_members: ['class_id', 'child_id', 'added_by'],
  materials: ['id', 'author_id', 'title', 'content', 'created_at'],
  material_chunks: ['id', 'material_id', 'author_id', 'chunk_index', 'content', 'embedding'],
  lessons: ['id', 'author_id', 'title', 'text', 'questions', 'status', 'created_at', 'updated_at'],
  assignments: ['id', 'lesson_id', 'class_id', 'child_id', 'assigned_by', 'created_at'],
  quest_log: ['id', 'child_id', 'lesson_id', 'subject', 'correct', 'total', 'seconds_awarded', 'created_at', 'passed', 'detail', 'duration_s'],
  quest_tokens: ['id', 'child_id', 'subject', 'lesson_id', 'expected_total', 'started_at', 'expires_at', 'result'],
  spend_batches: ['batch_id', 'child_id', 'created_at'],
  time_requests: ['id', 'child_id', 'minutes', 'reason', 'status', 'granted_minutes', 'created_at', 'expires_at', 'decided_at', 'decided_by', 'note'],
  activity_events: ['id', 'child_id', 'at', 'ended_at', 'kind', 'actor', 'actor_id', 'data'],
  rate_events: ['user_id', 'bucket', 'at'],
  ai_usage: ['author_id', 'day', 'calls'],
  family_members: ['owner_id', 'member_id', 'role', 'created_at'],
  invite_codes: ['code', 'owner_id', 'role', 'created_at', 'expires_at'],
}

export const PRIMARY_KEY: Readonly<Record<TableName, readonly string[]>> = {
  profiles: ['id'], children: ['id'], devices: ['user_id'], pairing_codes: ['code'], pair_attempts: ['user_id', 'at'],
  classes: ['id'], class_members: ['class_id', 'child_id'], materials: ['id'], material_chunks: ['id'], lessons: ['id'],
  assignments: ['id'], quest_log: ['id'], quest_tokens: ['id'], spend_batches: ['batch_id'], time_requests: ['id'],
  activity_events: ['id'], rate_events: ['user_id', 'bucket', 'at'], ai_usage: ['author_id', 'day'],
  family_members: ['owner_id', 'member_id'], invite_codes: ['code'],
}

const TIMESTAMPS = new Set(['created_at', 'updated_at', 'locked_until', 'paired_at', 'last_seen', 'expires_at', 'at', 'ended_at',
  'decided_at', 'started_at'])

export interface Relation {
  /** one: this table holds `local` pointing at `target.foreign`; many: `target.foreign` points at our `local`. */
  readonly kind: 'one' | 'many'
  readonly target: TableName
  readonly local: string
  readonly foreign: string
}

const one = (target: TableName, local: string, foreign = 'id'): Relation => ({ kind: 'one', target, local, foreign })
const many = (target: TableName, foreign: string, local = 'id'): Relation => ({ kind: 'many', target, local, foreign })

export const RELATIONS: Readonly<Partial<Record<TableName, Readonly<Record<string, Relation>>>>> = {
  profiles: { children: many('children', 'owner_id'), classes: many('classes', 'teacher_id'), lessons: many('lessons', 'author_id'), materials: many('materials', 'author_id') },
  children: {
    profiles: one('profiles', 'owner_id'), devices: many('devices', 'child_id'), quest_log: many('quest_log', 'child_id'),
    time_requests: many('time_requests', 'child_id'), activity_events: many('activity_events', 'child_id'),
    class_members: many('class_members', 'child_id'), assignments: many('assignments', 'child_id'),
  },
  devices: { children: one('children', 'child_id') },
  classes: { profiles: one('profiles', 'teacher_id'), class_members: many('class_members', 'class_id'), assignments: many('assignments', 'class_id') },
  class_members: { classes: one('classes', 'class_id'), children: one('children', 'child_id'), profiles: one('profiles', 'added_by') },
  materials: { profiles: one('profiles', 'author_id'), material_chunks: many('material_chunks', 'material_id') },
  material_chunks: { materials: one('materials', 'material_id') },
  lessons: { profiles: one('profiles', 'author_id'), assignments: many('assignments', 'lesson_id') },
  assignments: { lessons: one('lessons', 'lesson_id'), classes: one('classes', 'class_id'), children: one('children', 'child_id'), profiles: one('profiles', 'assigned_by') },
  quest_log: { children: one('children', 'child_id'), lessons: one('lessons', 'lesson_id') },
  time_requests: { children: one('children', 'child_id') },
  activity_events: { children: one('children', 'child_id') },
}

export const isTable = (name: string): name is TableName => Object.prototype.hasOwnProperty.call(COLUMNS, name)

/** A row as PostgREST (and `to_json`) renders it: timestamps as `...+00:00`, columns in table order. */
export function formatRow(table: TableName, row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const col of COLUMNS[table]) {
    if (col === 'embedding') continue
    const v = row[col]
    out[col] = TIMESTAMPS.has(col) && typeof v === 'string' ? pgTs(new Date(Date.parse(v)).toISOString()) : structuredCloneSafe(v ?? null)
  }
  return out
}

function structuredCloneSafe<T>(v: T): T {
  return v === null || typeof v !== 'object' ? v : (JSON.parse(JSON.stringify(v)) as T)
}
