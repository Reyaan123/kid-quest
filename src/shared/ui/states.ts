import { icon, TriangleAlert, WifiOff, type IconNode } from '../icons'
import { esc } from '../dom'
import { attrs } from './attrs'
import { button } from './button'

export interface EmptyStateOptions {
  icon: IconNode
  title: string
  line?: string
  /** One optional secondary button. */
  action?: { label: string; attrs?: Record<string, string> }
}

/** DESIGN 13.14. Left-aligned, never an illustration. */
export function emptyState(o: EmptyStateOptions): string {
  const line = o.line ? `<p class="empty__line">${esc(o.line)}</p>` : ''
  const action = o.action ? button({ label: o.action.label, variant: 'secondary', attrs: o.action.attrs }) : ''
  return `<div class="empty"><span class="empty__square" aria-hidden="true">${icon(o.icon, { size: 24 })}</span><div><h3 class="empty__title">${esc(o.title)}</h3>${line}</div>${action}</div>`
}

export interface BannerOptions {
  kind: 'offline' | 'error'
  text: string
  /** Error banners get a trailing "Try again" quiet button. */
  retryLabel?: string
  retryAttrs?: Record<string, string>
}

/** DESIGN 13.13 banner. Offline is a status, error is an alert. */
export function banner(o: BannerOptions): string {
  const glyph = icon(o.kind === 'offline' ? WifiOff : TriangleAlert, { size: 16 })
  const retry =
    o.kind === 'error'
      ? button({ label: o.retryLabel ?? 'Try again', variant: 'quiet', size: 'S', attrs: o.retryAttrs })
      : ''
  const role = o.kind === 'error' ? 'alert' : 'status'
  return `<div class="banner banner--${o.kind}" role="${role}">${glyph}<span class="banner__text">${esc(o.text)}</span>${retry}</div>`
}

export interface DemoStripOptions {
  text: string
  actions: Array<{ label: string; attrs?: Record<string, string> }>
}

/** Demo strip: "Demo · Sample family, saved only in this browser · Reset · Exit demo". */
export function demoStrip(o: DemoStripOptions): string {
  const actions = o.actions
    .map((a) => `<button${attrs({ type: 'button', class: 'demo-strip__action', ...a.attrs })}>${esc(a.label)}</button>`)
    .join('')
  return `<div class="demo-strip" role="region" aria-label="Demo mode"><span class="demo-strip__text">${esc(o.text)}</span>${actions}</div>`
}

export type SkeletonShape =
  | { kind: 'line'; width?: number }
  | { kind: 'stat'; width?: number }
  | { kind: 'circle'; size?: number }
  | { kind: 'block'; height?: number }

/** One static skeleton block sized like the content it stands in for. */
export function skeleton(shape: SkeletonShape): string {
  switch (shape.kind) {
    case 'line':
      return `<span class="skeleton skeleton--line" style="--w:${shape.width ?? 80}%"></span>`
    case 'stat':
      return `<span class="skeleton skeleton--stat" style="--w:${shape.width ?? 4}ch"></span>`
    case 'circle':
      return `<span class="skeleton skeleton--circle" style="--size:${shape.size ?? 40}px"></span>`
    case 'block':
      return `<span class="skeleton skeleton--block" style="--h:${shape.height ?? 120}px"></span>`
  }
}

/** A region that is aria-busy with a visually hidden "Loading". `inner` is skeleton markup. */
export function skeletonRegion(inner: string, label = 'Loading'): string {
  return `<div class="skeleton-region" aria-busy="true" data-pending><span class="visually-hidden">${esc(label)}</span><div aria-hidden="true">${inner}</div></div>`
}

export const SKELETON_DELAY_MS = 150

/**
 * Shows a skeleton only if loading takes longer than 150 ms (avoids flashes).
 * Mount the skeletonRegion() markup first; this reveals it after the delay. Call the returned
 * function when data arrives (it cancels the reveal if it has not happened yet).
 */
export function revealSkeletonAfterDelay(region: HTMLElement, delay = SKELETON_DELAY_MS): () => void {
  const timer = window.setTimeout(() => region.removeAttribute('data-pending'), delay)
  return () => window.clearTimeout(timer)
}
