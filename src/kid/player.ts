/** Video player (K6, DESIGN 15.8): lite facade until tapped, youtube-nocookie, spends only while PLAYING. */
import { isEmbedBlockedError, thumbnailUrl } from '../logic/youtube'
import type { Video } from '../logic/types'
import { esc, find, html } from '../shared/dom'
import { CirclePlay, icon, TriangleAlert, WifiOff } from '../shared/icons'
import { sound } from '../shared/sound'
import { emptyState, list, listRow } from '../shared/ui'
import type { App, Cleanup } from './app'
import { mountFunShell } from './funShell'
import { loadYouTubeApi, PLAYING, type YTPlayer } from './youtube'

const MORE = 8

function facade(v: Video): string {
  return `
    <button type="button" class="kid-facade" data-facade aria-label="Play ${esc(v.title)}">
      <img src="${esc(thumbnailUrl(v.id))}" alt="" width="640" height="360" decoding="async" />
      <span class="kid-facade__play">${icon(CirclePlay, { size: 36 })}</span>
    </button>`
}

function moreVideos(app: App, current: Video): string {
  const others = app.store.model().videos.filter((v) => v.id !== current.id).slice(0, MORE)
  if (others.length === 0) return ''
  const rows = others.map((v) =>
    listRow({ title: v.title, lead: `<img class="kid-more__thumb" src="${esc(thumbnailUrl(v.id))}" alt="" loading="lazy" width="96" height="54" />`, action: true, attrs: { 'data-more': v.id } }),
  )
  return `<section class="section kid-more" aria-labelledby="more-h"><h2 class="k-h2 section-header" id="more-h">More videos</h2>${list(rows)}</section>`
}

const PROBLEMS = {
  offline: { icon: WifiOff, title: 'Videos need the internet.', line: 'Connect to Wi-Fi, then try again.' },
  blocked: { icon: TriangleAlert, title: 'This video can’t play here.', line: 'Ask a grown-up to pick a different one.' },
  error: { icon: TriangleAlert, title: 'This video didn’t load.', line: 'Try a different one.' },
} as const

export function renderPlayer(app: App, video: Video): Cleanup {
  let playing = false
  let player: YTPlayer | null = null
  let disposed = false
  const setPlaying = (on: boolean) => {
    playing = on
    sound.setVideoPlaying(on)
  }
  const shell = mountFunShell(app, {
    title: video.title,
    kind: 'video',
    ref: video.id,
    isActive: () => playing,
    onSuspend: () => {
      setPlaying(false)
      player?.pauseVideo()
    },
  })
  const stage = html(`<div class="kid-stage"><div class="kid-stage__frame" data-stage>${facade(video)}</div><p class="k-small ink-2 kid-stage__note" role="status" data-note></p></div>`)
  shell.body.append(stage)
  shell.body.insertAdjacentHTML('beforeend', moreVideos(app, video))
  const slot = find(stage, '[data-stage]')
  const note = find(stage, '[data-note]')

  const problem = (kind: keyof typeof PROBLEMS) => {
    setPlaying(false)
    const p = PROBLEMS[kind]
    slot.classList.add('is-problem')
    slot.innerHTML = emptyState({ icon: p.icon, title: p.title, line: p.line })
    note.textContent = ''
  }

  const start = () => {
    if (!navigator.onLine) return problem('offline')
    note.textContent = 'Loading video…'
    const host = document.createElement('div')
    host.className = 'kid-stage__player'
    loadYouTubeApi()
      .then((YT) => {
        if (disposed) return
        slot.replaceChildren(host)
        player = new YT.Player(host, {
          host: 'https://www.youtube-nocookie.com',
          videoId: video.id,
          width: '100%',
          height: '100%',
          playerVars: { autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1, fs: 0, iv_load_policy: 3 },
          events: {
            onReady: () => {
              note.textContent = ''
              player?.playVideo()
            },
            onStateChange: (e) => {
              note.textContent = ''
              setPlaying(e.data === PLAYING && app.store.model().playState.canPlay)
            },
            onError: (e) => problem(isEmbedBlockedError(e.data) ? 'blocked' : 'error'),
          },
        })
      })
      .catch(() => problem(navigator.onLine ? 'error' : 'offline'))
  }

  slot.querySelector('[data-facade]')?.addEventListener('click', start, { once: true })
  const onMore = (e: Event) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-more]')?.dataset.more
    const next = app.store.model().videos.find((v) => v.id === id)
    if (next) app.go({ name: 'player', video: next })
  }
  shell.body.addEventListener('click', onMore)

  return () => {
    disposed = true
    setPlaying(false)
    shell.body.removeEventListener('click', onMore)
    shell.stop()
    try {
      player?.destroy()
    } catch {
      /* already gone */
    }
  }
}
