/** Teaching tools (PRODUCT T1): classes, roster, add-only lessons published to a class. */
import type { Question } from '../../logic/types'
import type { ClassRow } from '../lib/model'
import { call, callRpc, mapRes, type Res } from './net'

interface RawClass {
  id: string
  name: string
  join_code: string
  class_members?: { count: number }[] | null
}

const toClass = (c: RawClass): ClassRow & { members: number | null } => ({
  id: c.id,
  name: c.name,
  joinCode: c.join_code,
  members: c.class_members?.[0]?.count ?? null,
})

/** Classes this grown-up teaches (parents can also read classes their children joined; those are not listed). */
export async function listClasses(teacherId: string): Promise<Res<(ClassRow & { members: number | null })[]>> {
  const r = await call<RawClass[]>((db) => db.from('classes').select('id, name, join_code').eq('teacher_id', teacherId).order('created_at', { ascending: false }))
  return mapRes(r, (rows) => (rows ?? []).map(toClass))
}

export async function getClass(id: string, teacherId: string): Promise<Res<ClassRow>> {
  const r = await call<RawClass | null>((db) => db.from('classes').select('id, name, join_code').eq('id', id).eq('teacher_id', teacherId).maybeSingle())
  if (!r.ok) return r
  return r.data ? { ok: true, data: toClass(r.data) } : { ok: false, error: 'That class isn’t there any more.', code: 'not_found', details: null }
}

export async function createClass(name: string): Promise<Res<ClassRow>> {
  const r = await call<RawClass>((db) => db.from('classes').insert({ name }).select('id, name, join_code').single())
  return mapRes(r, toClass)
}

export const deleteClass = (id: string): Promise<Res<unknown>> => call((db) => db.from('classes').delete().eq('id', id))

export async function roster(classId: string): Promise<Res<{ childId: string; nickname: string; avatar: string }[]>> {
  const r = await callRpc<{ child_id: string; nickname: string | null; avatar: string | null }[]>('class_roster', { p_class: classId })
  return mapRes(r, (rows) => (rows ?? []).map((m) => ({ childId: m.child_id, nickname: m.nickname ?? 'A child', avatar: m.avatar ?? 'blue' })))
}

export interface ClassLesson {
  readonly assignmentId: string
  readonly lessonId: string
  readonly title: string
  readonly questions: number
  readonly addedAt: string
}

type Rel<T> = T | T[] | null
const one = <T>(rel: Rel<T>): T | null => (Array.isArray(rel) ? (rel[0] ?? null) : rel)

export async function classLessons(classId: string): Promise<Res<ClassLesson[]>> {
  const r = await call<{ id: string; lesson_id: string; created_at: string; lessons: Rel<{ title: string; questions: unknown[] }> }[]>((db) =>
    db.from('assignments').select('id, lesson_id, created_at, lessons(title, questions)').eq('class_id', classId).order('created_at', { ascending: false }),
  )
  return mapRes(r, (rows) =>
    (rows ?? []).map((a) => {
      const lesson = one(a.lessons)
      return {
        assignmentId: a.id,
        lessonId: a.lesson_id,
        title: lesson?.title ?? 'Lesson',
        questions: Array.isArray(lesson?.questions) ? lesson.questions.length : 0,
        addedAt: a.created_at,
      }
    }),
  )
}

/** Creates the lesson as published and assigns it to the class in one go (T1.4). */
export async function publishLesson(
  authorId: string,
  classId: string,
  lesson: { title: string; text: string; questions: readonly Question[] },
): Promise<Res<unknown>> {
  const created = await call<{ id: string }>((db) =>
    db
      .from('lessons')
      .insert({ author_id: authorId, title: lesson.title, text: lesson.text, questions: [...lesson.questions], status: 'published' })
      .select('id')
      .single(),
  )
  if (!created.ok) return created
  const assigned = await call((db) => db.from('assignments').insert({ lesson_id: created.data.id, assigned_by: authorId, class_id: classId }))
  if (!assigned.ok) await call((db) => db.from('lessons').delete().eq('id', created.data.id))
  return assigned
}

/** "Remove from class" deletes the assignment; the lesson row stays with its author (T1.5). */
export const removeFromClass = (assignmentId: string): Promise<Res<unknown>> => call((db) => db.from('assignments').delete().eq('id', assignmentId))
