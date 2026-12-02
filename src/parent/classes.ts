import { icon } from '../shared/art'
import { esc, find, html, toast } from '../shared/dom'
import { createClass, deleteClass, getClass, listClasses, listMembers, removeMember } from './apiLessons'
import { listAssignments, removeAssignment } from './api'
import { emptyState, monogram } from './visuals'
import { confirmDialog, emptyNote, failed, field, onAction, onSubmit, openSheet, pageHeader, str, type Mount } from './ui'

const NAME_MAX = 60

async function copyCode(code: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(code)
    toast('Code copied.', 'good')
  } catch {
    toast(`Your class code is ${code}`, 'info')
  }
}

export const mountClasses: Mount = (host, ctx) => {
  host.innerHTML = pageHeader('Classes', {
    action: `<button class="btn btn--primary btn--sm" type="button" data-action="new">${icon('plus', 16)} New class</button>`,
  })
  const body = html('<div class="stack"></div>')
  host.append(body)

  const load = async () => {
    const r = await listClasses()
    if (failed(r)) return void (body.innerHTML = emptyNote('We could not load your classes.'))
    body.innerHTML = r.data.length
      ? `<div class="grid-2">${r.data
          .map((c) => `<a class="card child-card" href="#classes/class/${esc(c.id)}">
            <div class="list-icon">${icon('school', 22)}</div>
            <div class="grow"><div class="name">${esc(c.name)}</div><div class="muted small">Code ${esc(c.join_code)}</div></div></a>`)
          .join('')}</div>`
      : `<div class="card">${emptyState('Start your first class', 'Create a class and share its code so parents can add their students.',
          `<button class="btn btn--primary" type="button" data-action="new">${icon('plus', 16)} New class</button>`)}</div>`
  }
  void load()

  onAction(host, {
    new: () => {
      const { el, close } = openSheet(`<h2>New class</h2><form class="stack" id="new-class" style="margin-top:14px" novalidate>
        ${field('Class name', `<input name="name" maxlength="${NAME_MAX}" required placeholder="Room 4 - Maple">`)}
        <button class="btn btn--primary btn--block" type="submit">Create class</button></form>`)
      onSubmit(find<HTMLFormElement>(el, '#new-class'), async (data) => {
        const name = str(data, 'name').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, NAME_MAX)
        if (!name) return void toast('Give the class a name.', 'warn')
        const r = await createClass(ctx.userId, name)
        if (failed(r)) return
        close()
        ctx.go(`#classes/class/${r.data.id}`)
      })
    },
  })
}

export const mountClassDetail: Mount = (host, ctx, id) => {
  host.innerHTML = pageHeader('Class', { back: '#classes' })
  const body = html('<div class="stack"></div>')
  host.append(body)

  void (async () => {
    const [cls, members, lessons] = await Promise.all([getClass(id), listMembers(id), listAssignments({ cls: id })])
    if (failed(cls)) return void (body.innerHTML = emptyNote('We could not open this class.'))
    find(host, 'h1').textContent = cls.data.name
    const memberRows = members.ok ? members.data : []
    const lessonRows = lessons.ok ? lessons.data : []
    body.innerHTML = `<div class="card card--sage stack"><div><div class="muted small">Join code</div>
        <div class="code-box"><div class="code-display">${esc(cls.data.join_code)}</div></div></div>
        <div class="row"><button class="btn btn--green btn--sm" type="button" data-action="copy">Copy code</button>
        <span class="muted small">Parents enter this on a student's page under "Join a class".</span></div></div>
      <div class="cols"><div class="card stack"><h2>Members</h2>${
        memberRows.length
          ? `<div class="list">${memberRows.map((m) => `<div class="list-item">${monogram(m.nickname, m.avatar, 'sm')}
              <div class="grow"><div class="title">${esc(m.nickname)}</div></div>
              <button class="btn btn--danger btn--sm" type="button" data-action="kick" data-id="${esc(m.child_id)}">Remove</button></div>`).join('')}</div>`
          : emptyNote('No one has joined yet. Share the code above.')
      }</div>
      <div class="card stack"><h2>Lessons</h2>${
        lessonRows.length
          ? `<div class="list">${lessonRows.map((a) => `<div class="list-item"><div class="grow"><div class="title">${esc(a.lesson_title)}</div></div>
              <span class="tag">${esc(a.lesson_status)}</span>
              <button class="icon-btn" type="button" data-action="unassign" data-id="${esc(a.id)}" aria-label="Remove ${esc(a.lesson_title)}">&times;</button></div>`).join('')}</div>`
          : emptyNote('No lessons assigned. Assign one from the Lessons tab.')
      }</div></div>
      <div><button class="btn btn--danger btn--sm" type="button" data-action="delete">${icon('trash', 16)} Delete this class</button></div>`

    // The shell re-renders the current route on hashchange.
    const reload = () => window.dispatchEvent(new HashChangeEvent('hashchange'))
    onAction(body, {
      copy: () => copyCode(cls.data.join_code),
      kick: async (b) => {
        if (!(await confirmDialog('Remove this student from the class?', 'Remove'))) return
        if (!failed(await removeMember(id, b.dataset.id ?? ''))) reload()
      },
      unassign: async (b) => {
        if (!failed(await removeAssignment(b.dataset.id ?? ''))) reload()
      },
      delete: async () => {
        if (!(await confirmDialog(`Delete ${cls.data.name}? Members are removed from it. This cannot be undone.`))) return
        if (failed(await deleteClass(id))) return
        toast('Class deleted.', 'good')
        ctx.go('#classes')
      },
    })
  })()
}
