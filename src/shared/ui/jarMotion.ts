/**
 * Jar fill animation (DESIGN 9: height grows over --d-jar with --ease-out, minutes count up in sync)
 * and the live jar chip (13.17).
 */
import { esc } from '../dom'
import { attrs } from './attrs'
import { jarGlyph, jarLabel, jarLevel, jarNumber, minutesWord } from './jar'

export const JAR_MS = 900
export const MAX_TICKS = 15

/** CSS cubic-bezier(x1, y1, x2, y2) as a function of progress t (0-1). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sampleX = (s: number) => ((ax * s + bx) * s + cx) * s
  const sampleY = (s: number) => ((ay * s + by) * s + cy) * s
  const slopeX = (s: number) => (3 * ax * s + 2 * bx) * s + cx
  return (t: number) => {
    if (t <= 0) return 0
    if (t >= 1) return 1
    let s = t
    for (let i = 0; i < 8; i++) {
      const err = sampleX(s) - t
      const d = slopeX(s)
      if (Math.abs(err) < 1e-6 || Math.abs(d) < 1e-6) break
      s -= err / d
    }
    return sampleY(Math.min(1, Math.max(0, s)))
  }
}

/** --ease-out */
export const easeOut = cubicBezier(0.2, 0, 0, 1)

/** Elapsed fractions (0-1) at which minute ticks play: one per minute added, at most 15, evenly spread. */
export function tickTimes(minutesAdded: number): number[] {
  const n = Math.min(MAX_TICKS, Math.max(0, Math.floor(minutesAdded)))
  return Array.from({ length: n }, (_, i) => (i + 1) / n)
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

export interface AnimateJarOptions {
  from: number
  to: number
  cap: number
  /** Called for each minute tick (index from 0) so the caller can play sound.tick(i). */
  onTick?: (index: number) => void
  /** Readout during the fill, e.g. "24 -> 34 minutes" on Results. */
  onFrame?: (minutes: number) => void
  duration?: number
  /** Abort to jump straight to the final state (e.g. a newer fill starts, or the screen closes). */
  signal?: AbortSignal
}

function setLevel(root: HTMLElement, level: number): void {
  const y = 196 - level * 170
  const fill = root.querySelector('[data-jar-fill]')
  const edge = root.querySelector('[data-jar-edge]')
  for (const el of [fill, edge]) {
    if (!el) continue
    if (level > 0) el.removeAttribute('visibility')
    else el.setAttribute('visibility', 'hidden')
  }
  fill?.setAttribute('y', y.toFixed(2))
  fill?.setAttribute('height', (200 - y).toFixed(2))
  edge?.setAttribute('y1', y.toFixed(2))
  edge?.setAttribute('y2', y.toFixed(2))
}

/**
 * Animate a mounted jar() from `from` to `to` minutes. Reduced motion: jumps to the final level
 * and value immediately; ticks still fire, spread over --d-jar, so the sound carries the feedback.
 */
export function animateJar(root: HTMLElement, o: AnimateJarOptions): Promise<void> {
  const number = root.querySelector<HTMLElement>('[data-jar-number]')
  const svg = root.querySelector('svg.jar__svg')
  const finalLabel = jarLabel(o.to, o.cap, svg?.getAttribute('aria-label')?.includes('out of') ?? false)
  const startLevel = jarLevel(o.from, o.cap)
  const endLevel = jarLevel(o.to, o.cap)
  const ticks = tickTimes(o.to - o.from)
  const finish = () => {
    setLevel(root, endLevel)
    if (number) number.textContent = jarNumber(Math.round(o.to * 60))
    svg?.setAttribute('aria-label', finalLabel)
    o.onFrame?.(Math.floor(o.to))
  }
  const duration = o.duration ?? JAR_MS
  if (duration <= 0 || typeof requestAnimationFrame === 'undefined') {
    ticks.forEach((_, i) => o.onTick?.(i))
    finish()
    return Promise.resolve()
  }
  if (prefersReducedMotion()) {
    // The jar jumps; the ticks keep their spacing so the sound still carries the count.
    finish()
    ticks.forEach((at, i) => window.setTimeout(() => o.signal?.aborted || o.onTick?.(i), at * duration))
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    let start = 0
    let fired = 0
    let done = false
    const end = () => {
      if (done) return
      done = true
      window.clearTimeout(fallback)
      finish()
      resolve()
    }
    // rAF pauses in hidden tabs: never leave the jar half-filled or the promise pending.
    const fallback = window.setTimeout(end, duration + 250)
    o.signal?.addEventListener('abort', end, { once: true })
    const frame = (now: number) => {
      if (done) return
      if (!start) start = now
      const t = Math.min(1, (now - start) / duration)
      const k = easeOut(t)
      setLevel(root, startLevel + (endLevel - startLevel) * k)
      const minutes = Math.floor(o.from + (o.to - o.from) * k)
      if (number) number.textContent = String(minutes)
      o.onFrame?.(minutes)
      while (fired < ticks.length && t >= (ticks[fired] ?? 1) - 1e-9) {
        o.onTick?.(fired)
        fired += 1
      }
      if (t < 1) requestAnimationFrame(frame)
      else end()
    }
    requestAnimationFrame(frame)
  })
}
/** "24:00", "0:42", "1:05:00". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

export function chipLabel(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  if (s === 0) return 'No minutes left'
  if (s <= 60) return '1 minute left'
  return `${minutesWord(Math.ceil(s / 60))} left`
}

/** Jar chip for the Play / video / game top bar. `cap` sets the glyph level. */
export function jarChip(seconds: number, cap: number): string {
  const low = seconds <= 60
  return (
    `<div${attrs({ class: low ? 'jar-chip jar-chip--low' : 'jar-chip', role: 'timer', 'aria-label': chipLabel(seconds) })}>` +
    `${jarGlyph(jarLevel(seconds / 60, cap), 20)}<span class="jar-chip__clock" aria-hidden="true">${esc(clock(seconds))}</span>` +
    `<span class="visually-hidden" aria-live="polite" data-jar-chip-live></span></div>`
  )
}

/**
 * Update a mounted chip once per second. The accessible name changes only when the minute changes;
 * "1 minute left" is announced once when it crosses 60 s.
 */
export function updateJarChip(chipEl: HTMLElement, seconds: number, cap: number): void {
  const clockEl = chipEl.querySelector('.jar-chip__clock')
  if (clockEl) clockEl.textContent = clock(seconds)
  const label = chipLabel(seconds)
  if (chipEl.getAttribute('aria-label') !== label) chipEl.setAttribute('aria-label', label)
  const low = seconds <= 60
  chipEl.classList.toggle('jar-chip--low', low)
  const live = chipEl.querySelector<HTMLElement>('[data-jar-chip-live]')
  if (low && seconds > 0 && live && !chipEl.dataset.announced) {
    chipEl.dataset.announced = '1'
    live.textContent = '1 minute left'
  }
  if (!low) delete chipEl.dataset.announced
  if (seconds <= 0 && live && !chipEl.dataset.announcedEmpty) {
    chipEl.dataset.announcedEmpty = '1'
    live.textContent = ''
    live.textContent = 'No minutes left'
  }
  if (seconds > 0) delete chipEl.dataset.announcedEmpty
  // Redraw the 20 px glyph only when its visible level (1/16 steps) changes.
  const level = jarLevel(seconds / 60, cap)
  const step = String(Math.round(level * 16))
  const glyph = chipEl.querySelector('svg.jar-glyph')
  if (glyph && chipEl.dataset.glyphStep !== step) {
    chipEl.dataset.glyphStep = step
    glyph.outerHTML = jarGlyph(level, 20)
  }
}
