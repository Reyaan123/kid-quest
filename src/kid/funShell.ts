/**
 * Frame for videos and games: shows the jar chip and spends time, but only while the page is visible,
 * the content is active and play is allowed. Elapsed time uses performance.now() so a throttled timer
 * can't hand out free minutes. Handles time's up, pauses/play hours/bedtime/the daily play cap starting
 * mid-play, and game idling.
 *
 * Late play (BACKEND-TODO item 3): the clock stops at the first tick (or store change) where play is
 * not allowed, the video or game is suspended, and the seconds already played are flushed at once. Each
 * batch carries the moment it was really played (`p_at`), so nothing is billed as if played later.
 */
import { esc, find, html } from '../shared/dom'
import { ChevronLeft } from '../shared/icons'
import { sound } from '../shared/sound'
import { button, iconButton, openSheet, type SheetController } from '../shared/ui'
import { goLearn, goPlay, type App } from './app'
import { canAsk, openAskSheet } from './askTime'
import type { SpendKind } from './cache'
import { blockCopy, practiceLine } from './copy'
import { mountFrame, topBar } from './frame'
import { kidJarChip, updateKidJarChip } from './jarKit'
import { capReached, serverNow } from './model'
import { speak } from './speech'

const TICK_MS = 500
const IDLE_MS = 60_000

export interface FunShell {
  readonly body: HTMLElement
  /** Count input for the idle rule (games call this on every tap). */
  poke(): void
  stop(): void
}

export interface FunShellOptions {
  readonly title: string
  readonly kind: SpendKind
  readonly ref: string
  /** Time is spent only while this returns true (e.g. the video is PLAYING). */
  readonly isActive: () => boolean
  /** Stop anything that keeps playing (pause the video, freeze the game). */
  readonly onSuspend?: () => void
  /** Games stop the clock after 60 s without input (K7.3). */
  readonly idle?: boolean
}

type Hold = 'none' | 'timeup' | 'blocked' | 'idle'

export function mountFunShell(app: App, o: FunShellOptions): FunShell {
  const m = app.store.model()
  const cap = m.settings.dailyMaxMinutes
  const back = iconButton({ icon: ChevronLeft, label: 'Back', attrs: { 'data-back': '' } })
  const body = html('<div class="kid-fun"></div>')
  const { frame, cleanup } = mountFrame(app, body, { topBar: topBar(back, esc(o.title), kidJarChip(m.balanceSeconds, cap)), pageClass: 'kid-page--fun' })
  const chipEl = find(frame, '.jar-chip')
  let last = performance.now()
  let carryMs = 0
  let lastInput = performance.now()
  let hold: Hold = 'none'
  let sheet: SheetController | null = null

  const release = () => {
    hold = 'none'
    const s = sheet
    sheet = null
    void s?.close()
    last = performance.now()
    lastInput = last
  }

  const holdWith = (kind: Hold, title: string, markup: string, dismissible = false) => {
    o.onSuspend?.()
    void app.store.flush()
    hold = kind
    sheet = openSheet({ title, body: markup, dismissible, onClose: () => kind === 'idle' && hold === 'idle' && release() })
    sheet.body.querySelector('[data-practice]')?.addEventListener('click', () => {
      release()
      goLearn(app)
    })
    sheet.body.querySelector('[data-ask]')?.addEventListener('click', () => openAskSheet(app))
    sheet.body.querySelector('[data-keep]')?.addEventListener('click', () => {
      lastInput = performance.now()
      release()
    })
  }

  const timeUp = () => {
    sound.play('timeUp')
    const now = app.store.model()
    const ask = canAsk(now) ? button({ label: 'Ask for more time', variant: 'secondary', size: 'L', block: true, attrs: { 'data-ask': '' } }) : ''
    const line = practiceLine(capReached(now))
    if (now.settings.difficulty === 1) speak(`Your jar is empty. ${line}`)
    holdWith('timeup', 'Your jar is empty', `<p class="sheet__line">${esc(line)}</p><div class="btn-stack sheet__actions">${button({ label: 'Practice', variant: 'primary', size: 'L', block: true, attrs: { 'data-practice': '' } })}${ask}</div>`)
  }

  const blocked = () => {
    const now = app.store.model()
    const copy = blockCopy(now.playState, { parentName: now.parentName, timeZone: now.timeZone, minutesPerSet: now.settings.minutesPerQuest, band1: now.settings.difficulty === 1, now: serverNow(now), capped: capReached(now) })
    if (now.settings.difficulty === 1 && copy) speak(`${copy.title}. ${copy.line}`)
    holdWith('blocked', copy?.title ?? 'Play is paused', `<p class="sheet__line">${esc(copy?.line ?? '')}</p><div class="sheet__actions">${button({ label: 'Practice', variant: 'primary', size: 'L', block: true, attrs: { 'data-practice': '' } })}</div>`)
  }

  const idle = () =>
    holdWith('idle', 'Still playing?', `<p class="sheet__line">Your time is paused.</p><div class="sheet__actions">${button({ label: 'Keep playing', variant: 'primary', size: 'L', block: true, attrs: { 'data-keep': '' } })}</div>`, true)

  /** Decide whether play may continue; open the matching sheet when not. Returns true when spending may happen. */
  const check = (): boolean => {
    const now = app.store.model()
    if (now.playState.block === 'bedtime') {
      app.go({ name: 'bedtime' })
      return false
    }
    // Any block but an empty jar wins (a paused or capped child with an empty jar is told why play is shut).
    const other = !now.playState.canPlay && now.playState.block !== 'empty'
    const out = now.balanceSeconds <= 0 && !other
    if (hold === 'timeup' && !out && now.playState.canPlay) release()
    if (hold === 'blocked' && now.playState.canPlay) release()
    if (hold !== 'none') return false
    if (other) blocked()
    else if (out) timeUp()
    return hold === 'none'
  }

  const tick = () => {
    const now = performance.now()
    const delta = Math.min(now - last, 2 * TICK_MS)
    last = now
    if (!check()) return
    if (o.idle && now - lastInput > IDLE_MS) return idle()
    if (document.visibilityState !== 'visible' || !o.isActive()) return
    carryMs += delta
    const whole = Math.floor(carryMs / 1000)
    if (whole > 0) {
      carryMs -= whole * 1000
      app.store.spend(whole, o.kind, o.ref)
    }
    const left = app.store.model().balanceSeconds
    if (left <= 60 && left > 0) sound.play('warn')
    updateKidJarChip(chipEl, left, cap)
  }

  const interval = window.setInterval(tick, TICK_MS)
  const suspend = () => o.onSuspend?.()
  const onHidden = () => {
    if (document.visibilityState === 'hidden') {
      suspend()
      void app.store.flush()
    }
  }
  // Clicking into the YouTube iframe also blurs the window; only a real focus loss should pause.
  const onBlur = () =>
    window.setTimeout(() => {
      if (!(document.activeElement instanceof HTMLIFrameElement)) suspend()
    }, 0)
  // A pause, a play-cap answer or a rules change can arrive between ticks: judge it the moment it lands.
  const unsubscribe = app.store.onChange(() => {
    check()
    updateKidJarChip(chipEl, app.store.model().balanceSeconds, cap)
  })
  document.addEventListener('visibilitychange', onHidden)
  window.addEventListener('pagehide', suspend)
  window.addEventListener('blur', onBlur)
  find(frame, '[data-back]').addEventListener('click', () => goPlay(app))
  check()

  return {
    body,
    poke: () => {
      lastInput = performance.now()
    },
    stop: () => {
      window.clearInterval(interval)
      unsubscribe()
      document.removeEventListener('visibilitychange', onHidden)
      window.removeEventListener('pagehide', suspend)
      window.removeEventListener('blur', onBlur)
      const s = sheet
      sheet = null
      void s?.close()
      // Bill the part of a second that was used but not yet counted (half a second or more rounds up),
      // unless play is no longer allowed: nothing is ever counted into a block.
      const leftover = Math.round(carryMs / 1000)
      carryMs = 0
      if (hold === 'none' && leftover > 0 && app.store.model().playState.canPlay) app.store.spend(leftover, o.kind, o.ref)
      void app.store.flush()
      cleanup()
    },
  }
}
