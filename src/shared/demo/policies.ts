/**
 * What a direct `from(table)` call may do, mirroring the migrations: table/column grants, RLS policies (including
 * the restrictive no-device policies), CHECK constraints, column defaults, triggers and ON DELETE cascades.
 */
import {
  canManageChild, canSeeChild, isAnon, isClassTeacher, isDevice, isGrownupSession, isPairedChild, lessonAssignedToMyChild, logActivity,
  nowIso, ownsChild, parentInClass, type Ctx,
} from './access'
import { genCode } from './ids'
import { DEFAULT_SCHEDULE, DEFAULT_SETTINGS, AVATARS, rulesChangePayload, validDisplayName, validQuestions, validSchedule, validSettings, validVideos, validWordList } from './rules'
import { deleteDevices } from './rpcKid'
import { isValidTimeZone } from './time'
import { checkViolation, raise, type ChildRecord, type JsonObject, type TableName } from './types'

export type Row = Record<string, unknown>

export interface InsertPolicy {
  readonly columns: readonly string[]
  readonly defaults: (ctx: Ctx) => Row
  readonly check: (ctx: Ctx, row: Row) => boolean
  readonly validate?: (row: Row) => void
}

export interface UpdatePolicy {
  readonly columns: readonly string[]
  readonly using: (ctx: Ctx, row: Row) => boolean
  readonly check?: (ctx: Ctx, row: Row) => boolean
  readonly validate?: (row: Row) => void
  /** BEFORE trigger work on the new row (e.g. updated_at). */
  readonly before?: (ctx: Ctx, next: Row) => void
  /** AFTER trigger work (audit events). */
  readonly after?: (ctx: Ctx, prev: Row, next: Row) => void
}

export interface DeletePolicy {
  readonly using: (ctx: Ctx, row: Row) => boolean
  /** Removes the rows (and whatever cascades), running delete triggers. */
  readonly remove?: (ctx: Ctx, rows: readonly Row[]) => void
}

export interface TablePolicy {
  readonly select?: (ctx: Ctx, row: Row) => boolean
  readonly insert?: InsertPolicy
  readonly update?: UpdatePolicy
  readonly delete?: DeletePolicy
}

const notAnonOrDevice = (ctx: Ctx) => ctx.uid !== null && !isAnon(ctx) && !isDevice(ctx)
const trimLen = (v: unknown, lo: number, hi: number) => typeof v === 'string' && v.trim().length >= lo && v.trim().length <= hi
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v)).length

function validateChild(row: Row): void {
  if (!trimLen(row.nickname, 1, 20)) checkViolation('children', 'children_nickname_check')
  if (!(AVATARS as readonly unknown[]).includes(row.avatar)) checkViolation('children', 'children_avatar_check')
  if (!validSettings(row.settings)) checkViolation('children', 'children_settings_check')
  if (bytes(row.settings) > 2000) checkViolation('children', 'children_settings_size')
  if (!validVideos(row.videos)) checkViolation('children', 'children_videos_valid')
  if (!validSchedule(row.schedule)) checkViolation('children', 'children_schedule_valid')
  if (!validWordList(row.word_list)) checkViolation('children', 'children_word_list_valid')
}

function validateProfile(row: Row): void {
  if (!validDisplayName(row.display_name)) checkViolation('profiles', 'profiles_display_name_valid')
  if (!isValidTimeZone(row.timezone)) raise('invalid_timezone')
  if (typeof row.teaching !== 'boolean' || typeof row.onboarded !== 'boolean') checkViolation('profiles', 'profiles_flags_check')
}

function validateLesson(row: Row): void {
  if (!trimLen(row.title, 1, 60)) checkViolation('lessons', 'lessons_title_check')
  if (typeof row.text !== 'string' || row.text.length > 5000) checkViolation('lessons', 'lessons_text_len')
  if (!validQuestions(row.questions)) checkViolation('lessons', 'lessons_questions_valid')
  if (row.status !== 'draft' && row.status !== 'published') checkViolation('lessons', 'lessons_status_check')
}

/** `children_audit`: one `rules` event per save that changed rules, one `words` event per word-list change. */
function childAudit(ctx: Ctx, prev: Row, next: Row): void {
  const a = prev as unknown as ChildRecord
  const b = next as unknown as ChildRecord
  const actor = ctx.uid === null ? 'system' : 'parent'
  if (JSON.stringify(a.settings) !== JSON.stringify(b.settings) || JSON.stringify(a.schedule) !== JSON.stringify(b.schedule)) {
    let payload = rulesChangePayload(a.settings, b.settings, a.schedule, b.schedule)
    if (payload) {
      // The first rules save within an hour of creating the child is setup, not a change.
      const first = !ctx.doc.tables.activity_events.some((e) => e.child_id === b.id && e.kind === 'rules')
      if (first && Date.parse(b.created_at) > ctx.now - 3_600_000) payload = { ...payload, setup: true }
      logActivity(ctx, b.id, 'rules', actor, ctx.uid, payload)
    }
  }
  if (JSON.stringify(a.word_list) !== JSON.stringify(b.word_list)) {
    logActivity(ctx, b.id, 'words', actor, ctx.uid, { count: b.word_list.length })
  }
}

const touch = (ctx: Ctx, next: Row) => {
  next.updated_at = nowIso(ctx)
}

/** ON DELETE CASCADE / SET NULL from children, classes, lessons, materials. */
function cascadeChildren(ctx: Ctx, ids: ReadonlySet<unknown>): void {
  const t = ctx.doc.tables
  t.children = t.children.filter((c) => !ids.has(c.id))
  // The child row is already gone, so devices_after_delete logs nothing (as in SQL).
  t.devices = t.devices.filter((d) => !ids.has(d.child_id))
  t.pairing_codes = t.pairing_codes.filter((p) => !ids.has(p.child_id))
  t.class_members = t.class_members.filter((m) => !ids.has(m.child_id))
  t.assignments = t.assignments.filter((a) => !ids.has(a.child_id))
  t.quest_log = t.quest_log.filter((q) => !ids.has(q.child_id))
  t.quest_tokens = t.quest_tokens.filter((q) => !ids.has(q.child_id))
  t.spend_batches = t.spend_batches.filter((s) => !ids.has(s.child_id))
  t.time_requests = t.time_requests.filter((r) => !ids.has(r.child_id))
  t.activity_events = t.activity_events.filter((e) => !ids.has(e.child_id))
}

function cascadeLessons(ctx: Ctx, ids: ReadonlySet<unknown>): void {
  const t = ctx.doc.tables
  t.lessons = t.lessons.filter((l) => !ids.has(l.id))
  t.assignments = t.assignments.filter((a) => !ids.has(a.lesson_id))
  for (const q of t.quest_log) if (ids.has(q.lesson_id)) q.lesson_id = null
  for (const q of t.quest_tokens) if (ids.has(q.lesson_id)) q.lesson_id = null
}

const idsOf = (rows: readonly Row[], key = 'id') => new Set(rows.map((r) => r[key]))

export const POLICIES: Readonly<Record<TableName, TablePolicy>> = {
  profiles: {
    select: (ctx, r) => r.id === ctx.uid,
    update: {
      columns: ['display_name', 'timezone', 'teaching', 'onboarded'],
      using: (ctx, r) => r.id === ctx.uid,
      validate: validateProfile,
    },
  },
  children: {
    select: (ctx, r) => r.owner_id === ctx.uid || canSeeChild(ctx, r.id) || isPairedChild(ctx, r.id),
    insert: {
      columns: ['id', 'owner_id', 'nickname', 'avatar', 'settings', 'schedule', 'word_list', 'videos'],
      defaults: (ctx) => ({
        id: ctx.newId(), avatar: 'blue', settings: { ...DEFAULT_SETTINGS }, schedule: JSON.parse(JSON.stringify(DEFAULT_SCHEDULE)) as JsonObject,
        word_list: [], videos: [], balance_seconds: 0, earned_date: null, earned_seconds: 0, stars: 0, quests_done: 0,
        locked: false, locked_until: null, created_at: nowIso(ctx), updated_at: nowIso(ctx),
        played_date: null, played_seconds: 0, rolled_date: null,
        rolled_trim_seconds: 0, played_by_day: {}, locked_by: null, locked_at: null,
      }),
      check: (ctx, r) => r.owner_id === ctx.uid && notAnonOrDevice(ctx),
      validate: validateChild,
    },
    update: {
      columns: ['nickname', 'avatar', 'settings', 'schedule', 'word_list', 'videos'],
      using: (ctx, r) => canManageChild(ctx, r.id, 'full') && notAnonOrDevice(ctx),
      check: (ctx, r) => canManageChild(ctx, r.id, 'full'),
      validate: validateChild,
      before: touch,
      after: childAudit,
    },
    delete: {
      using: (ctx, r) => r.owner_id === ctx.uid && notAnonOrDevice(ctx),
      remove: (ctx, rows) => cascadeChildren(ctx, idsOf(rows)),
    },
  },
  devices: {
    select: (ctx, r) => r.user_id === ctx.uid || canSeeChild(ctx, r.child_id),
    delete: {
      using: (ctx, r) => canManageChild(ctx, r.child_id, 'full'),
      remove: (ctx, rows) => void deleteDevices(ctx, (d) => rows.some((r) => r.user_id === d.user_id)),
    },
  },
  pairing_codes: {},
  pair_attempts: {},
  classes: {
    select: (ctx, r) => r.teacher_id === ctx.uid || parentInClass(ctx, r.id),
    insert: {
      columns: ['id', 'teacher_id', 'name'],
      defaults: (ctx) => ({ id: ctx.newId(), teacher_id: ctx.uid, join_code: genCode(), created_at: nowIso(ctx) }),
      check: (ctx, r) => r.teacher_id === ctx.uid && notAnonOrDevice(ctx),
      validate: (r) => {
        if (!trimLen(r.name, 1, 60)) checkViolation('classes', 'classes_name_check')
      },
    },
    update: {
      columns: ['name'],
      using: (ctx, r) => r.teacher_id === ctx.uid && notAnonOrDevice(ctx),
      validate: (r) => {
        if (!trimLen(r.name, 1, 60)) checkViolation('classes', 'classes_name_check')
      },
    },
    delete: {
      using: (ctx, r) => r.teacher_id === ctx.uid && notAnonOrDevice(ctx),
      remove: (ctx, rows) => {
        const ids = idsOf(rows)
        const t = ctx.doc.tables
        t.classes = t.classes.filter((c) => !ids.has(c.id))
        t.class_members = t.class_members.filter((m) => !ids.has(m.class_id))
        t.assignments = t.assignments.filter((a) => !ids.has(a.class_id))
      },
    },
  },
  class_members: {
    select: (ctx, r) => isClassTeacher(ctx, r.class_id) || ownsChild(ctx, r.child_id),
    delete: { using: (ctx, r) => isClassTeacher(ctx, r.class_id) || ownsChild(ctx, r.child_id) },
  },
  materials: {
    select: (ctx, r) => r.author_id === ctx.uid,
    insert: {
      columns: ['id', 'author_id', 'title', 'content', 'created_at'],
      defaults: (ctx) => ({ id: ctx.newId(), created_at: nowIso(ctx) }),
      check: (ctx, r) => r.author_id === ctx.uid && notAnonOrDevice(ctx),
      validate: (r) => {
        if (!trimLen(r.title, 1, 120)) checkViolation('materials', 'materials_title_check')
        if (typeof r.content !== 'string' || r.content.length > 50000) checkViolation('materials', 'materials_content_check')
      },
    },
    update: {
      columns: ['title', 'content'],
      using: (ctx, r) => r.author_id === ctx.uid && notAnonOrDevice(ctx),
      check: (ctx, r) => r.author_id === ctx.uid,
    },
    delete: {
      using: (ctx, r) => r.author_id === ctx.uid && notAnonOrDevice(ctx),
      remove: (ctx, rows) => {
        const ids = idsOf(rows)
        const t = ctx.doc.tables
        t.materials = t.materials.filter((m) => !ids.has(m.id))
        t.material_chunks = t.material_chunks.filter((c) => !ids.has(c.material_id))
      },
    },
  },
  material_chunks: {
    select: (ctx, r) => r.author_id === ctx.uid,
    delete: { using: (ctx, r) => r.author_id === ctx.uid && notAnonOrDevice(ctx) },
  },
  lessons: {
    select: (ctx, r) => r.author_id === ctx.uid || (r.status === 'published' && lessonAssignedToMyChild(ctx, r.id)),
    insert: {
      columns: ['id', 'author_id', 'title', 'text', 'questions', 'status', 'created_at', 'updated_at'],
      defaults: (ctx) => ({ id: ctx.newId(), text: '', questions: [], status: 'draft', created_at: nowIso(ctx), updated_at: nowIso(ctx) }),
      check: (ctx, r) => r.author_id === ctx.uid && notAnonOrDevice(ctx),
      validate: validateLesson,
    },
    update: {
      columns: ['title', 'text', 'questions', 'status', 'updated_at'],
      using: (ctx, r) => r.author_id === ctx.uid && notAnonOrDevice(ctx),
      check: (ctx, r) => r.author_id === ctx.uid,
      validate: validateLesson,
      before: touch,
    },
    delete: {
      using: (ctx, r) => r.author_id === ctx.uid && notAnonOrDevice(ctx),
      remove: (ctx, rows) => cascadeLessons(ctx, idsOf(rows)),
    },
  },
  assignments: {
    select: (ctx, r) => r.assigned_by === ctx.uid
      || (r.class_id !== null && (isClassTeacher(ctx, r.class_id) || parentInClass(ctx, r.class_id)))
      || (r.child_id !== null && ownsChild(ctx, r.child_id)),
    insert: {
      columns: ['id', 'lesson_id', 'class_id', 'child_id', 'assigned_by', 'created_at'],
      defaults: (ctx) => ({ id: ctx.newId(), class_id: null, child_id: null, created_at: nowIso(ctx) }),
      check: (ctx, r) => r.assigned_by === ctx.uid && notAnonOrDevice(ctx)
        && ctx.doc.tables.lessons.some((l) => l.id === r.lesson_id && l.author_id === ctx.uid)
        && (r.class_id === null || isClassTeacher(ctx, r.class_id))
        && (r.child_id === null || ownsChild(ctx, r.child_id)),
      validate: (r) => {
        if ((r.class_id === null) === (r.child_id === null)) checkViolation('assignments', 'assignments_check')
      },
    },
    delete: { using: (ctx, r) => r.assigned_by === ctx.uid && notAnonOrDevice(ctx) },
  },
  quest_log: { select: (ctx, r) => canManageChild(ctx, r.child_id, 'full') },
  quest_tokens: {},
  spend_batches: {},
  time_requests: { select: (ctx, r) => canSeeChild(ctx, r.child_id) || isPairedChild(ctx, r.child_id) },
  activity_events: { select: (ctx, r) => canSeeChild(ctx, r.child_id) && isGrownupSession(ctx) },
  rate_events: {},
  ai_usage: {},
  family_members: {},
  invite_codes: {},
}

/** Foreign keys a direct insert must satisfy (23503 otherwise). */
export const FOREIGN_KEYS: Readonly<Partial<Record<TableName, readonly (readonly [column: string, table: TableName, key: string])[]>>> = {
  children: [['owner_id', 'profiles', 'id']],
  classes: [['teacher_id', 'profiles', 'id']],
  materials: [['author_id', 'profiles', 'id']],
  lessons: [['author_id', 'profiles', 'id']],
  assignments: [['lesson_id', 'lessons', 'id'], ['class_id', 'classes', 'id'], ['child_id', 'children', 'id']],
}
