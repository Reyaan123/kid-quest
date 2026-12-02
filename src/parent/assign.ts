/** "Assign this lesson" sheet: pick one of my students and/or one of my classes. */
import { esc, find, toast } from '../shared/dom'
import { listAssignments, listChildren, removeAssignment } from './api'
import { assignLesson, listClasses } from './apiLessons'
import { emptyNote, failed, field, onAction, onSubmit, openSheet, str, type Ctx } from './ui'

const options = (items: { id: string; name: string }[], placeholder: string): string =>
  `<option value="">${esc(placeholder)}</option>${items.map((i) => `<option value="${esc(i.id)}">${esc(i.name)}</option>`).join('')}`

export async function openAssignSheet(ctx: Ctx, lessonId: string, title: string, isPublished: boolean): Promise<void> {
  const [kids, classes] = await Promise.all([listChildren(), listClasses()])
  const { el } = openSheet(`<h2>Assign lesson</h2><p class="muted small" style="margin:4px 0 12px">${esc(title)}</p>
    ${isPublished ? '' : '<div class="card card--orange small" style="margin-bottom:12px">This lesson is still a draft. Students only see it once it is published.</div>'}
    <div id="current"></div>
    <form class="stack" id="to" style="margin-top:14px" novalidate>
      ${field('A student', `<select name="child">${options((kids.ok ? kids.data : []).map((k) => ({ id: k.id, name: k.nickname })), 'Choose a student')}</select>`)}
      ${field('A class', `<select name="cls">${options((classes.ok ? classes.data : []).map((c) => ({ id: c.id, name: c.name })), 'Choose a class')}</select>`)}
      <button class="btn btn--primary btn--block" type="submit">Assign</button></form>`)
  const current = find(el, '#current')

  const draw = async () => {
    const r = await listAssignments({ lesson: lessonId })
    if (failed(r)) return
    current.innerHTML = r.data.length
      ? `<div class="list">${r.data.map((a) => `<div class="list-item"><div class="grow"><div class="title">${esc(a.target_name)}</div>
          <div class="sub">${a.class_id ? 'Class' : 'Student'}</div></div>
          <button class="icon-btn" type="button" data-action="rm" data-id="${esc(a.id)}" aria-label="Remove ${esc(a.target_name)}">&times;</button></div>`).join('')}</div>`
      : emptyNote('Not assigned to anyone yet.')
  }
  void draw()
  onAction(el, {
    rm: async (b) => {
      if (!failed(await removeAssignment(b.dataset.id ?? ''))) await draw()
    },
  })
  onSubmit(find<HTMLFormElement>(el, '#to'), async (data) => {
    const child = str(data, 'child')
    const cls = str(data, 'cls')
    if (!child && !cls) return void toast('Choose a student or a class.', 'warn')
    if (child && failed(await assignLesson(ctx.userId, lessonId, { childId: child }))) return
    if (cls && failed(await assignLesson(ctx.userId, lessonId, { classId: cls }))) return
    toast('Lesson assigned.', 'good')
    find<HTMLFormElement>(el, '#to').reset()
    await draw()
  })
}
