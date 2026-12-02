/** Standalone Parent controls: play time, rules, videos, lessons, PIN and backup. */
import { addBonusMinutes, earnedTodaySeconds, formatClock } from '../logic/rewards'
import { cleanText, exportBackup, importBackup, sanitizeSettings } from '../logic/store'
import { parseVideoId, thumbnailUrl, watchUrl } from '../logic/youtube'
import { icon } from '../shared/art'
import { esc, find, html, toast } from '../shared/dom'
import { goHome, type App } from './app'
import { LOCKDOWN_GUIDE } from './lockdownGuide'
import { lessonsSectionHtml, wireLessons } from './parentLessons'
import { askNewPin } from './setup'

const OEMBED_TIMEOUT_MS = 4000

async function fetchTitle(id: string): Promise<string | null> {
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), OEMBED_TIMEOUT_MS)
  try {
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(id))}`, { signal: ctrl.signal })
    if (!res.ok) return null
    const data: unknown = await res.json()
    const title = typeof data === 'object' && data !== null ? (data as { title?: unknown }).title : null
    return typeof title === 'string' ? cleanText(title, 80) : null
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}

function download(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const numberField = (label: string, name: string, min: number, max: number, value: number) =>
  `<label class="field">${label}<input name="${name}" type="number" min="${min}" max="${max}" value="${value}" /></label>`

function panelHtml(app: App): string {
  const s = app.local?.state()
  if (!s) return ''
  const st = s.settings
  const level = (n: number, text: string) => `<option value="${n}" ${st.difficulty === n ? 'selected' : ''}>${text}</option>`
  const videos = s.videos
    .map(
      (v) => `<li class="list-item">
        <img class="thumb" src="${esc(thumbnailUrl(v.id))}" alt="" loading="lazy" />
        <span class="grow"><span class="title">${esc(v.title)}</span></span>
        <button class="icon-btn" data-remove="${esc(v.id)}" aria-label="Remove ${esc(v.title)}">${icon('trash', 18)}</button>
      </li>`,
    )
    .join('')
  return `
    <main class="shell shell--plain">
      <header class="topbar">
        <h1>Parent controls</h1>
        <button class="btn btn--primary btn--sm" data-lock>${icon('lock', 16)}Back to practice</button>
      </header>
      <div class="stack">
        <section class="card stack">
          <h2>Play time</h2>
          <p class="big-number">${formatClock(s.balanceSeconds)} <small>saved up</small></p>
          <p class="muted">Earned today: ${Math.round(earnedTodaySeconds(s, new Date()) / 60)} of ${st.dailyMaxMinutes} min · Quests passed: ${s.questsDone} · Stars: ${s.stars}</p>
          <div class="row">
            <button class="btn btn--soft btn--sm" data-bonus="5">+5 min</button>
            <button class="btn btn--soft btn--sm" data-bonus="15">+15 min</button>
            <button class="btn btn--soft btn--sm" data-clear>Clear time</button>
          </div>
        </section>

        <form class="card stack" data-settings>
          <h2>Quest rules</h2>
          <label class="field">Child’s name <input name="childName" maxlength="20" value="${esc(s.childName)}" /></label>
          <div class="settings-grid">
            ${numberField('Minutes earned per quest', 'minutesPerQuest', 1, 60, st.minutesPerQuest)}
            ${numberField('Most minutes per day', 'dailyMaxMinutes', 5, 300, st.dailyMaxMinutes)}
            ${numberField('Questions per quest', 'questionsPerQuest', 3, 10, st.questionsPerQuest)}
            ${numberField('Right answers needed', 'passMark', 1, 10, st.passMark)}
          </div>
          <label class="field">Difficulty
            <select name="difficulty">${level(1, 'Easy (ages 4 to 6)')}${level(2, 'Medium (ages 6 to 8)')}${level(3, 'Hard (ages 8 to 10)')}</select>
          </label>
          <div class="row"><button class="btn btn--primary btn--sm" type="submit">Save rules</button></div>
        </form>

        ${lessonsSectionHtml(app)}

        <section class="card stack">
          <h2>Videos your student can watch</h2>
          <p class="muted">Only these videos can be played. Paste a YouTube link to add one.</p>
          <form class="row nowrap" data-add-video>
            <input name="url" placeholder="https://youtu.be/..." aria-label="YouTube link" required />
            <button class="btn btn--primary btn--sm" type="submit">Add</button>
          </form>
          ${videos ? `<ul class="list list--plain">${videos}</ul>` : ''}
        </section>

        <section class="card stack">
          <h2>Security and backup</h2>
          <div class="row">
            <button class="btn btn--soft btn--sm" data-change-pin>Change PIN</button>
            <button class="btn btn--soft btn--sm" data-export>Save backup</button>
            <label class="btn btn--soft btn--sm">Restore backup<input type="file" accept="application/json,.json" data-import hidden /></label>
          </div>
          <p class="muted small">Everything stays on this device. Save a backup now and then. iPhones may clear website data that isn’t used for a while.</p>
        </section>

        <section class="card guide">${LOCKDOWN_GUIDE}</section>
      </div>
    </main>`
}

export function renderPanel(app: App): void {
  const local = app.local
  if (!local) return
  const view = html(panelHtml(app))
  const refresh = () => renderPanel(app)

  find(view, '[data-lock]').addEventListener('click', () => goHome(app))
  view.querySelectorAll<HTMLButtonElement>('[data-bonus]').forEach((btn) =>
    btn.addEventListener('click', () => {
      local.update((s) => addBonusMinutes(s, Number(btn.dataset.bonus)))
      toast(`Added ${btn.dataset.bonus} minutes`, 'good')
      refresh()
    }),
  )
  find(view, '[data-clear]').addEventListener('click', () => {
    local.update((s) => ({ ...s, balanceSeconds: 0 }))
    refresh()
  })

  const settingsForm = find<HTMLFormElement>(view, '[data-settings]')
  settingsForm.addEventListener('submit', (e) => {
    e.preventDefault()
    const data = new FormData(settingsForm)
    const num = (key: string) => Number(data.get(key))
    const settings = sanitizeSettings({
      minutesPerQuest: num('minutesPerQuest'),
      dailyMaxMinutes: num('dailyMaxMinutes'),
      questionsPerQuest: num('questionsPerQuest'),
      passMark: num('passMark'),
      difficulty: num('difficulty'),
    })
    local.update((s) => ({ ...s, settings, childName: cleanText(data.get('childName'), 20) }))
    toast('Rules saved', 'good')
    refresh()
  })

  wireLessons(app, view, refresh)
  wireVideos(app, view, refresh)
  wireSecurity(app, view, refresh)
  app.root.replaceChildren(view)
}

function wireVideos(app: App, view: HTMLElement, refresh: () => void): void {
  const local = app.local
  if (!local) return
  const addForm = find<HTMLFormElement>(view, '[data-add-video]')
  addForm.addEventListener('submit', (e) => {
    e.preventDefault()
    const input = find<HTMLInputElement>(addForm, 'input')
    const id = parseVideoId(input.value)
    if (!id) return toast('That doesn’t look like a YouTube link.', 'warn')
    if (local.state().videos.some((v) => v.id === id)) return toast('That video is already on the list.', 'warn')
    find<HTMLButtonElement>(addForm, 'button').disabled = true
    void fetchTitle(id).then((title) => {
      local.update((s) => ({ ...s, videos: [{ id, title: title ?? 'New video' }, ...s.videos] }))
      toast(title ? `Added “${title}”` : 'Added. The title couldn’t be loaded.', 'good')
      refresh()
    })
  })
  view.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach((btn) =>
    btn.addEventListener('click', () => {
      local.update((s) => ({ ...s, videos: s.videos.filter((v) => v.id !== btn.dataset.remove) }))
      refresh()
    }),
  )
}

function wireSecurity(app: App, view: HTMLElement, refresh: () => void): void {
  const local = app.local
  if (!local) return
  find(view, '[data-export]').addEventListener('click', () => {
    download(`kid-quest-backup-${new Date().toISOString().slice(0, 10)}.json`, exportBackup(local.state(), new Date()))
  })
  find<HTMLInputElement>(view, '[data-import]').addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0]
    if (!file) return
    void file
      .text()
      .then((text) => {
        const restored = importBackup(text)
        local.update(() => restored)
        toast('Backup restored', 'good')
        refresh()
      })
      .catch((err: unknown) => toast(err instanceof Error ? err.message : 'Could not read that file.', 'warn'))
  })
  find(view, '[data-change-pin]').addEventListener('click', () => {
    const overlay = html(`<div class="overlay" role="dialog" aria-modal="true"><div class="sheet pop-in"><button class="icon-btn close" data-close aria-label="Cancel">${icon('close', 20)}</button><div data-pad></div></div></div>`)
    askNewPin(find(overlay, '[data-pad]'), 'New 4-digit PIN', (pinHash) => {
      local.update((s) => ({ ...s, pinHash }))
      overlay.remove()
      toast('PIN changed', 'good')
    })
    find(overlay, '[data-close]').addEventListener('click', () => overlay.remove())
    view.append(overlay)
  })
}
