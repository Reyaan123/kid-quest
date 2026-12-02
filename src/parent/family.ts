import { icon } from '../shared/art'
import type { ChildRow } from '../shared/backend'
import { esc, find, html, toast } from '../shared/dom'
import { createChild, listChildren } from './api'
import { ACCENTS, NICKNAME_MAX, asAccent, cleanNickname, dailyProgress, formatDuration } from './format'
import { emptyState, monogram, statRow } from './visuals'
import { emptyNote, failed, field, onAction, onSubmit, openSheet, pageHeader, str, type Mount } from './ui'

function childCard(child: ChildRow, now: Date): string {
  const p = dailyProgress(child, now)
  const paused = child.locked ? '<span class="chip chip--berry">Paused</span>' : ''
  return `<a class="card child-card" href="#family/child/${esc(child.id)}">
    ${monogram(child.nickname, child.avatar, 'lg')}
    <div class="grow"><div class="name">${esc(child.nickname)}</div>
      <div class="muted small num">${esc(formatDuration(child.balance_seconds))} play time left</div>
      <div class="progress" role="img" aria-label="Earned ${p.percent}% of today's limit"><i style="width:${p.percent}%"></i></div>
      <div class="muted small num" style="margin-top:4px">Today: ${esc(formatDuration(p.earned))} of ${esc(formatDuration(p.cap))}</div></div>
    ${paused}</a>`
}

function addChildForm(): string {
  const picks = ACCENTS.map(
    (c, i) => `<label><input type="radio" name="avatar" value="${c}" ${i === 0 ? 'checked' : ''}>
      <span class="pick" aria-label="${c}"><span class="swatch swatch--${c}"></span><span class="pick-name">${esc(c)}</span></span></label>`,
  ).join('')
  return `<h2>Add a student</h2>
    <p class="muted small" style="margin:6px 0 16px">First name or nickname only. No last names, emails or photos are needed.</p>
    <form class="stack" id="add-child" novalidate>
      ${field('First name or nickname', `<input name="nickname" type="text" maxlength="${NICKNAME_MAX}" required placeholder="Sam">`)}
      <div class="field">Avatar color<div class="avatar-picker">${picks}</div></div>
      <button class="btn btn--primary btn--block" type="submit">Add student</button>
    </form>`
}

function openAddChild(userId: string, onDone: (id: string) => void): void {
  const { el, close } = openSheet(addChildForm())
  onSubmit(find<HTMLFormElement>(el, '#add-child'), async (data) => {
    const nickname = cleanNickname(str(data, 'nickname'))
    if (!nickname) return void toast('Type a first name or nickname first.', 'warn')
    const r = await createChild(userId, nickname, asAccent(str(data, 'avatar')))
    if (failed(r)) return
    close()
    toast(`${nickname} was added.`, 'good')
    onDone(r.data.id)
  })
}

function overview(children: readonly ChildRow[], now: Date): string {
  const earned = children.reduce((n, c) => n + dailyProgress(c, now).earned, 0)
  const quests = children.reduce((n, c) => n + c.quests_done, 0)
  const stars = children.reduce((n, c) => n + c.stars, 0)
  return statRow([
    { label: 'Students', value: String(children.length) },
    { label: 'Time earned today', value: formatDuration(earned) },
    { label: 'Quests passed', value: String(quests), hint: 'all time' },
    { label: 'Stars', value: String(stars) },
  ])
}

export const mountFamily: Mount = (host, ctx) => {
  host.innerHTML = pageHeader('Students', {
    action: `<button class="btn btn--primary btn--sm" type="button" data-action="add">${icon('plus', 16)} Add student</button>`,
  })
  const body = html('<div class="stack"></div>')
  host.append(body)
  const add = () => openAddChild(ctx.userId, (id) => ctx.go(`#family/child/${id}`))
  onAction(host, { add })

  void (async () => {
    body.innerHTML = emptyNote('Loading...')
    const r = await listChildren()
    if (failed(r)) return void (body.innerHTML = emptyNote('We could not load your students. Reload the page to try again.'))
    if (r.data.length === 0) {
      body.innerHTML = `<div class="card">${emptyState('Add your first student',
        'Create a profile, then link their tablet or phone with a short code.',
        `<button class="btn btn--primary" data-action="add" type="button">${icon('plus', 18)} Add a student</button>`)}</div>`
      return
    }
    const now = new Date()
    body.innerHTML = `${overview(r.data, now)}
      <div class="section-title"><h2>Your students</h2></div>
      <div class="grid-2">${r.data.map((c) => childCard(c, now)).join('')}</div>`
  })()
}
