/**
 * Videos (P12, DESIGN 14.11): the curated library (only ids verified against YouTube) and the
 * child's own list. Paste any YouTube link to add it with its real title. Thumbnails only, never
 * an iframe here. Removing is immediate with Undo.
 */
import { esc } from '../../shared/dom'
import { Clapperboard, Trash2, TriangleAlert, icon } from '../../shared/icons'
import { bindRadioGroup, bindSwitch, button, emptyState, iconButton, sectionFooter, sectionLabel, segmented, setBusy, showToast, switchRow, textField } from '../../shared/ui'
import { parseVideoId, thumbnailUrl } from '../../logic/youtube'
import * as api from '../data/api'
import type { Video } from '../lib/model'
import { BAND_NAMES } from '../lib/rules'
import { LIBRARY, MAX_VIDEOS, addVideo, libraryGroups, removeVideo, restoreVideo } from '../lib/videos'
import { setCard, videoCard } from './parts/videoCard'
import type { ChildMount } from './child'
import { backLink, header } from './common'

type Tab = 'library' | 'added'

export const mountChildVideos: ChildMount = (host, _session, child, scope) => {
  let videos: Video[] = [...child.videos]
  let tab: Tab = LIBRARY.length ? 'library' : 'added'
  let allLevels = false
  let highlight: string | null = null

  host.innerHTML =
    backLink(child.nickname, `#child/${child.id}`) +
    header('Videos', `<span class="tnum" data-count></span>`) +
    `<div data-tabs></div><div data-body></div>` +
    `<section class="section pp-group">${sectionLabel('Add your own')}` +
    `<form class="pp-paste" data-paste novalidate>` +
    textField({ id: 'video-url', label: 'YouTube link', name: 'url', type: 'url', inputmode: 'url', autocomplete: 'off', placeholder: 'youtube.com/watch?v=…' }) +
    button({ label: 'Add', type: 'submit', attrs: { 'data-add': '' } }) +
    `</form><p class="pp-paste__error" data-paste-error role="alert" hidden></p>` +
    sectionFooter('Copy the link from the video’s Share button. Only that video plays, never YouTube’s suggestions.') +
    `</section>`

  // Saves run one after another and each one starts from the latest list, so quick taps on
  // several tiles never overwrite each other (review finding 6).
  let chain: Promise<unknown> = Promise.resolve()
  const save = (make: (current: Video[]) => Video[]): Promise<boolean> => {
    const run = chain.then(async () => {
      const next = make(videos)
      const r = await api.updateChild(child.id, { videos: next })
      if (!r.ok) {
        showToast(r.code === 'network' ? 'You’re offline. Connect to change videos.' : 'Couldn’t save the video list. Try again.')
        return false
      }
      videos = next
      return true
    })
    chain = run.catch(() => false)
    return run
  }

  const drawTabs = () => {
    const count = host.querySelector('[data-count]')
    if (count) count.textContent = `${videos.length} of ${MAX_VIDEOS}`
    const tabs = host.querySelector<HTMLElement>('[data-tabs]')
    if (!tabs) return
    tabs.innerHTML = LIBRARY.length
      ? segmented({ label: 'Show', value: tab, options: [{ value: 'library', label: 'Library' }, { value: 'added', label: `Added (${videos.length})` }], className: 'pp-video-tabs' })
      : ''
    const group = tabs.querySelector<HTMLElement>('[role="radiogroup"]')
    if (group) scope.add(bindRadioGroup(group, (v) => ((tab = v as Tab), drawTabs(), drawBody())))
  }

  const libraryBody = (): string => {
    const ids = new Set(videos.map((v) => v.id))
    const groups = libraryGroups(allLevels ? null : child.rules.difficulty)
    const toggle =
      `<ul class="list" role="list"><li><div class="list-row pp-alllevels">${switchRow({ id: 'all-levels', label: 'Show all grades', checked: allLevels })}</div></li></ul>` +
      sectionFooter(allLevels ? 'Showing every video in the library.' : `Showing videos for grades ${BAND_NAMES[child.rules.difficulty]}. Tap a video to add or remove it.`)
    const sections = groups.map((g) => `<section class="section"><h2 class="section-header__title pp-vgroup">${esc(g.category)}</h2><ul class="pp-vgrid" role="list">${g.videos.map((v) => videoCard(v, ids.has(v.id))).join('')}</ul></section>`).join('')
    return toggle + (sections || `<p class="ink-2">No library videos for these grades yet.</p>`)
  }

  const addedBody = (): string => {
    if (videos.length === 0) return emptyState({ icon: Clapperboard, title: 'No videos yet', line: 'Pick some from the library, or add a YouTube link below.' })
    return `<ul class="list pp-vlist" role="list">${videos
      .map(
        (v) =>
          `<li><div class="list-row${v.id === highlight ? ' pp-new' : ''}"><span class="list-row__lead"><img class="pp-thumb" src="${esc(thumbnailUrl(v.id))}" alt="" loading="lazy" width="96" height="54"></span>` +
          `<span class="list-row__main"><span class="list-row__text"><span class="list-row__title">${esc(v.title)}</span>${LIBRARY.find((x) => x.id === v.id)?.channel ? `<span class="list-row__sub">${esc(LIBRARY.find((x) => x.id === v.id)?.channel ?? '')}</span>` : ''}</span>` +
          `<span class="list-row__trail">${iconButton({ icon: Trash2, label: `Remove ${v.title}`, attrs: { 'data-remove': v.id } })}</span></span></div></li>`,
      )
      .join('')}</ul>`
  }

  const drawBody = () => {
    const body = host.querySelector<HTMLElement>('[data-body]')
    if (!body) return
    body.innerHTML = tab === 'library' && LIBRARY.length ? libraryBody() : addedBody()
    const all = body.querySelector<HTMLElement>('.pp-alllevels')
    if (all) scope.add(bindSwitch(all, (on) => ((allLevels = on), drawBody(), body.querySelector<HTMLElement>('#all-levels')?.focus())))
  }

  const pasteError = (text: string) => {
    const el = host.querySelector<HTMLElement>('[data-paste-error]')
    if (!el) return
    el.innerHTML = text ? `${icon(TriangleAlert, { size: 16 })}<span>${esc(text)}</span>` : ''
    el.hidden = !text
  }

  const onPaste = async () => {
    const input = host.querySelector<HTMLInputElement>('#video-url')
    const btn = host.querySelector<HTMLElement>('[data-add]')
    const id = parseVideoId(input?.value ?? '')
    if (!id) return pasteError('That doesn’t look like a YouTube link. Copy the address from the video’s Share button.')
    if (videos.some((v) => v.id === id)) return pasteError('That video is already on the list.')
    pasteError('')
    if (btn?.getAttribute('aria-busy') === 'true') return
    if (btn) setBusy(btn, true)
    const title = await api.videoTitle(id)
    const next = addVideo(videos, { id, title })
    if ('error' in next) {
      if (btn) setBusy(btn, false)
      return pasteError(next.error)
    }
    const ok = await save((cur) => {
      const r = addVideo(cur, { id, title })
      return 'error' in r ? cur : r.videos
    })
    if (btn) setBusy(btn, false)
    if (!ok || scope.dead) return
    if (input) input.value = ''
    highlight = id
    tab = 'added'
    drawTabs()
    drawBody()
    showToast(`Added “${title}”.`)
  }

  const toggleLibrary = async (btn: HTMLElement) => {
    const id = btn.dataset.lib ?? ''
    const item = LIBRARY.find((v) => v.id === id)
    if (!item) return
    const on = btn.getAttribute('aria-pressed') === 'true'
    const next = on ? removeVideo(videos, id) : addVideo(videos, { id, title: item.title })
    if (!Array.isArray(next) && 'error' in next) return showToast(next.error)
    setBusy(btn, true)
    const ok = await save((cur) => {
      if (on) return removeVideo(cur, id)
      const r = addVideo(cur, { id, title: item.title })
      return 'error' in r ? cur : r.videos
    })
    setBusy(btn, false)
    if (!ok) return
    setCard(btn, !on)
    drawTabs()
  }

  const onRemove = async (id: string) => {
    const index = videos.findIndex((v) => v.id === id)
    const video = videos[index]
    if (!video) return
    if (!(await save((cur) => removeVideo(cur, id)))) return
    drawTabs()
    drawBody()
    showToast(`Removed “${video.title}”.`, {
      action: {
        label: 'Undo',
        onClick: () =>
          void save((cur) => restoreVideo(cur, video, index)).then((ok) => {
            if (!ok || scope.dead) return
            drawTabs()
            drawBody()
            showToast(`Put back “${video.title}”.`)
          }),
      },
      duration: 5000,
    })
  }

  scope.listen(host, 'submit', (e) => {
    e.preventDefault()
    void onPaste()
  })
  scope.listen(host, 'click', (e) => {
    const t = e.target as HTMLElement
    const lib = t.closest<HTMLElement>('[data-lib]')
    if (lib && lib.getAttribute('aria-busy') !== 'true') void toggleLibrary(lib)
    const rm = t.closest<HTMLElement>('[data-remove]')
    if (rm) void onRemove(rm.dataset.remove ?? '')
  })
  drawTabs()
  drawBody()
}
