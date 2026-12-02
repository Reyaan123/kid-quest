import { icon } from '../shared/art'
import type { ChildRow } from '../shared/backend'
import { esc, find, toast } from '../shared/dom'
import { parseVideoId, thumbnailUrl, watchUrl } from '../logic/youtube'
import { sanitizeVideos } from '../logic/store'
import type { Video } from '../logic/types'
import { updateChild } from './api'
import { addVideo, removeVideo, titleFromOembed } from './videos'
import { emptyNote, failed, field, onAction, onSubmit, str } from './ui'

const OEMBED_TIMEOUT_MS = 4000

/** Best-effort title lookup; any failure just means the generic title. */
async function fetchTitle(id: string): Promise<string> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), OEMBED_TIMEOUT_MS)
  try {
    const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(id))}`
    const res = await fetch(url, { signal: controller.signal })
    return res.ok ? titleFromOembed(await res.json()) : 'Video'
  } catch {
    return 'Video'
  } finally {
    window.clearTimeout(timer)
  }
}

function rowMarkup(v: Video): string {
  return `<div class="list-item"><img class="thumb" src="${esc(thumbnailUrl(v.id))}" alt="" loading="lazy" referrerpolicy="no-referrer">
    <div class="grow"><div class="title">${esc(v.title)}</div></div>
    <button class="icon-btn" type="button" data-action="rm" data-id="${esc(v.id)}" aria-label="Remove ${esc(v.title)}">${icon('trash', 18)}</button></div>`
}

export function mountVideos(el: HTMLElement, child: ChildRow): void {
  let videos: Video[] = sanitizeVideos(child.videos)
  el.innerHTML = `<div><h2>Videos</h2><p class="muted small">Only these YouTube videos can be watched with earned time.</p></div>
    <div class="list" id="vlist"></div>
    <form class="stack" id="vadd" novalidate>
      ${field('Add a YouTube link', '<input name="link" type="text" inputmode="url" placeholder="https://youtu.be/...">')}
      <div><button class="btn btn--green btn--sm" type="submit">Add video</button></div></form>`
  const list = find(el, '#vlist')
  const draw = () => {
    list.innerHTML = videos.length ? videos.map(rowMarkup).join('') : emptyNote('No videos yet.')
    list.classList.toggle('list', videos.length > 0)
  }
  /** Saves run one at a time, each built from the latest list (after any earlier save finished). */
  let queue: Promise<unknown> = Promise.resolve()
  const mutate = (change: (current: Video[]) => Video[] | { error: string }): Promise<boolean> => {
    const run = queue.then(async () => {
      const next = change(videos)
      if (!Array.isArray(next)) {
        toast(next.error, 'warn')
        return false
      }
      const r = await updateChild(child.id, { videos: next })
      if (failed(r)) return false
      videos = sanitizeVideos(r.data.videos)
      draw()
      return true
    })
    queue = run.catch(() => undefined)
    return run
  }
  draw()

  onSubmit(find<HTMLFormElement>(el, '#vadd'), async (data) => {
    const id = parseVideoId(str(data, 'link'))
    if (!id) return void toast('That does not look like a YouTube link.', 'warn')
    const title = await fetchTitle(id)
    const saved = await mutate((current) => {
      const added = addVideo(current, { id, title })
      return 'error' in added ? { error: added.error } : added.videos
    })
    if (saved) {
      find<HTMLInputElement>(el, 'input[name="link"]').value = ''
      toast('Video added.', 'good')
    }
  })
  onAction(el, { rm: (b) => mutate((current) => removeVideo(current, b.dataset.id ?? '')) })
}
