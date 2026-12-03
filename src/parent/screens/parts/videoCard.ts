/** A library tile (DESIGN 14.11, v2): thumbnail, title, channel and length; the whole tile toggles. */
import { esc } from '../../../shared/dom'
import { Check, Plus, icon } from '../../../shared/icons'
import { thumbnailUrl } from '../../../logic/youtube'
import { videoMeta, type LibraryVideo } from '../../lib/videos'

export function videoCard(v: LibraryVideo, on: boolean): string {
  return (
    `<li><button type="button" class="pp-vcard" aria-pressed="${on}" data-lib="${esc(v.id)}">` +
    `<span class="pp-vcard__thumb"><img src="${esc(thumbnailUrl(v.id))}" alt="" loading="lazy" width="320" height="180">${markFor(on)}</span>` +
    `<span class="pp-vcard__title">${esc(v.title)}</span><span class="pp-vcard__meta">${esc(videoMeta(v))}</span></button></li>`
  )
}

export function markFor(on: boolean): string {
  return `<span class="pp-vcard__mark${on ? ' pp-vcard__mark--on' : ''}" aria-hidden="true">${icon(on ? Check : Plus, { size: 16 })}</span>`
}

/** Flip a tile after a save without re-rendering the grid (keeps focus and scroll). */
export function setCard(btn: HTMLElement, on: boolean): void {
  btn.setAttribute('aria-pressed', String(on))
  btn.querySelector('.pp-vcard__mark')?.replaceWith(document.createRange().createContextualFragment(markFor(on)))
}
