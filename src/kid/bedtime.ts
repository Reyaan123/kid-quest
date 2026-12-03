/** Bedtime (K9.1, DESIGN 15.13): full screen, night colours, wake time and the current time. No sound. */
import { esc, html } from '../shared/dom'
import { icon, Moon } from '../shared/icons'
import type { App, Cleanup } from './app'
import { blockCopy, clockTime } from './copy'
import { mountFrame } from './frame'
import { bindGrownup, grownupButton } from './grownup'
import { serverNow } from './model'

const CLOCK_MS = 15_000

export function renderBedtime(app: App): Cleanup {
  const m = app.store.model()
  const copy = blockCopy(m.playState, { parentName: m.parentName, timeZone: m.timeZone, minutesPerSet: m.settings.minutesPerQuest })
  const now = () => clockTime(serverNow(app.store.model()), m.timeZone)
  const view = html(`
    <div class="kid-night">
      <div class="kid-night__corner">${grownupButton()}</div>
      <div class="kid-night__body">
        <span class="kid-night__moon">${icon(Moon, { size: 40 })}</span>
        <h1 class="kid-night__title" tabindex="-1">It’s bedtime</h1>
        <p class="kid-night__line">${esc(copy?.line ?? 'Minute Jar opens again in the morning.')}</p>
        <p class="kid-night__clock tnum" data-clock><span class="visually-hidden">The time now: </span><span data-clock-text>${esc(now())}</span></p>
      </div>
    </div>`)
  document.documentElement.classList.add('is-night')
  const { cleanup } = mountFrame(app, view, { pageClass: 'kid-page--night' })
  const stopHold = bindGrownup(view, app)
  const timer = window.setInterval(() => {
    const el = view.querySelector('[data-clock-text]')
    if (el) el.textContent = now()
  }, CLOCK_MS)
  return () => {
    window.clearInterval(timer)
    document.documentElement.classList.remove('is-night')
    stopHold()
    cleanup()
  }
}
