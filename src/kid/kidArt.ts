/**
 * Extra flat SVG art for the kid app (shapes, dot clusters, stars, monogram avatar, small icons).
 * All markup is static/trusted; callers escape any dynamic text with esc().
 */
import { esc } from '../shared/dom'
import type { ColorName, ShapeName } from './tokens'

export const COLOR_VAR: Record<ColorName, string> = {
  orange: '#f26a1b',
  green: '#1e9e56',
  sun: '#f5b400',
  sky: '#1fa4e0',
  brown: '#8a5a2b',
}

const SHAPE_PATHS: Record<ShapeName, string> = {
  circle: '<circle cx="20" cy="20" r="15"/>',
  square: '<rect x="6" y="6" width="28" height="28" rx="6"/>',
  triangle: '<path d="M20 6 L35 33 H5 Z" stroke-linejoin="round" stroke-width="5" stroke="currentColor"/>',
  diamond: '<path d="M20 4 L36 20 L20 36 L4 20 Z" stroke-linejoin="round" stroke-width="5" stroke="currentColor"/>',
}

export function shapeSvg(shape: ShapeName, color: ColorName, size = 40): string {
  const paint = COLOR_VAR[color]
  return `<svg class="shape" viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true" fill="${paint}" style="color:${paint}">${SHAPE_PATHS[shape]}</svg>`
}

const DOT_R = 7
const DOT_GAP = 19

/** A tidy cluster of N dots (0 shows a dashed empty ring). */
export function dotsSvg(count: number): string {
  const n = Math.max(0, Math.min(20, Math.floor(count)))
  if (n === 0) {
    return `<svg class="dots-svg" viewBox="0 0 40 40" width="46" height="46" aria-hidden="true"><circle cx="20" cy="20" r="${DOT_R}" fill="none" stroke="#8a90a0" stroke-width="2" stroke-dasharray="3 3"/></svg>`
  }
  const cols = n <= 3 ? n : n <= 6 ? 3 : 5
  const rows = Math.ceil(n / cols)
  const w = cols * DOT_GAP + 4
  const h = rows * DOT_GAP + 4
  const dots = Array.from({ length: n }, (_, i) => {
    const cx = 2 + DOT_GAP / 2 + (i % cols) * DOT_GAP
    const cy = 2 + DOT_GAP / 2 + Math.floor(i / cols) * DOT_GAP
    return `<circle cx="${cx}" cy="${cy}" r="${DOT_R}"/>`
  }).join('')
  return `<svg class="dots-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true" fill="#1865F2">${dots}</svg>`
}

export function starSolid(size = 22, filled = true): string {
  const fill = filled ? '#f5a623' : '#d5d9e0'
  return `<svg class="star-solid" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="m12 2.8 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.6l-5.8 3.1 1.1-6.5L2.6 9.6l6.5-.9z" fill="${fill}"/></svg>`
}

export function starRow(earned: number, total = 3): string {
  return Array.from({ length: total }, (_, i) => starSolid(40, i < earned)).join('')
}

/** First letters of up to two words, for the monogram avatar. */
export function initials(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => Array.from(w)[0] ?? '')
    .join('')
  return letters ? letters.toUpperCase() : '?'
}

/** Round monogram avatar; `accent` is one of the AVATAR_COLORS names. */
export function monogram(name: string, accent: string, size = 48): string {
  return `<span class="avatar av--${esc(accent)}" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.4)}px" aria-hidden="true">${esc(initials(name))}</span>`
}

const EXTRA_ICONS = {
  speaker: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  cloud: '<path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5 4 4 0 0 1 17.5 18z"/>',
  trophy: '<path d="M8 4h8v6a4 4 0 0 1-8 0z"/><path d="M8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4"/><path d="M12 14v4M8 20h8"/>',
  del: '<path d="M9 5h11v14H9l-6-7z"/><path d="m13 9 4 6m0-6-4 6"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.8 16a5 5 0 0 1 6.4 0"/><circle cx="12" cy="19" r=".8"/>',
} as const

export type ExtraIcon = keyof typeof EXTRA_ICONS

export function extraIcon(name: ExtraIcon, size = 22): string {
  return `<svg class="icon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${EXTRA_ICONS[name]}</svg>`
}

/** Round lock badge for locked tiles and paused screens. */
export function lockBadge(size = 56): string {
  const inner = Math.round(size * 0.5)
  return `<span class="lock-badge" style="width:${size}px;height:${size}px" aria-hidden="true"><svg viewBox="0 0 24 24" width="${inner}" height="${inner}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span>`
}
