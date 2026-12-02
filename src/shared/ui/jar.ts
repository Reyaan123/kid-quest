/**
 * DESIGN 13.17 The time jar (signature component), the jar chip and the logo glyph.
 * Geometry is defined once in 160 x 200 units and scaled by width (aspect 4:5).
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

function fillY(level: number): number {
  return BOTTOM - level * BODY.h
}

/** The jar SVG. Fill and edge carry data-jar-fill / data-jar-edge so animateJar can drive them. */
export function jarSvg(o: JarOptions): string {
  const size = o.size ?? 'home'
  const compact = size === 'compact'
  const stroke = compact ? 8 : 3
  const level = o.level ?? jarLevel(o.balance, o.cap)
  const clip = uid('jar-clip')
  const y = fillY(level)
  const lid = compact
    ? `<rect x="28" y="2" width="104" height="16" rx="5" fill="var(--ink)"/>`
    : `<rect x="28" y="0" width="104" height="18" rx="5" fill="var(--ink)"/>`
  const marks = compact
    ? ''
    : scaleMarks(o.cap)
        .map((my) => {
          const x2 = innerWallX(my)
          return `<line x1="${(x2 - 10).toFixed(2)}" y1="${my.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${my.toFixed(2)}" stroke="var(--line-strong)" stroke-width="1.5"/>`
        })
        .join('')
  const body = `x="${BODY.x}" y="${BODY.y}" width="${BODY.w}" height="${BODY.h}" rx="${BODY.r}"`
  const show = level > 0 ? '' : ' visibility="hidden"'
  return (
    `<svg class="jar__svg" viewBox="0 0 160 200" role="img" aria-label="${esc(jarLabel(o.balance, o.cap, o.withCap))}">` +
    `<defs><clipPath id="${clip}"><rect ${body}/></clipPath></defs>` +
    `<rect ${body} fill="var(--surface)"/>` +
    `<g clip-path="url(#${clip})">` +
    `<rect data-jar-fill x="0" y="${y.toFixed(2)}" width="160" height="${(BOTTOM - y + 4).toFixed(2)}" fill="var(--jar)"${show}/>` +
    `<line data-jar-edge x1="0" y1="${y.toFixed(2)}" x2="160" y2="${y.toFixed(2)}" stroke="var(--jar-edge)" stroke-width="${compact ? 6 : 2}"${show}/>` +
    `</g>` +
    marks +
    `<rect ${body} fill="none" stroke="var(--ink)" stroke-width="${stroke}"/>` +
    lid +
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

/** Jar + overflow tag + readout, wrapped in .jar. */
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
  return `<div${attrs({ class: cx('jar', `jar--${size}`, `jar--readout-${readoutKind}`) })}><div class="jar__figure">${tag}${jarSvg(o)}</div>${readout}</div>`
}

/** Logo glyph (24 grid, DESIGN 1.3) at a given level; used by the wordmark and the jar chip. */
export function jarGlyph(level = 0.5625, size = 24): string {
  const clip = uid('mj-body')
  const y = 22 - Math.min(1, Math.max(0, level)) * 16
  const fill =
    level > 0
      ? `<rect data-glyph-fill x="4" y="${y.toFixed(2)}" width="16" height="${(22 - y).toFixed(2)}" fill="var(--jar)" clip-path="url(#${clip})"/>` +
        `<line data-glyph-edge x1="4" y1="${y.toFixed(2)}" x2="20" y2="${y.toFixed(2)}" stroke="var(--jar-edge)" stroke-width="1.5" clip-path="url(#${clip})"/>`
      : ''
  return (
    `<svg class="jar-glyph" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false">` +
    `<defs><clipPath id="${clip}"><rect x="4" y="6" width="16" height="16" rx="4"/></clipPath></defs>` +
    `${fill}<rect x="4" y="6" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2"/>` +
    `<rect x="6" y="2" width="12" height="3" rx="1" fill="currentColor"/></svg>`
  )
}

/** Wordmark: glyph + "Minute Jar" (800, -0.01em). Glyph height = cap height x 1.3. */
export function wordmark(opts: { size?: number; href?: string } = {}): string {
  const glyph = opts.size ?? 24
  const text = `<span class="wordmark__text" style="--wordmark-size:${(glyph / 1.3 / 0.7 / 16).toFixed(3)}rem">Minute Jar</span>`
  const inner = `${jarGlyph(0.5625, glyph)}${text}`
  return opts.href !== undefined
    ? `<a${attrs({ class: 'wordmark', href: opts.href })}>${inner}</a>`
    : `<span class="wordmark">${inner}</span>`
}
