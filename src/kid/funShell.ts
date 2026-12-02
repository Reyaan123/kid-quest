import { formatClock } from '../logic/rewards'
import { icon } from '../shared/art'
import { esc, find, html, toast } from '../shared/dom'
import { goHome, goPlay, type App } from './app'
import { lockBadge } from './kidArt'

const TICK_MS = 500
const LOW_TIME_SECONDS = 60

export interface FunShell {
  /** Where the fun app puts its content. */
  readonly body: HTMLElement
  /** Stop the clock and listeners, and report spent time. */
  readonly stop: () => void
}

export interface FunShellOptions {
  readonly title: string
  /** Time is only spent while this returns true (e.g. a video is playing). */
  readonly isActive: () => boolean
  /** Called once when the time bank hits zero, before the time's-up card shows. */
  readonly onTimeUp?: () => void
  readonly onBack?: () => void
  /** The page was hidden, left, or lost focus: stop anything that keeps playing (e.g. pause the video). */
  readonly onSuspend?: () => void
}

const clockHtml = (seconds: number) => `${icon('clock', 18)}${formatClock(seconds)}`

/**
 * Frame for every unlocked app: shows the time left and spends it, but only while
 * the page is visible and the app says it is active. Elapsed time is measured with
 * performance.now() so a throttled timer can't hand out free minutes.
 */
export function mountFunShell(app: App, options: FunShellOptions): FunShell {
  const view = html(`
    <main class="shell shell--plain fun-shell">
      <header class="topbar">
        <button class="icon-btn" data-back aria-label="Back">${icon('back', 20)}</button>
        <h1>${esc(options.title)}</h1>
        <span class="chip chip--time" data-clock aria-live="off">${clockHtml(app.store.model().balanceSeconds)}</span>
      </header>
      <section class="fun-body"></section>
    </main>`)
  const clock = find(view, '[data-clock]')
  const body = find(view, '.fun-body')
  let last = performance.now()
  let carryMs = 0
  let finished = false

  const timeUp = () => {
    finished = true
    window.clearInterval(interval)
    options.onTimeUp?.()
    void app.store.flush()
    view.append(
      html(`
      <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="timeup-h">
        <div class="sheet pop-in center">
          <div class="sheet-avatar">${lockBadge(64)}</div>
          <h2 id="timeup-h">Screen time is up</h2>
          <p class="muted">Finish another practice session to earn more.</p>
          <button class="btn btn--primary btn--block" data-home>Back to practice</button>
        </div>
      </div>`),
    )
    find(view, '[data-home]').addEventListener('click', () => goHome(app))
  }

  const tick = () => {
    const now = performance.now()
    const delta = Math.min(now - last, 2 * TICK_MS)
    last = now
    if (finished || document.visibilityState !== 'visible' || !options.isActive()) return
    if (app.store.model().locked) {
      toast('Screen time is paused.', 'warn')
      goPlay(app)
      return
    }
    carryMs += delta
    const whole = Math.floor(carryMs / 1000)
    if (whole > 0) {
      carryMs -= whole * 1000
      app.store.spend(whole)
    }
    const left = app.store.model().balanceSeconds
    clock.innerHTML = clockHtml(left)
    clock.classList.toggle('chip--low', left <= LOW_TIME_SECONDS)
    if (left <= 0) timeUp()
  }

  const interval = window.setInterval(tick, TICK_MS)
  const suspend = () => options.onSuspend?.()
  const onHidden = () => {
    if (document.visibilityState === 'hidden') suspend()
  }
  // Clicking into the YouTube iframe also blurs the window; only a real focus loss should pause.
  const onBlur = () =>
    window.setTimeout(() => {
      if (!(document.activeElement instanceof HTMLIFrameElement)) suspend()
    }, 0)
  document.addEventListener('visibilitychange', onHidden)
  window.addEventListener('pagehide', suspend)
  window.addEventListener('blur', onBlur)
  find(view, '[data-back]').addEventListener('click', () => (options.onBack ? options.onBack() : goPlay(app)))
  app.root.replaceChildren(view)
  if (app.store.model().balanceSeconds <= 0) timeUp()

  return {
    body,
    stop: () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('pagehide', suspend)
      window.removeEventListener('blur', onBlur)
      // Count the part of a second that was watched but not yet billed (half a second or more rounds up).
      const leftover = Math.round(carryMs / 1000)
      carryMs = 0
      if (!finished && leftover > 0) app.store.spend(leftover)
      void app.store.flush()
    },
  }
}
