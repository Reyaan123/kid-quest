/** Play tab (videos and games, locked until time is earned) and the Assigned lessons tab. */
import { formatClock } from '../logic/rewards'
import { icon, type IconName } from '../shared/art'
import { esc, html, toast } from '../shared/dom'
import { goHome, type App, type Cleanup, type View } from './app'
import { lockBadge } from './kidArt'
import { mountTab, pageHeader } from './shell'

interface PlayTile {
  readonly title: string
  readonly blurb: string
  readonly icon: IconName
  readonly tone: string
  readonly view: View
}

const TILES: readonly PlayTile[] = [
  { title: 'Videos', blurb: 'Picked by your parent', icon: 'play', tone: 'orange', view: { name: 'videos' } },
  { title: 'Bubble Pop', blurb: 'Tap to pop bubbles', icon: 'bubble', tone: 'blue', view: { name: 'game', game: 'bubbles' } },
  { title: 'Memory Match', blurb: 'Find the pairs', icon: 'cards', tone: 'green', view: { name: 'game', game: 'memory' } },
]

function noticeHtml(locked: boolean, hasTime: boolean): string {
  if (locked) {
    return `<div class="card notice">${lockBadge(48)}<div><h2>Screen time is paused</h2><p class="muted">A parent paused play for now.</p></div></div>`
  }
  if (!hasTime) {
    return `<div class="card notice">${lockBadge(48)}<div><h2>Locked for now</h2><p class="muted">Finish a practice session to earn screen time.</p></div><button class="btn btn--primary" data-quests>Start practice</button></div>`
  }
  return ''
}

export function renderPlay(app: App): Cleanup {
  const model = app.store.model()
  const hasTime = model.balanceSeconds > 0
  const open = hasTime && !model.locked
  const tiles = TILES.map(
    (t, i) => `
      <button class="play-tile ${open ? '' : 'is-locked'}" data-tile="${i}" aria-label="${t.title}${open ? '' : ' (locked)'}">
        <span class="row-icon tone-${t.tone}">${icon(t.icon, 30)}</span>
        <span class="grow"><span class="title">${t.title}</span><span class="sub">${t.blurb}</span></span>
        ${open ? icon('back', 22).replace('class="icon"', 'class="icon chevron"') : `<span class="tile-lock">${icon('lock', 18)}</span>`}
      </button>`,
  ).join('')
  const view = html(`
    <div class="stack">
      ${pageHeader('Play', `<span class="chip chip--time">${icon('clock', 18)}${formatClock(model.balanceSeconds)}</span>`)}
      ${noticeHtml(model.locked, hasTime)}
      <div class="play-grid">${tiles}</div>
    </div>`)

  view.querySelector('[data-quests]')?.addEventListener('click', () => goHome(app))
  view.querySelectorAll<HTMLButtonElement>('[data-tile]').forEach((btn) =>
    btn.addEventListener('click', () => {
      const tile = TILES[Number(btn.dataset.tile)]
      if (!tile) return
      const now = app.store.model()
      if (now.locked || now.balanceSeconds <= 0) {
        btn.classList.remove('wiggle')
        void btn.offsetWidth
        btn.classList.add('wiggle')
        toast(now.locked ? 'Screen time is paused.' : 'Finish practice to unlock this.', 'warn')
        return
      }
      app.go(tile.view)
    }),
  )
  mountTab(app, 'play', view)
  return () => undefined
}

export function renderLessons(app: App): Cleanup {
  const { lessons } = app.store.model()
  const body =
    lessons.length === 0
      ? `<div class="card empty">${lockBadge(56)}<h2>Nothing assigned yet</h2><p class="muted">When your teacher shares a lesson, it will show up here.</p></div>`
      : `<div class="list">${lessons
          .map(
            (l) => `
          <button class="row-item" data-lesson="${esc(l.id)}">
            <span class="row-icon tone-teal">${icon('school', 26)}</span>
            <span class="grow"><span class="title">${esc(l.title)}</span><span class="sub">${l.teacher ? `Assigned by ${esc(l.teacher)} · ` : ''}${l.questions.length} questions</span></span>
            ${icon('back', 20).replace('class="icon"', 'class="icon chevron"')}
          </button>`,
          )
          .join('')}</div>`
  const view = html(`<div class="stack">${pageHeader('Assigned')}${body}</div>`)
  view.querySelectorAll<HTMLButtonElement>('[data-lesson]').forEach((btn) =>
    btn.addEventListener('click', () => app.go({ name: 'quest', source: { kind: 'lesson', lessonId: btn.dataset.lesson ?? '' } })),
  )
  mountTab(app, 'lessons', view)
  return () => undefined
}
