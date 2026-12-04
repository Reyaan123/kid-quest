/**
 * The time jar (signature component), the jar chip glyph and the logo glyph.
 * Design v2 draws the jar as an activity ring (see jarSvg); the v1 vessel geometry below
 * (BODY, innerWallX, scaleMarks) is kept for compatibility only.
 */
import { esc } from '../dom'
import { attrs, cx, uid } from './attrs'
import { chip } from './display'

const BODY = { x: 8, y: 26, w: 144, h: 170, r: 28 }
const BOTTOM = BODY.y + BODY.h

export type JarSize = 'home' | 'results' | 'compact'

export interface JarOptions {
  /** Minutes in the jar now (may exceed cap). Fractions allowed (seconds / 60). */
  balance: number
  /** Daily earning cap in minutes. */
  cap: number
  size?: JarSize
  /** Adds "out of {cap} for today" to the accessible name (Home). */
  withCap?: boolean
  /** Override the drawn level (0-1), e.g. to start an animation from the old level. */
  level?: number
}

/** Level = min(balance, cap) / cap, clamped to 0..1. */
export function jarLevel(balance: number, cap: number): number {
  if (!(cap > 0) || !(balance > 0)) return 0
  return Math.min(1, balance / cap)
}

export function jarOverflow(balance: number, cap: number): number {
  return cap > 0 ? Math.max(0, Math.floor(balance) - cap) : 0
}

export function minutesWord(n: number): string {
  return n === 1 ? '1 minute' : `${n} minutes`
}

export function jarLabel(balance: number, cap: number, withCap = false): string {
  const n = Math.floor(Math.max(0, balance))
  const base = `${minutesWord(n)} in the jar`
  return withCap ? `${base} out of ${cap} for today` : base
}

/** x of the inner right wall at height y (follows the rounded corners). */
export function innerWallX(y: number, stroke = 3): number {
  const inset = stroke / 2
  const right = BODY.x + BODY.w - inset
  const r = BODY.r - inset
  const topC = BODY.y + BODY.r
  const botC = BOTTOM - BODY.r
  const dy = y < topC ? topC - y : y > botC ? y - botC : 0
  if (dy === 0) return right
  if (dy >= r) return right - r
  return right - (r - Math.sqrt(r * r - dy * dy))
}

/** Scale marks every 10 minutes of the cap (not at 0 or the cap itself). */
export function scaleMarks(cap: number): number[] {
  const ys: number[] = []
  for (let m = 10; m < cap; m += 10) ys.push(BOTTOM - (m / cap) * BODY.h)
  return ys
}

/** Ring geometry (100 x 100 viewBox). Stroke is thicker on the small sizes so it reads at 28 px. */
const RING_STROKE: Record<JarSize, number> = { home: 12, results: 10, compact: 16 }

export function ringRadius(stroke: number): number {
  return 50 - stroke / 2
}

/** stroke-dasharray for a level on a pathLength="100" circle. */
export function ringDash(level: number): string {
  const l = Math.min(1, Math.max(0, level)) * 100
  return `${l.toFixed(2)} 100`
}

/**
 * The jar, drawn as an activity ring: an amber arc that fills clockwise from 12 o'clock as minutes
 * are saved, on a soft amber track. The arc carries data-jar-fill so animateJar can drive it.
 * (v1 drew a vessel; innerWallX / scaleMarks remain for that geometry but are no longer drawn.)
 */
export function jarSvg(o: JarOptions): string {
  const size = o.size ?? 'home'
  const stroke = RING_STROKE[size]
  const r = ringRadius(stroke)
  const level = o.level ?? jarLevel(o.balance, o.cap)
  const grad = uid('jar-grad')
  const show = level > 0 ? '' : ' visibility="hidden"'
  return (
    `<svg class="jar__svg" viewBox="0 0 100 100" role="img" aria-label="${esc(jarLabel(o.balance, o.cap, o.withCap))}">` +
    `<defs><linearGradient id="${grad}" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" style="stop-color:var(--jar-light)"/><stop offset="1" style="stop-color:var(--jar)"/></linearGradient></defs>` +
    `<circle class="jar__track" cx="50" cy="50" r="${r}" fill="none" stroke="var(--jar-track)" stroke-width="${stroke}"/>` +
    `<circle data-jar-fill class="jar__arc" cx="50" cy="50" r="${r}" fill="none" stroke="url(#${grad})" stroke-width="${stroke}" ` +
    `stroke-linecap="round" pathLength="100" stroke-dasharray="${ringDash(level)}" transform="rotate(-90 50 50)"${show}/>` +
    `</svg>`
  )
}

/** "24", "0:42" under one minute, "0" when empty. Input is whole seconds. */
export function jarNumber(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  if (s === 0) return '0'
  if (s >= 60) return String(Math.floor(s / 60))
  return `0:${String(s).padStart(2, '0')}`
}

export interface JarBlockOptions extends JarOptions {
  /** Readout beside (home) or below (results); none for compact. */
  readout?: 'beside' | 'below' | 'none'
  /** Seconds in the jar, for the under-a-minute readout. Defaults to balance * 60. */
  seconds?: number
}

/**
 * Ring + readout + overflow tag, wrapped in .jar.
 * beside (home): ring left, big number + "minutes" right. below (results): number centred inside
 * the ring. none (compact): ring only.
 */
export function jar(o: JarBlockOptions): string {
  const size = o.size ?? 'home'
  const extra = jarOverflow(o.balance, o.cap)
  const tag = extra > 0 ? `<div class="jar__extra">${chip(`+${extra} min extra`, 'minutes')}</div>` : ''
  const readoutKind = o.readout ?? (size === 'results' ? 'below' : size === 'compact' ? 'none' : 'beside')
  const secs = o.seconds ?? Math.round(o.balance * 60)
  const readout =
    readoutKind === 'none'
      ? ''
      : `<div class="jar__readout" aria-hidden="true"><span class="jar__number" data-jar-number>${esc(jarNumber(secs))}</span><span class="jar__unit">minutes</span></div>`
  const inside = readoutKind === 'below' ? readout : ''
  const beside = readoutKind === 'beside' ? `<div class="jar__side">${readout}${tag}</div>` : ''
  const under = readoutKind === 'beside' ? '' : tag
  return `<div${attrs({ class: cx('jar', `jar--${size}`, `jar--readout-${readoutKind}`) })}><div class="jar__figure">${jarSvg(o)}${inside}</div>${beside}${under}</div>`
}

/**
 * Logo glyph (24 grid): a designed mark, not a gauge. An opaque track ring, an arc at a fixed
 * level and a solid centre dot, so it never reads as a loading spinner. Used by the wordmark and
 * the jar chip.
 */
export function jarGlyph(level = 0.7, size = 24): string {
  const l = Math.min(1, Math.max(0, level))
  const fill =
    l > 0
      ? `<circle data-glyph-fill cx="12" cy="12" r="8.5" fill="none" stroke="var(--jar)" stroke-width="3.5" stroke-linecap="round" pathLength="100" stroke-dasharray="${ringDash(l)}" transform="rotate(-90 12 12)"/>`
      : ''
  return (
    `<svg class="jar-glyph" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false">` +
    `<circle cx="12" cy="12" r="8.5" fill="none" stroke="var(--jar-track)" stroke-width="3.5"/>${fill}<circle cx="12" cy="12" r="2.6" fill="var(--jar)"/></svg>`
  )
}

/** Wordmark: ring glyph + "Minute Jar" (700, -0.01em). */
export function wordmark(opts: { size?: number; href?: string } = {}): string {
  const glyph = opts.size ?? 24
  const text = `<span class="wordmark__text" style="--wordmark-size:${(glyph / 1.3 / 0.7 / 16).toFixed(3)}rem">Minute Jar</span>`
  const inner = `${jarGlyph(0.7, glyph)}${text}`
  return opts.href !== undefined
    ? `<a${attrs({ class: 'wordmark', href: opts.href })}>${inner}</a>`
    : `<span class="wordmark">${inner}</span>`
}
