import type { Video } from '../logic/types'
import { isEmbedBlockedError, thumbnailUrl } from '../logic/youtube'
import type { App, Cleanup } from './app'
import { esc, html } from './dom'
import { mountFunShell } from './funShell'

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

let apiPromise: Promise<YTNamespace> | null = null

/** Loads YouTube's official IFrame API once. */
function loadYouTubeApi(): Promise<YTNamespace> {
  const w = window as YTWindow
  if (w.YT?.Player && w.YT.loaded) return Promise.resolve(w.YT)
  if (apiPromise) return apiPromise
  apiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('YouTube did not load')), API_TIMEOUT_MS)
    w.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout)
      if (w.YT) resolve(w.YT)
      else reject(new Error('YouTube API missing'))
    }
    const script = document.createElement('script')
    script.src = API_URL
    script.async = true
    script.onerror = () => {
      window.clearTimeout(timeout)
      reject(new Error('YouTube could not be reached'))
    }
    document.head.append(script)
  }).catch((err: unknown) => {
    apiPromise = null
    throw err
  })
  return apiPromise
}

export function renderVideoList(app: App): Cleanup {
  const shell = mountFunShell(app, { title: 'Videos', isActive: () => false })
  const { videos } = app.getState()
  if (videos.length === 0) {
    shell.body.append(
      html(`<div class="empty"><div class="result-emoji">📺</div><h2>No videos yet</h2><p>Ask a grown-up to add some in the Grown-ups area.</p></div>`),
    )
    return shell.stop
  }
  const grid = html(`
    <div class="video-grid">
      ${videos
        .map(
          (v, i) => `
        <button class="video-card" data-index="${i}" style="--i:${i}">
          <img src="${esc(thumbnailUrl(v.id))}" alt="" loading="lazy" />
          <span class="video-play" aria-hidden="true">▶</span>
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
                ? 'This video can’t play here. Ask a grown-up to pick another one. 🙈'
                : 'Oops, this video had a hiccup. Try another one!',
            )
          },
        },
      })
    })
    .catch(() => showProblem('Videos need the internet. Check the Wi-Fi and try again! 📶'))

  return () => {
    disposed = true
    shell.stop()
    player?.destroy()
  }
}
