/** Teaching data: classes, materials (RAG library), lessons, assignments and edge functions. */
import { attempt, callFunction, rpc, type Result } from '../shared/backend'
import { normalizeMatches, type Passage } from './materialRules'
import type { LessonPayload } from './draft'
import type { ClassRow, LessonRow, MaterialRow, MemberRow } from './types'

// ---------- Classes ----------

export const listClasses = (): Promise<Result<ClassRow[]>> =>
  attempt<ClassRow[]>((db) => db.from('classes').select('id, name, join_code').order('created_at', { ascending: false }))

export const getClass = (id: string): Promise<Result<ClassRow>> =>
  attempt<ClassRow>((db) => db.from('classes').select('id, name, join_code').eq('id', id).single())

/** The database generates the join code; it is read back from the inserted row. */
export const createClass = (_teacherId: string, name: string): Promise<Result<ClassRow>> =>
  attempt<ClassRow>((db) => db.from('classes').insert({ name }).select('id, name, join_code').single())

export const deleteClass = (id: string): Promise<Result<unknown>> =>
  attempt((db) => db.from('classes').delete().eq('id', id))

interface RosterRow {
  child_id: string
  nickname: string | null
  avatar: string | null
}

/** The class roster comes from the class_roster RPC (only the class's teacher may call it). */
export async function listMembers(classId: string): Promise<Result<MemberRow[]>> {
  const r = await rpc<RosterRow[]>('class_roster', { p_class: classId })
  if (!r.ok) return r
  return {
    ok: true,
    data: (r.data ?? []).map((m) => ({ child_id: m.child_id, nickname: m.nickname ?? 'Student', avatar: m.avatar ?? 'blue' })),
  }
}

export const removeMember = (classId: string, childId: string): Promise<Result<unknown>> =>
  attempt((db) => db.from('class_members').delete().eq('class_id', classId).eq('child_id', childId))

// ---------- Materials ----------

interface RawMaterial {
  id: string
  title: string
  created_at: string
  material_chunks: { count: number }[] | null
}

export async function listMaterials(): Promise<Result<MaterialRow[]>> {
  const r = await attempt<RawMaterial[]>((db) =>
    db.from('materials').select('id, title, created_at, material_chunks(count)').order('created_at', { ascending: false }),
  )
  if (!r.ok) return r
  return { ok: true, data: r.data.map((m) => ({ id: m.id, title: m.title, created_at: m.created_at, chunks: m.material_chunks?.[0]?.count ?? 0 })) }
}

export const insertMaterial = (authorId: string, title: string, content: string): Promise<Result<{ id: string }>> =>
  attempt<{ id: string }>((db) => db.from('materials').insert({ author_id: authorId, title, content }).select('id').single())

export const deleteMaterial = (id: string): Promise<Result<unknown>> =>
  attempt((db) => db.from('materials').delete().eq('id', id))

export async function ingestMaterial(materialId: string): Promise<Result<{ chunks: number }>> {
  const r = await callFunction<{ chunks?: number }>('ingest-material', { material_id: materialId })
  return r.ok ? { ok: true, data: { chunks: Number(r.data?.chunks) || 0 } } : r
}

export async function searchMaterials(query: string, count = 6): Promise<Result<Passage[]>> {
  const r = await callFunction<unknown>('search-materials', { query, count })
  return r.ok ? { ok: true, data: normalizeMatches(r.data) } : r
}

export const generateLesson = (topic: string, count: number, materialIds: readonly string[]) =>
  callFunction<unknown>('generate-lesson', { topic, count, material_ids: materialIds })

// ---------- Lessons ----------

const LESSON_COLUMNS = 'id, title, text, questions, status, updated_at'

export const listLessons = (): Promise<Result<LessonRow[]>> =>
  attempt<LessonRow[]>((db) => db.from('lessons').select(LESSON_COLUMNS).order('updated_at', { ascending: false }))

export const getLesson = (id: string): Promise<Result<LessonRow>> =>
  attempt<LessonRow>((db) => db.from('lessons').select(LESSON_COLUMNS).eq('id', id).single())

export function saveLesson(authorId: string, id: string | null, payload: LessonPayload): Promise<Result<LessonRow>> {
  const row = { ...payload, questions: [...payload.questions], updated_at: new Date().toISOString() }
  return attempt<LessonRow>((db) =>
    id
      ? db.from('lessons').update(row).eq('id', id).select(LESSON_COLUMNS).single()
      : db.from('lessons').insert({ ...row, author_id: authorId }).select(LESSON_COLUMNS).single(),
  )
}

export const setLessonStatus = (id: string, status: 'draft' | 'published'): Promise<Result<unknown>> =>
  attempt((db) => db.from('lessons').update({ status, updated_at: new Date().toISOString() }).eq('id', id))

export const deleteLesson = (id: string): Promise<Result<unknown>> =>
  attempt((db) => db.from('lessons').delete().eq('id', id))

export const assignLesson = (
  assignedBy: string,
  lessonId: string,
  target: { classId: string } | { childId: string },
): Promise<Result<unknown>> =>
  attempt((db) =>
    db.from('assignments').insert({
      lesson_id: lessonId,
      assigned_by: assignedBy,
      class_id: 'classId' in target ? target.classId : null,
      child_id: 'childId' in target ? target.childId : null,
    }),
  )
