/** Home tab: a study dashboard with the screen time bank, today's practice and assigned lessons. */
import { formatClock } from '../logic/rewards'
import type { Subject } from '../logic/types'
import { icon } from '../shared/art'
import { esc, find, html, onLongPress } from '../shared/dom'
import type { App, Cleanup } from './app'
import { extraIcon, monogram, starSolid } from './kidArt'
import { dailyFraction, type KidModel } from './model'
import { mountTab } from './shell'
import { SUBJECTS } from './subjects'

const HOLD_MS = 1200
const PREVIEW_LESSONS = 3
const UNLOCKS = ['Videos', 'Bubble Pop', 'Memory Match']

function greeting(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function headerHtml(model: KidModel, now: Date): string {
  const first = model.name.trim().split(/\s+/)[0] ?? ''
  return `
    <header class="dash-head">
      <div class="who">
        ${monogram(model.name, model.avatar, 52)}
        <div><p class="eyebrow">${greeting(now.getHours())}</p><h1>${first ? `Hi, ${esc(first)}` : 'Welcome back'}</h1></div>
      </div>
      <button class="btn btn--soft btn--sm grownup-btn" aria-label="Parent controls: press and hold" title="Press and hold for parent controls">${icon('lock', 18)}<span>Parent</span></button>
    </header>`
}

function bankHtml(model: KidModel): string {
  const earned = Math.round(model.earnedTodaySeconds / 60)
  const cap = model.settings.dailyMaxMinutes
  const open = model.balanceSeconds > 0 && !model.locked
  const status = model.locked ? 'Screen time is paused by a parent.' : open ? 'Unlocked and ready to play.' : 'Finish practice below to unlock play.'
  const unlocks = UNLOCKS.map((u) => `<span class="chip ${open ? 'chip--good' : ''}">${icon(open ? 'unlock' : 'lock', 16)}${u}</span>`).join('')
  const sync = model.pendingQuests > 0 ? `<span class="chip chip--warn">${extraIcon('cloud', 16)}Will sync when online</span>` : ''
  return `
    <section class="card bank" aria-labelledby="bank-h">
      <div class="bank-top">
        <div>
          <h2 id="bank-h" class="label">Screen time bank</h2>
          <p class="bank-number" aria-label="${Math.floor(model.balanceSeconds / 60)} minutes available">${formatClock(model.balanceSeconds)}<small>min</small></p>
          <p class="muted">${status}</p>
        </div>
        ${open ? '<button class="btn btn--primary" data-play>Play now</button>' : ''}
      </div>
      <div class="bank-progress">
        <div class="spread"><span class="label">Earned today</span><b>${earned} of ${cap} min</b></div>
        <div class="progress" role="progressbar" aria-label="Screen time earned today" aria-valuemin="0" aria-valuemax="${cap}" aria-valuenow="${earned}"><i style="width:${Math.round(dailyFraction(model) * 100)}%"></i></div>
      </div>
      <div class="chips">${unlocks}</div>
      <div class="stats">
        <div class="stat">${starSolid(24)}<div><b>${esc(model.stars)}</b><span>Stars</span></div></div>
        <div class="stat">${icon('check', 24)}<div><b>${esc(model.questsDone)}</b><span>Sessions done</span></div></div>
        ${sync}
      </div>
    </section>`
}

function practiceHtml(model: KidModel): string {
  const open = model.earnedTodaySeconds < model.settings.dailyMaxMinutes * 60
  const reward = open ? `+${model.settings.minutesPerQuest} min` : 'Stars only'
  const rows = SUBJECTS.map(
    (s) => `
      <button class="row-item" data-subject="${s.subject}">
        <span class="row-icon tone-${s.tone}">${icon(s.icon, 26)}</span>
        <span class="grow"><span class="title">${s.title}</span><span class="sub">${s.blurb}</span></span>
        <span class="chip ${open ? 'chip--blue' : ''}">${reward}</span>
        ${icon('back', 20).replace('class="icon"', 'class="icon chevron"')}
      </button>`,
  ).join('')
  return `
    <section aria-labelledby="practice-h">
      <div class="section-title"><h2 id="practice-h">Daily practice</h2></div>
      <div class="list">${rows}</div>
    </section>`
}

function assignedHtml(model: KidModel): string {
  if (model.lessons.length === 0) return ''
  const rows = model.lessons
    .slice(0, PREVIEW_LESSONS)
    .map(
      (l) => `
      <button class="row-item" data-lesson="${esc(l.id)}">
        <span class="row-icon tone-teal">${icon('school', 26)}</span>
        <span class="grow"><span class="title">${esc(l.title)}</span><span class="sub">${l.teacher ? `Assigned by ${esc(l.teacher)}` : 'Assigned by your teacher'} · ${l.questions.length} questions</span></span>
        ${icon('back', 20).replace('class="icon"', 'class="icon chevron"')}
      </button>`,
    )
    .join('')
  return `
    <section aria-labelledby="assigned-h">
      <div class="section-title"><h2 id="assigned-h">Assigned</h2>${model.lessons.length > PREVIEW_LESSONS ? '<button data-see-all>See all</button>' : ''}</div>
      <div class="list">${rows}</div>
    </section>`
}

export function renderHome(app: App): Cleanup {
  const model = app.store.model()
  const view = html(`
    <div class="dash">
      ${headerHtml(model, new Date())}
      <div class="dash-grid">
        <div class="stack">${bankHtml(model)}</div>
        <div class="stack">${practiceHtml(model)}${assignedHtml(model)}</div>
      </div>
    </div>`)

  view.querySelectorAll<HTMLButtonElement>('[data-subject]').forEach((btn) =>
    btn.addEventListener('click', () => app.go({ name: 'quest', source: { kind: 'subject', subject: btn.dataset.subject as Subject } })),
  )
  view.querySelectorAll<HTMLButtonElement>('[data-lesson]').forEach((btn) =>
    btn.addEventListener('click', () => app.go({ name: 'quest', source: { kind: 'lesson', lessonId: btn.dataset.lesson ?? '' } })),
  )
  view.querySelector('[data-play]')?.addEventListener('click', () => app.go({ name: 'tab', tab: 'play' }))
  view.querySelector('[data-see-all]')?.addEventListener('click', () => app.go({ name: 'tab', tab: 'lessons' }))
  const stopHold = onLongPress(find(view, '.grownup-btn'), HOLD_MS, () => app.go({ name: 'parent' }))

  mountTab(app, 'home', view)
  return stopHold
}
