import { esc } from '../shared/dom'

export interface SectionDef {
  id: string
  title: string
  lede?: string
  render: () => string
  /** Wire behaviour after the markup is in the page. */
  bind?: (root: HTMLElement) => void
}

export function section(def: SectionDef): string {
  const lede = def.lede ? `<p class="sg-lede">${esc(def.lede)}</p>` : ''
  return `<section class="sg-section" id="${esc(def.id)}" aria-labelledby="${esc(def.id)}-h"><h2 id="${esc(def.id)}-h">${esc(def.title)}</h2>${lede}${def.render()}</section>`
}

export function sub(title: string, inner: string): string {
  return `<div class="sg-sub"><h3>${esc(title)}</h3>${inner}</div>`
}

export function grid(items: string[], wide = false): string {
  return `<div class="${wide ? 'sg-grid sg-grid--wide' : 'sg-grid'}">${items.join('')}</div>`
}

/** One specimen with a caption that names the state. `markup` is trusted. */
export function demo(caption: string, markup: string, column = false): string {
  return `<figure class="sg-demo"><div class="${column ? 'sg-demo__stage sg-demo__stage--col' : 'sg-demo__stage'}">${markup}</div><figcaption>${esc(caption)}</figcaption></figure>`
}

/** Delegated click handler for elements with data-sg="<action>". */
export function onAction(root: HTMLElement, action: string, fn: (el: HTMLElement) => void): void {
  root.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>(`[data-sg="${action}"]`)
    if (el && root.contains(el)) fn(el)
  })
}
