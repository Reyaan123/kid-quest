import { icon } from '../shared/art'
import { esc, html, toast } from '../shared/dom'
import { deleteLesson, listLessons, setLessonStatus } from './apiLessons'
import { openAssignSheet } from './assign'
import { timeAgo } from './format'
import type { LessonRow } from './types'
import { emptyState } from './visuals'
import { confirmDialog, emptyNote, failed, onAction, pageHeader, withBusy, type Mount } from './ui'

export function lessonsNav(active: 'lessons' | 'materials'): string {
  const cls = (name: string) => (active === name ? 'is-on' : '')
  return `<div class="seg" style="margin-bottom:16px"><a class="${cls('lessons')}" href="#lessons">My lessons</a>
    <a class="${cls('materials')}" href="#lessons/materials">Materials</a></div>`
}

function lessonRow(l: LessonRow, now: Date): string {
  const published = l.status === 'published'
  const count = l.questions.length
  return `<div class="list-item" style="flex-wrap:wrap">
    <div class="grow"><div class="title">${esc(l.title)}</div>
      <div class="sub">${count} question${count === 1 ? '' : 's'} &middot; ${esc(timeAgo(l.updated_at, now))}</div></div>
    <span class="chip ${published ? 'chip--sage' : 'chip--sun'}">${published ? 'Published' : 'Draft'}</span>
    <div class="row-actions">
      <a class="btn btn--soft btn--sm" href="#lessons/edit/${esc(l.id)}">Edit</a>
      <button class="btn btn--soft btn--sm" type="button" data-action="assign" data-id="${esc(l.id)}">Assign</button>
      <button class="btn btn--soft btn--sm" type="button" data-action="status" data-id="${esc(l.id)}" data-to="${published ? 'draft' : 'published'}">${published ? 'Unpublish' : 'Publish'}</button>
      <button class="icon-btn" type="button" data-action="delete" data-id="${esc(l.id)}" aria-label="Delete ${esc(l.title)}">${icon('trash', 18)}</button>
    </div></div>`
}

export const mountLessons: Mount = (host, ctx) => {
  host.innerHTML = pageHeader('Lessons', {
    action: `<a class="btn btn--primary btn--sm" href="#lessons/new">${icon('plus', 16)} New lesson</a>`,
  }) + lessonsNav('lessons')
  const body = html('<div class="stack"></div>')
  host.append(body)
  let lessons: LessonRow[] = []

  const draw = () => {
    const now = new Date()
    body.innerHTML = lessons.length
      ? `<div class="list">${lessons.map((l) => lessonRow(l, now)).join('')}</div>`
      : `<div class="card">${emptyState('No lessons yet', 'Write one with the lesson builder, then assign it to a student or class.', `<a class="btn btn--primary" href="#lessons/new">${icon('plus', 16)} New lesson</a>`)}</div>`
  }
  const load = async () => {
    const r = await listLessons()
    if (failed(r)) return void (body.innerHTML = emptyNote('We could not load your lessons.'))
    lessons = r.data
    draw()
  }
  load().catch(() => undefined)

  onAction(body, {
    assign: (b) => {
      const l = lessons.find((x) => x.id === b.dataset.id)
      return l && openAssignSheet(ctx, l.id, l.title, l.status === 'published')
    },
    status: (b) => {
      const l = lessons.find((x) => x.id === b.dataset.id)
      const to = b.dataset.to === 'published' ? 'published' : 'draft'
      if (!l) return
      if (to === 'published' && l.questions.length === 0) return void toast('Add at least one question before publishing.', 'warn')
      return withBusy(b as HTMLButtonElement, async () => {
        if (failed(await setLessonStatus(l.id, to))) return
        toast(to === 'published' ? 'Published. Assigned students can see it.' : 'Moved back to drafts.', 'good')
        await load()
      })
    },
    delete: async (b) => {
      const l = lessons.find((x) => x.id === b.dataset.id)
      if (!l || !(await confirmDialog(`Delete "${l.title}"? It will disappear for every student it was assigned to.`))) return
      await withBusy(b as HTMLButtonElement, async () => {
        if (failed(await deleteLesson(l.id))) return
        toast('Lesson deleted.', 'good')
        await load()
      })
    },
  })
}
