import { ChevronRight, icon, type IconNode } from '../icons'
import { esc } from '../dom'
import { attrs, cx, isKidApp, type Attrs } from './attrs'

export type Subject = 'math' | 'words' | 'reading' | 'logic'

/** Icon square: neutral, or tinted by subject. Size 40 (parent), 44, 48 (child rows), 56 (games). */
export function iconSquare(glyph: IconNode, opts: { subject?: Subject; size?: 40 | 44 | 48 | 56; iconSize?: number } = {}): string {
  const size = opts.size ?? 44
  const iconSize = opts.iconSize ?? (size >= 48 ? 28 : 24)
  const cls = cx('square', size !== 44 && `square--${size}`, opts.subject && `square--${opts.subject}`)
  return `<span class="${cls}" aria-hidden="true">${icon(glyph, { size: iconSize })}</span>`
}

export interface ListRowOptions {
  title: string
  sub?: string
  /** Trusted markup: icon(), iconSquare() or monogram(). */
  lead?: string
  /**
   * Trusted markup: chip(), a value, a status. Never put a control here when the row itself is
   * a link or button (nested interactive content); use a plain row for switches.
   */
  trail?: string
  /** Plain text value shown at the trailing edge. */
  value?: string
  /** Navigation: renders an <a> with a trailing chevron. */
  href?: string
  /** Action: renders a <button>. Ignored when href is set. */
  action?: boolean
  chevron?: boolean
  selected?: boolean
  attrs?: Attrs
  className?: string
}

/** DESIGN 13.8. Whole row is one link/button when it navigates. */
export function listRow(o: ListRowOptions): string {
  const interactive = o.href !== undefined || o.action === true
  const chevron = o.chevron ?? o.href !== undefined
  const lead = o.lead ? `<span class="list-row__lead">${o.lead}</span>` : ''
  const sub = o.sub ? `<span class="list-row__sub">${esc(o.sub)}</span>` : ''
  const value = o.value !== undefined ? `<span class="list-row__value">${esc(o.value)}</span>` : ''
  const chev = chevron ? icon(ChevronRight, { size: 14, className: 'icon--chevron' }) : ''
  const trailInner = `${value}${o.trail ?? ''}${chev}`
  const trail = trailInner ? `<span class="list-row__trail">${trailInner}</span>` : ''
  // __main spans text + trail so the hairline separator starts at the text, as in iOS.
  const body = `${lead}<span class="list-row__main"><span class="list-row__text"><span class="list-row__title">${esc(o.title)}</span>${sub}</span>${trail}</span>`
  const cls = cx('list-row', interactive && 'list-row--action', o.selected && 'list-row--selected', o.className)
  if (o.href !== undefined) return `<a${attrs({ class: cls, href: o.href, ...o.attrs })}>${body}</a>`
  if (o.action) return `<button${attrs({ type: 'button', class: cls, ...o.attrs })}>${body}</button>`
  return `<div${attrs({ class: cls, ...o.attrs })}>${body}</div>`
}

/** A <ul> of rows with dividers between them. Items are trusted markup (listRow output). */
export function list(items: string[], opts: { label?: string; className?: string } = {}): string {
  return `<ul${attrs({ class: cx('list', opts.className), role: 'list', 'aria-label': opts.label })}>${items
    .map((item) => `<li>${item}</li>`)
    .join('')}</ul>`
}

export interface SectionHeaderOptions {
  title: string
  id?: string
  /** Optional trailing quiet link. */
  link?: { label: string; href: string }
  level?: 2 | 3
}

/** DESIGN 13.9. 32 px above (via .section), 12 px below. */
export function sectionHeader(o: SectionHeaderOptions): string {
  const tag = `h${o.level ?? 2}`
  const link = o.link
    ? `<a${attrs({ class: 'btn btn--quiet btn--flush', href: o.link.href })}><span class="btn__label">${esc(o.link.label)}</span></a>`
    : ''
  return `<div class="section-header"><${tag}${attrs({ class: 'section-header__title', id: o.id })}>${esc(o.title)}</${tag}>${link}</div>`
}

/** Grouped-list header ("Waiting for you"): footnote, secondary, sentence case, never uppercase. */
export function sectionLabel(text: string, id?: string): string {
  return `<span${attrs({ class: 'section-label', id })}>${esc(text)}</span>`
}

/** Grouped-list footer: help text under a group. */
export function sectionFooter(text: string, id?: string): string {
  return `<span${attrs({ class: 'section-footer', id })}>${esc(text)}</span>`
}

/** Panel: an inset-grouped cell (surface on the grouped background), no border, no shadow. */
export function panel(inner: string, opts: { tone?: 'default' | 'jar'; flush?: boolean; label?: string; tag?: 'section' | 'div' } = {}): string {
  const tag = opts.tag ?? 'div'
  const cls = cx('panel', opts.tone === 'jar' && 'panel--jar', opts.flush && 'panel--flush')
  return `<${tag}${attrs({ class: cls, 'aria-label': opts.label, role: opts.label && tag === 'div' ? 'region' : undefined })}>${inner}</${tag}>`
}

/** In-content page header: title + optional trailing meta (trusted markup). */
export function pageHeader(title: string, trailing = ''): string {
  return `<header class="page-header"><h1 class="page-header__title" tabindex="-1">${esc(title)}</h1>${trailing ? `<div class="page-header__meta">${trailing}</div>` : ''}</header>`
}

/** Trailing row icon sized for the current app (24 parent rows / 28 child squares). */
export function rowIcon(glyph: IconNode): string {
  return icon(glyph, { size: isKidApp() ? 28 : 24 })
}
