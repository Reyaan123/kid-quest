import type { Video } from '../logic/types'
import { isEmbedBlockedError, thumbnailUrl } from '../logic/youtube'
import type { App, Cleanup } from './app'
import { icon } from '../shared/art'
import { esc, html } from '../shared/dom'
import { mountFunShell } from './funShell'
import { lockBadge } from './kidArt'

const PLAYING = 1
const API_URL = 'https://www.youtube.com/iframe_api'
const API_TIMEOUT_MS = 10_000

interface YTPlayer {
  pauseVideo(): void
  destroy(): void
}
interface YTNamespace {
  Player: new (
    el: HTMLElement,
    options: {
      host: string
      videoId: string
      width: string
      height: string
      playerVars: Record<string, number | string>
      events: { onStateChange: (e: { data: number }) => void; onError: (e: { data: number }) => void }
    },
  ) => YTPlayer
}
type YTWindow = Window & { YT?: YTNamespace & { loaded?: number }; onYouTubeIframeAPIReady?: () => void }

/** Everyone waiting for YouTube's script; resolved by its one global ready callback. */
const waiters: Array<(loaded: boolean) => void> = []
let scriptTag: HTMLScriptElement | null = null

const apiReady = (w: YTWindow): YTNamespace | null => (w.YT?.Player && w.YT.loaded ? w.YT : null)

/** Adds YouTube's IFrame API script once. A late ready callback still wakes later callers. */
function ensureScript(w: YTWindow): void {
  if (scriptTag) return
  const previous = w.onYouTubeIframeAPIReady
  w.onYouTubeIframeAPIReady = () => {
    previous?.()
    waiters.splice(0).forEach((wake) => wake(true))
  }
  const script = document.createElement('script')
  script.src = API_URL
  script.async = true
  script.onerror = () => {
    script.remove()
    scriptTag = null
    waiters.splice(0).forEach((wake) => wake(false))
  }
  scriptTag = script
  document.head.append(script)
}

/** Loads YouTube's official IFrame API (one script tag, however many times this is called). */
function loadYouTubeApi(): Promise<YTNamespace> {
  const w = window as YTWindow
  const ready = apiReady(w)
  if (ready) return Promise.resolve(ready)
  return new Promise<YTNamespace>((resolve, reject) => {
    const wake = (loaded: boolean) => {
      window.clearTimeout(timeout)
      const api = loaded ? (apiReady(w) ?? w.YT) : undefined
      if (api) resolve(api)
      else reject(new Error('YouTube could not be reached'))
    }
    const timeout = window.setTimeout(() => {
      const at = waiters.indexOf(wake)
      if (at >= 0) waiters.splice(at, 1)
      reject(new Error('YouTube did not load'))
    }, API_TIMEOUT_MS)
    waiters.push(wake)
    ensureScript(w)
  })
}

export function renderVideoList(app: App): Cleanup {
  const shell = mountFunShell(app, { title: 'Videos', isActive: () => false })
  const { videos } = app.store.model()
  if (videos.length === 0) {
    shell.body.append(
      html(`<div class="card empty">${lockBadge(56)}<h2>No videos yet</h2><p class="muted">Ask a parent to add some.</p></div>`),
    )
    return shell.stop
  }
  const grid = html(`
    <div class="video-grid">
      ${videos
        .map(
          (v, i) => `
        <button class="video-card" data-index="${i}">
          <img src="${esc(thumbnailUrl(v.id))}" alt="" loading="lazy" />
          <span class="video-play" aria-hidden="true">${icon('play', 22)}</span>
          <span class="video-title">${esc(v.title)}</span>
        </button>`,
        )
        .join('')}
    </div>`)
  grid.querySelectorAll<HTMLButtonElement>('.video-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const video = videos[Number(btn.dataset.index)]
      if (video) app.go({ name: 'player', video })
    })
  })
  shell.body.append(grid)
  return shell.stop
}

export function renderPlayer(app: App, video: Video): Cleanup {
  let playing = false
  let player: YTPlayer | null = null
  let disposed = false
  const shell = mountFunShell(app, {
    title: video.title,
    isActive: () => playing,
    onTimeUp: () => {
      playing = false
      player?.pauseVideo()
    },
    onBack: () => app.go({ name: 'videos' }),
    onSuspend: () => {
      playing = false
      player?.pauseVideo()
    },
  })
  const frame = html(`<div class="player-frame"><div class="player-slot"></div><p class="player-note">Loading video…</p></div>`)
  shell.body.append(frame)
  const slot = frame.querySelector<HTMLElement>('.player-slot')
  const note = frame.querySelector<HTMLElement>('.player-note')

  const showProblem = (message: string) => {
    if (note) {
      note.textContent = message
      note.classList.add('is-problem')
    }
  }

  loadYouTubeApi()
    .then((YT) => {
      if (disposed || !slot) return
      player = new YT.Player(slot, {
        host: 'https://www.youtube-nocookie.com',
        videoId: video.id,
        width: '100%',
        height: '100%',
        playerVars: { rel: 0, playsinline: 1, modestbranding: 1, fs: 0, iv_load_policy: 3 },
        events: {
          onStateChange: (e) => {
            playing = e.data === PLAYING
            note?.classList.add('is-hidden')
          },
          onError: (e) => {
            playing = false
            showProblem(
              isEmbedBlockedError(e.data)
                ? 'This video can’t play here. Ask a parent to pick another one.'
                : 'Oops, this video had a hiccup. Try another one!',
            )
          },
        },
      })
    })
    .catch(() => showProblem('Videos need the internet. Check the Wi-Fi and try again.'))

  return () => {
    disposed = true
    shell.stop()
    player?.destroy()
  }
}
