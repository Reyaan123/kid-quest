/**
 * Teaching (T1, DESIGN 14.14): classes with join codes, a class page (code, lessons, roster) and
 * the add-a-lesson flow. Only reachable with "Show teaching tools" on.
 */
import { esc } from '../../shared/dom'
import { Copy, Plus, School } from '../../shared/icons'
import { button, codeDisplay, confirmSheet, emptyState, groupCode, iconSquare, list, listRow, monogram, openSheet, sectionHeader, setBusy, showToast, textField } from '../../shared/ui'
import type { Mount, Session } from '../app/session'
import * as teach from '../data/teach'
import { localDay, shortDate } from '../lib/format'
import type { ClassRow } from '../lib/model'
import { backLink, copyText, header, mountSkeleton, plural, showError } from './common'
import { mountAddLesson } from './lessonAdd'

function codeBlock(c: ClassRow): string {
  return codeDisplay(c.joinCode, button({ label: 'Copy code', size: 'S', icon: Copy, attrs: { 'data-copy': c.joinCode } }))
}

function openNewClass(onCreated: (c: ClassRow) => void): void {
  const sheet = openSheet({
    title: 'New class',
    body:
      textField({ label: 'Class name', name: 'class-name', placeholder: 'Room 4', maxlength: 60, autocomplete: 'off' }) +
      `<p class="pp-sheet-error" role="alert" hidden></p>` +
      `<div class="sheet__actions">${button({ label: 'Create class', variant: 'primary', size: 'L', block: true, attrs: { 'data-create': '' } })}</div>`,
  })
  sheet.body.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement
    const copy = t.closest<HTMLElement>('[data-copy]')
    if (copy) void copyText(copy.dataset.copy ?? '').then((ok) => showToast(ok ? 'Copied the class code.' : 'Couldn’t copy. Read the code out instead.'))
    const go = t.closest<HTMLElement>('[data-create]')
    if (!go) return
    const name = sheet.body.querySelector<HTMLInputElement>('input[name="class-name"]')?.value.trim() ?? ''
    const err = sheet.body.querySelector<HTMLElement>('.pp-sheet-error')
    if (!name || /[<>]/.test(name)) {
      if (err) ((err.textContent = 'Give the class a name, like Room 4.'), (err.hidden = false))
      return
    }
    setBusy(go, true)
    const r = await teach.createClass(name)
    setBusy(go, false)
    if (!r.ok) {
      if (err) ((err.textContent = r.error), (err.hidden = false))
      return
    }
    onCreated(r.data)
    sheet.setContent(
      // Visual 29: the code once, and the button does the one thing people need: copy it.
      `<p class="sheet__line">Parents enter this code on their child’s page in Minute Jar.</p>${codeDisplay(r.data.joinCode)}` +
        `<div class="sheet__actions">${button({ label: 'Copy code', variant: 'primary', size: 'L', block: true, icon: Copy, attrs: { 'data-copy': r.data.joinCode } })}</div>`,
      r.data.name,
    )
  })
}

export const mountClasses: Mount = (host, session, _route, scope) => {
  if (!session.profile().teaching) {
    session.go('#settings')
    return
  }
  host.innerHTML = header('Classes', button({ label: 'New class', size: 'S', variant: 'gray', icon: Plus, attrs: { 'data-new': '' } })) + `<div data-body></div>`
  const body = host.querySelector<HTMLElement>('[data-body]') as HTMLElement
  const load = async () => {
    const r = await teach.listClasses(session.userId)
    if (scope.dead) return
    if (!r.ok) return showError(body, 'Couldn’t load your classes. Try again.', () => void load())
    if (r.data.length === 0) {
      body.innerHTML = emptyState({ icon: School, title: 'No classes yet', line: 'Create one and share its code with parents.' })
      return
    }
    body.innerHTML = list(
      r.data.map((c) => listRow({ title: c.name, sub: `Code ${groupCode(c.joinCode)}`, lead: iconSquare(School, { size: 40, iconSize: 24 }), href: `#classes/${c.id}` })),
      { label: 'Your classes' },
    )
  }
  mountSkeleton(body, 'rows', scope)
  void load()
  scope.listen(host, 'click', (e) => {
    if ((e.target as HTMLElement).closest('[data-new]')) openNewClass(() => void load())
  })
}

function classPage(host: HTMLElement, session: Session, c: ClassRow, scope: Parameters<Mount>[3]): void {
  host.innerHTML =
    backLink('Classes', '#classes') +
    header(c.name) +
    `<div class="pp-classcode">${codeBlock(c)}<p class="t-small ink-2">Parents enter this code on their child’s page in Minute Jar.</p></div>` +
    `<section class="section">${sectionHeader({ title: 'Lessons' })}<div data-lessons></div>` +
    `<div class="pp-actions">${button({ label: 'Add a lesson', variant: 'primary', icon: Plus, href: `#classes/${c.id}/add` })}</div></section>` +
    `<section class="section">${sectionHeader({ title: 'Children' })}<div data-roster></div></section>`
  const lessonsHost = host.querySelector<HTMLElement>('[data-lessons]') as HTMLElement
  const rosterHost = host.querySelector<HTMLElement>('[data-roster]') as HTMLElement
  const clock = session.clock()

  const loadLessons = async () => {
    const r = await teach.classLessons(c.id)
    if (scope.dead) return
    if (!r.ok) return showError(lessonsHost, 'Couldn’t load lessons. Try again.', () => void loadLessons())
    lessonsHost.innerHTML = r.data.length
      ? `<ul class="list" role="list">${r.data
          .map(
            (l) =>
              `<li><div class="list-row"><span class="list-row__text"><span class="list-row__title">${esc(l.title)}</span><span class="list-row__sub">${esc(`${plural(l.questions, 'question', 'questions')} · added ${shortDate(localDay(new Date(l.addedAt), clock.tz))}`)}</span></span>` +
              `<span class="list-row__trail">${button({ label: 'Remove', variant: 'danger-quiet', size: 'S', attrs: { 'data-remove': l.assignmentId, 'data-title': l.title, 'aria-label': `Remove ${l.title} from ${c.name}` } })}</span></div></li>`,
          )
          .join('')}</ul>`
      : `<p class="ink-2">No lessons in this class yet.</p>`
  }
  const loadRoster = async () => {
    const r = await teach.roster(c.id)
    if (scope.dead) return
    if (!r.ok) return showError(rosterHost, 'Couldn’t load the class list. Try again.', () => void loadRoster())
    rosterHost.innerHTML = r.data.length
      ? list(r.data.map((m) => listRow({ title: m.nickname, lead: monogram(m.nickname, m.avatar, 32) })))
      : `<p class="ink-2">No children yet. Share the code with parents.</p>`
  }
  void loadLessons()
  void loadRoster()
  scope.listen(host, 'click', async (e) => {
    const t = e.target as HTMLElement
    const copy = t.closest<HTMLElement>('[data-copy]')
    if (copy) void copyText(copy.dataset.copy ?? '').then((ok) => showToast(ok ? 'Copied the class code.' : 'Couldn’t copy. Read the code out instead.'))
    const rm = t.closest<HTMLElement>('[data-remove]')
    if (!rm) return
    const ok = await confirmSheet({ title: `Remove “${rm.dataset.title}”?`, line: `Children in ${c.name} won’t see it any more.`, confirmLabel: 'Remove from class', destructive: true })
    if (!ok) return
    const r = await teach.removeFromClass(rm.dataset.remove ?? '')
    showToast(r.ok ? `Removed “${rm.dataset.title}”.` : r.error)
    void loadLessons()
  })
}

export const mountClass: Mount = (host, session, route, scope) => {
  if (route.name !== 'class') return
  if (!session.profile().teaching) {
    session.go('#settings')
    return
  }
  const load = async () => {
    mountSkeleton(host, 'rows', scope)
    const r = await teach.getClass(route.id, session.userId)
    if (scope.dead) return
    if (!r.ok) {
      host.innerHTML = backLink('Classes', '#classes') + header('Couldn’t open this class') + `<div data-err></div>`
      const err = host.querySelector<HTMLElement>('[data-err]')
      if (err) showError(err, r.error, () => void load())
      return
    }
    if (route.add) {
      const handle = mountAddLesson(host, session, r.data, scope)
      dirtyRef.fn = handle.isDirty
    } else classPage(host, session, r.data, scope)
    host.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }
  const dirtyRef: { fn?: () => boolean } = {}
  void load()
  return { isDirty: () => dirtyRef.fn?.() ?? false }
}

