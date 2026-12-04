/** YouTube IFrame API loader. The script is added on the first tap of a video, never before (K6.1). */
export const ENDED = 0
export const PLAYING = 1
export const PAUSED = 2
export const BUFFERING = 3
export const CUED = 5
const API_URL = 'https://www.youtube.com/iframe_api'
const API_TIMEOUT_MS = 10_000

export interface YTPlayer {
  playVideo(): void
  pauseVideo(): void
  mute(): void
  unMute(): void
  seekTo(seconds: number, allowSeekAhead: boolean): void
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number
  getIframe(): HTMLIFrameElement
  destroy(): void
}

export interface YTNamespace {
  Player: new (
    el: HTMLElement,
    options: {
      host: string
      videoId: string
      width: string
      height: string
      playerVars: Record<string, number | string>
      events: { onReady?: () => void; onStateChange: (e: { data: number }) => void; onError: (e: { data: number }) => void }
    },
  ) => YTPlayer
}

type YTWindow = Window & { YT?: YTNamespace & { loaded?: number }; onYouTubeIframeAPIReady?: () => void }

/** Everyone waiting for YouTube's script; resolved by its one global ready callback. */
const waiters: Array<(loaded: boolean) => void> = []
let scriptTag: HTMLScriptElement | null = null

const apiReady = (w: YTWindow): YTNamespace | null => (w.YT?.Player && w.YT.loaded ? w.YT : null)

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

/** Loads the official IFrame API (one script tag, however many times this is called). */
export function loadYouTubeApi(): Promise<YTNamespace> {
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
