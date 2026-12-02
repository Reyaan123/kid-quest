import { NO_LOCK, PIN_LOCK_MS, hashPin, isLocked, nextPinLock, verifyPin, type PinLock } from '../logic/pin'
import { addBonusMinutes, earnedTodaySeconds, formatClock } from '../logic/rewards'
import { cleanText, exportBackup, importBackup, sanitizeSettings } from '../logic/store'
import { parseVideoId, thumbnailUrl, watchUrl } from '../logic/youtube'
import type { App, Cleanup } from './app'
import { esc, find, html, toast } from './dom'
import { LOCKDOWN_GUIDE } from './lockdownGuide'
import { createPinPad } from './pinPad'

const OEMBED_TIMEOUT_MS = 4000
let pinLock: PinLock = NO_LOCK

export function renderParent(app: App): Cleanup {
  const view = html(`
    <main class="screen parent-gate">
      <section class="setup-card pop-in">
        <button class="icon-btn corner" data-back aria-label="Back to kid mode">✕</button>
        <div class="mascot mascot--big" aria-hidden="true">🔐</div>
      </section>
    </main>`)
  const card = find(view, '.setup-card')
  find(view, '[data-back]').addEventListener('click', () => app.go({ name: 'hub' }))
  let unlockTimer = 0

  const pad = createPinPad('Grown-ups only', (pin) => {
    void verifyPin(pin, app.getState().pinHash).then((ok) => {
      pinLock = nextPinLock(pinLock, ok, Date.now())
      if (ok) return renderPanel(app)
      if (isLocked(pinLock, Date.now())) {
        pad.setDisabled(true)
        pad.reset(`Too many tries. Wait ${PIN_LOCK_MS / 1000} seconds.`, true)
        unlockTimer = window.setTimeout(() => {
          pad.setDisabled(false)
          pad.reset()
        }, PIN_LOCK_MS)
        return
      }
      pad.reset('That’s not the PIN.', true)
    })
  })
  card.append(pad.element)
  if (isLocked(pinLock, Date.now())) {
    pad.setDisabled(true)
    pad.reset('Too many tries. Please wait a little.', true)
    unlockTimer = window.setTimeout(() => {
      pad.setDisabled(false)
      pad.reset()
    }, pinLock.lockedUntil - Date.now())
  }
  app.root.replaceChildren(view)
  pad.element.focus()
  return () => window.clearTimeout(unlockTimer)
}

async function fetchTitle(id: string): Promise<string | null> {
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), OEMBED_TIMEOUT_MS)
  try {
    const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(id))}`
    const res = await fetch(url, { signal: ctrl.signal })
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

function renderPanel(app: App): void {
  const s = app.getState()
  const st = s.settings
  const view = html(`
    <main class="screen parent">
      <header class="parent-top">
        <h1>👪 Grown-ups</h1>
        <button class="btn btn--primary" data-lock>Back to kid mode 🔒</button>
      </header>

      <section class="panel">
        <h2>Play time</h2>
        <p class="big-number">${formatClock(s.balanceSeconds)} <small>saved up</small></p>
        <p class="muted">Earned today: ${Math.round(earnedTodaySeconds(s, new Date()) / 60)} of ${st.dailyMaxMinutes} min · Quests passed: ${s.questsDone} · Stars: ${s.stars}</p>
        <div class="row">
          <button class="btn btn--ghost" data-bonus="5">+5 min</button>
          <button class="btn btn--ghost" data-bonus="15">+15 min</button>
          <button class="btn btn--ghost" data-clear>Clear time</button>
        </div>
      </section>

      <form class="panel" data-settings>
        <h2>Quest rules</h2>
        <label>Child’s name <input name="childName" maxlength="20" value="${esc(s.childName)}" /></label>
        <label>Minutes earned per quest <input name="minutesPerQuest" type="number" min="1" max="60" value="${st.minutesPerQuest}" /></label>
        <label>Most minutes per day <input name="dailyMaxMinutes" type="number" min="5" max="300" value="${st.dailyMaxMinutes}" /></label>
        <label>Questions per quest <input name="questionsPerQuest" type="number" min="3" max="10" value="${st.questionsPerQuest}" /></label>
        <label>Right answers needed <input name="passMark" type="number" min="1" max="10" value="${st.passMark}" /></label>
        <label>Difficulty
          <select name="difficulty">
            <option value="1" ${st.difficulty === 1 ? 'selected' : ''}>Easy (ages 4–6)</option>
            <option value="2" ${st.difficulty === 2 ? 'selected' : ''}>Medium (ages 6–8)</option>
            <option value="3" ${st.difficulty === 3 ? 'selected' : ''}>Hard (ages 8–10)</option>
          </select>
        </label>
        <button class="btn btn--primary" type="submit">Save rules</button>
      </form>

      <section class="panel">
        <h2>Videos your child can watch</h2>
        <p class="muted">Only these videos can be played. Paste a YouTube link to add one.</p>
        <form class="row" data-add-video>
          <input name="url" placeholder="https://youtu.be/…" aria-label="YouTube link" required />
          <button class="btn btn--primary" type="submit">Add</button>
        </form>
        <ul class="video-admin">
          ${s.videos
            .map(
              (v) => `<li>
                <img src="${esc(thumbnailUrl(v.id))}" alt="" loading="lazy" />
                <span>${esc(v.title)}</span>
                <button class="icon-btn" data-remove="${esc(v.id)}" aria-label="Remove ${esc(v.title)}">🗑</button>
              </li>`,
            )
            .join('')}
        </ul>
      </section>

      <section class="panel">
        <h2>Security & backup</h2>
        <div class="row">
          <button class="btn btn--ghost" data-change-pin>Change PIN</button>
          <button class="btn btn--ghost" data-export>Save backup</button>
          <label class="btn btn--ghost file-btn">Restore backup<input type="file" accept="application/json,.json" data-import hidden /></label>
        </div>
        <p class="muted">Everything stays on this device. Save a backup now and then. iPhones may clear website data that isn’t used for a while.</p>
      </section>

      <section class="panel guide">${LOCKDOWN_GUIDE}</section>
    </main>`)

  find(view, '[data-lock]').addEventListener('click', () => app.go({ name: 'hub' }))

  view.querySelectorAll<HTMLButtonElement>('[data-bonus]').forEach((btn) =>
    btn.addEventListener('click', () => {
      app.update((st2) => addBonusMinutes(st2, Number(btn.dataset.bonus)))
      toast(`Added ${btn.dataset.bonus} minutes`, 'good')
      renderPanel(app)
    }),
  )
  find(view, '[data-clear]').addEventListener('click', () => {
    app.update((st2) => ({ ...st2, balanceSeconds: 0 }))
    renderPanel(app)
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
    app.update((st2) => ({ ...st2, settings, childName: cleanText(data.get('childName'), 20) }))
    toast('Rules saved ✅', 'good')
    renderPanel(app)
  })

  const addForm = find<HTMLFormElement>(view, '[data-add-video]')
  addForm.addEventListener('submit', (e) => {
    e.preventDefault()
    const input = find<HTMLInputElement>(addForm, 'input')
    const id = parseVideoId(input.value)
    if (!id) return toast('That doesn’t look like a YouTube link.', 'warn')
    if (app.getState().videos.some((v) => v.id === id)) return toast('That video is already on the list.', 'warn')
    const button = find<HTMLButtonElement>(addForm, 'button')
    button.disabled = true
    void fetchTitle(id).then((title) => {
      app.update((st2) => ({ ...st2, videos: [{ id, title: title ?? 'New video' }, ...st2.videos] }))
      toast(title ? `Added “${title}”` : 'Added. The title couldn’t be loaded.', 'good')
      renderPanel(app)
    })
  })

  view.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach((btn) =>
    btn.addEventListener('click', () => {
      app.update((st2) => ({ ...st2, videos: st2.videos.filter((v) => v.id !== btn.dataset.remove) }))
      renderPanel(app)
    }),
  )

  find(view, '[data-export]').addEventListener('click', () => {
    download(`kid-quest-backup-${new Date().toISOString().slice(0, 10)}.json`, exportBackup(app.getState(), new Date()))
  })
  find<HTMLInputElement>(view, '[data-import]').addEventListener('change', (e) => {
    const file = (e.target as HTMLInputElement).files?.[0]
    if (!file) return
    void file
      .text()
      .then((text) => {
        const restored = importBackup(text)
        app.update(() => restored)
        toast('Backup restored ✅', 'good')
        renderPanel(app)
      })
      .catch((err: unknown) => toast(err instanceof Error ? err.message : 'Could not read that file.', 'warn'))
  })

  find(view, '[data-change-pin]').addEventListener('click', () => changePin(app, view))
  app.root.replaceChildren(view)
}

function changePin(app: App, panel: HTMLElement): void {
  let first = ''
  const overlay = html(`<div class="overlay" role="dialog" aria-modal="true"><div class="overlay-card pop-in"><button class="icon-btn corner" data-close aria-label="Cancel">✕</button></div></div>`)
  const pad = createPinPad('New 4-digit PIN', (pin) => {
    if (!first) {
      first = pin
      pad.setTitle('Type it again')
      pad.reset()
      return
    }
    if (pin !== first) {
      first = ''
      pad.setTitle('New 4-digit PIN')
      pad.reset('Those didn’t match.', true)
      return
    }
    void hashPin(pin).then((pinHash) => {
      app.update((s) => ({ ...s, pinHash }))
      overlay.remove()
      toast('PIN changed 🔐', 'good')
    })
  })
  find(overlay, '.overlay-card').append(pad.element)
  find(overlay, '[data-close]').addEventListener('click', () => overlay.remove())
  panel.append(overlay)
  pad.element.focus()
}
