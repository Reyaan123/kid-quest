/** A child's activity feed, classes and directly assigned lessons. */
import type { ChildRow } from '../shared/backend'
import { esc, find, toast } from '../shared/dom'
import { assignLesson, listLessons } from './apiLessons'
import { joinClass, listAssignments, listChildClasses, listQuestLog, removeAssignment } from './api'
import { capitalize, minutesLabel, normalizeCode, timeAgo } from './format'
import { sanitizeSettings } from '../logic/store'
import { emptyState, groupBySubject, masteryRow, markFor } from './visuals'
import { emptyNote, failed, field, onAction, onSubmit, str } from './ui'
import type { Ctx } from './ui'

const tag = (status: string) => `<span class="tag">${esc(status)}</span>`

async function drawActivity(el: HTMLElement, mastery: HTMLElement, child: ChildRow): Promise<void> {
  const r = await listQuestLog(child.id)
  if (failed(r)) return
  const now = new Date()
  const passMark = sanitizeSettings(child.settings).passMark
  mastery.innerHTML = r.data.length
    ? `<div class="mastery">${groupBySubject(r.data, passMark).map((g) => masteryRow(g, capitalize(g.subject))).join('')}</div>
       <p class="legend small muted"><i class="sq sq--pass"></i> Passed <i class="sq sq--close"></i> Close <i class="sq"></i> Not attempted</p>`
    : emptyState('No quests yet', 'Results show up here as soon as this student finishes a quest.')
  el.innerHTML = r.data.length
    ? `<h2>Recent activity</h2><div class="table-wrap"><table class="table"><thead><tr><th>Subject</th><th>Score</th><th>Time earned</th><th>When</th></tr></thead><tbody>${r.data
        .map((q) => {
          const mark = markFor(q.correct, q.total, passMark)
          return `<tr><td>${esc(capitalize(q.subject))}</td>
          <td class="num"><span class="dot dot--${mark}"></span>${q.correct}/${q.total}</td>
          <td class="num">${q.seconds_awarded ? `+${esc(minutesLabel(q.seconds_awarded))}` : '-'}</td>
          <td class="muted">${esc(timeAgo(q.created_at, now))}</td></tr>`
        })
        .join('')}</tbody></table></div>`
    : ''
}

async function drawClasses(el: HTMLElement, child: string): Promise<void> {
  const r = await listChildClasses(child)
  if (failed(r)) return
  el.innerHTML = r.data.length
    ? `<div class="pill-row">${r.data.map((c) => `<span class="chip chip--sage">${esc(c.name)}</span>`).join('')}</div>`
    : emptyNote('Not in a class yet. Enter a class code below.')
}

async function drawAssigned(el: HTMLElement, child: string): Promise<void> {
  const r = await listAssignments({ child })
  if (failed(r)) return
  el.innerHTML = r.data.length
    ? `<div class="list">${r.data
        .map((a) => `<div class="list-item"><div class="grow"><div class="title">${esc(a.lesson_title)}</div></div>${tag(a.lesson_status)}
          <button class="icon-btn" type="button" data-action="unassign" data-id="${esc(a.id)}" aria-label="Remove ${esc(a.lesson_title)}">&times;</button></div>`)
        .join('')}</div>`
    : emptyNote('No lessons assigned directly. Assign one below.')
}

export function mountLearning(el: HTMLElement, child: ChildRow, ctx: Ctx): void {
  el.innerHTML = `<div><h2>Mastery</h2><p class="muted small">Last 10 quests in each subject.</p></div><div id="mastery"></div>
    <div id="act"></div>
    <div><h2>Classes</h2></div><div id="cls"></div>
    <form class="row" id="join" novalidate style="align-items:end">
      <div style="flex:1;min-width:150px">${field('Join a class with a code', '<input class="code-input" name="code" maxlength="8" autocomplete="off" placeholder="CODE">')}</div>
      <button class="btn btn--green" type="submit">Join</button></form>
    <div><h2>Lessons for ${esc(child.nickname)}</h2></div><div id="asg"></div>
    <form class="row" id="assign" novalidate style="align-items:end">
      <div style="flex:1;min-width:150px">${field('Assign a lesson', '<select name="lesson"><option value="">Loading...</option></select>')}</div>
      <button class="btn btn--soft" type="submit">Assign</button></form>`
  const act = find(el, '#act')
  const cls = find(el, '#cls')
  const asg = find(el, '#asg')
  void drawActivity(act, find(el, '#mastery'), child)
  void drawClasses(cls, child.id)
  void drawAssigned(asg, child.id)
  void listLessons().then((r) => {
    const select = find<HTMLSelectElement>(el, 'select[name="lesson"]')
    const options = r.ok ? r.data.filter((l) => l.status === 'published') : []
    select.innerHTML = options.length
      ? `<option value="">Choose a published lesson</option>${options.map((l) => `<option value="${esc(l.id)}">${esc(l.title)}</option>`).join('')}`
      : '<option value="">No published lessons yet</option>'
  })

  onSubmit(find<HTMLFormElement>(el, '#join'), async (data) => {
    const code = normalizeCode(str(data, 'code'))
    if (code.length !== 8) return void toast('Class codes have 8 letters and numbers.', 'warn')
    const r = await joinClass(code, child.id)
    if (failed(r)) return
    toast(`Joined ${r.data.name}.`, 'good')
    find<HTMLInputElement>(el, 'input[name="code"]').value = ''
    await drawClasses(cls, child.id)
  })
  onSubmit(find<HTMLFormElement>(el, '#assign'), async (data) => {
    const lesson = str(data, 'lesson')
    if (!lesson) return void toast('Choose a lesson first.', 'warn')
    const r = await assignLesson(ctx.userId, lesson, { childId: child.id })
    if (failed(r)) return
    toast('Lesson assigned.', 'good')
    await drawAssigned(asg, child.id)
  })
  onAction(el, {
    unassign: async (b) => {
      if (failed(await removeAssignment(b.dataset.id ?? ''))) return
      await drawAssigned(asg, child.id)
    },
  })
}
