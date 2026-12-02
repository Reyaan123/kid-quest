import { formatClock, spendSeconds } from '../logic/rewards'
import type { App } from './app'
import { esc, find, html } from './dom'

const TICK_MS = 500
const LOW_TIME_SECONDS = 60

export interface FunShell {
  /** Where the fun app puts its content. */
  readonly body: HTMLElement
  /** Stop the clock and listeners. */
  readonly stop: () => void
}

export interface FunShellOptions {
  readonly title: string
  /** Time is only spent while this returns true (e.g. a video is playing). */
  readonly isActive: () => boolean
  /** Called once when the time bank hits zero, before the time's-up card shows. */
  readonly onTimeUp?: () => void
  readonly onBack?: () => void
}

/**
 * Frame for every unlocked app: shows the time left and spends it, but only while
 * the page is visible and the app says it is active. Elapsed time is measured with
 * performance.now() so a throttled timer can't hand out free minutes.
 */
export function mountFunShell(app: App, options: FunShellOptions): FunShell {
  const view = html(`
    <main class="screen fun-shell">
      <header class="fun-bar">
        <button class="icon-btn" data-back aria-label="Back">←</button>
        <h1>${esc(options.title)}</h1>
        <span class="pill pill--time is-on" data-clock aria-live="off">⏱ ${formatClock(app.getState().balanceSeconds)}</span>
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
    view.append(
      html(`
      <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="timeup-h">
        <div class="overlay-card pop-in">
          <div class="result-emoji" aria-hidden="true">⏰</div>
          <h2 id="timeup-h">Time’s up!</h2>
          <p>Great playing! Finish another quest to earn more time.</p>
          <button class="btn btn--primary" data-home>Back to quests</button>
        </div>
      </div>`),
    )
    find(view, '[data-home]').addEventListener('click', () => app.go({ name: 'hub' }))
  }

  const tick = () => {
    const now = performance.now()
    const delta = Math.min(now - last, 2 * TICK_MS)
    last = now
    if (finished || document.visibilityState !== 'visible' || !options.isActive()) return
    carryMs += delta
    const whole = Math.floor(carryMs / 1000)
    if (whole > 0) {
      carryMs -= whole * 1000
      app.update((s) => spendSeconds(s, whole))
    }
    const left = app.getState().balanceSeconds
    clock.textContent = `⏱ ${formatClock(left)}`
    clock.classList.toggle('is-low', left <= LOW_TIME_SECONDS)
    if (left <= 0) timeUp()
  }

  const interval = window.setInterval(tick, TICK_MS)
  find(view, '[data-back]').addEventListener('click', () => (options.onBack ? options.onBack() : app.go({ name: 'hub' })))
  app.root.replaceChildren(view)
  if (app.getState().balanceSeconds <= 0) timeUp()

  return { body, stop: () => window.clearInterval(interval) }
}
