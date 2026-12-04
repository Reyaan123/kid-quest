/**
 * Video player (K6, DESIGN 15.8, child critique top-5 #1). The child can't leave to youtube.com:
 * - youtube-nocookie with controls=0, disablekb, fs=0, rel=0, modestbranding, no annotations;
 * - the iframe is inert and covered by our own shield, so YouTube's title, channel, "Watch later",
 *   "Share", logo and end-screen links can never be tapped or focused;
 * - our own play / pause and seek controls;
 * - on pause and at the end our own cover hides YouTube's suggestion grid; the end cover offers
 *   "Watch again" and the grown-up's other videos. Nothing ever opens a new window.
 * Time is spent only while the video is PLAYING (funShell).
 */
import { isEmbedBlockedError, thumbnailUrl } from '../logic/youtube'
import type { Video } from '../logic/types'
import { esc, find, html } from '../shared/dom'
import { icon, Pause, Play, RotateCw, TriangleAlert, VolumeX, WifiOff } from '../shared/icons'
import { sound } from '../shared/sound'
import { emptyState, list, listRow } from '../shared/ui'
import type { App, Cleanup } from './app'
import { report } from './errors'
import { mountFunShell } from './funShell'
import { playableVideos } from './play'
import { BUFFERING, ENDED, loadYouTubeApi, PAUSED, PLAYING, type YTPlayer } from './youtube'

const MORE = 8
const PROGRESS_MS = 500
/** If playback hasn't started this long after the player is ready, ask for a tap (iOS autoplay rules). */
const AUTOPLAY_GRACE_MS = 2500

const PLAYER_VARS = {
  autoplay: 1,
  controls: 0,
  disablekb: 1,
  fs: 0,
  rel: 0,
  modestbranding: 1,
  iv_load_policy: 3,
  playsinline: 1,
  cc_load_policy: 0,
} as const

type CoverKind = 'start' | 'paused' | 'ended' | 'loading'

const timeText = (s: number): string => {
  const t = Math.max(0, Math.floor(Number.isFinite(s) ? s : 0))
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

function coverMarkup(kind: CoverKind, v: Video): string {
  const thumb = `<img class="kid-cover__img" src="${esc(thumbnailUrl(v.id))}" alt="" width="640" height="360" decoding="async" />`
  if (kind === 'loading') return `${thumb}<span class="kid-cover__spinner" aria-hidden="true"></span>`
  if (kind === 'ended') {
    return `${thumb}<div class="kid-cover__end">
      <p class="kid-cover__title">That’s the end</p>
      <div class="kid-cover__actions">
        <button type="button" class="btn btn--primary btn--m" data-again>${icon(RotateCw, { size: 20 })}<span class="btn__label">Watch again</span></button>
        <button type="button" class="btn btn--gray btn--m" data-more-jump><span class="btn__label">More videos</span></button>
      </div>
    </div>`
  }
  const label = kind === 'paused' ? 'Keep watching' : 'Play'
  return `${thumb}<button type="button" class="kid-cover__play" data-cover-play aria-label="${label} ${esc(v.title)}">${icon(Play, { size: 36 })}</button>`
}

function moreVideos(others: readonly Video[]): string {
  if (others.length === 0) return ''
  const rows = others.map((v) =>
    listRow({ title: v.title, lead: `<img class="kid-more__thumb" src="${esc(thumbnailUrl(v.id))}" alt="" loading="lazy" width="96" height="54" />`, action: true, chevron: true, attrs: { 'data-more': v.id } }),
  )
  return `<section class="section kid-more" id="more-videos" aria-labelledby="more-h"><h2 class="k-h2 section-header" id="more-h">More videos</h2>${list(rows)}</section>`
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
  let progressTimer = 0
  let graceTimer = 0
  /** Started muted, so iOS lets it play without a second tap (child critique N15). */
  let muted = false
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
      try {
        player?.pauseVideo()
      } catch (err) {
        report('player-pause', err)
      }
    },
  })
  const m = app.store.model()
  const others = playableVideos(m.videos, m.settings.difficulty).filter((v) => v.id !== video.id).slice(0, MORE)
  const stage = html(`
    <div class="kid-stage">
      <div class="kid-stage__frame" data-stage>
        <div class="kid-stage__player" data-host inert></div>
        <div class="kid-stage__shield" data-shield aria-hidden="true"></div>
        <div class="kid-cover" data-cover>${coverMarkup('loading', video)}</div>
      </div>
      <div class="kid-controls" data-controls hidden>
        <button type="button" class="kid-controls__play" data-toggle aria-label="Pause">${icon(Pause, { size: 24 })}</button>
        <span class="kid-controls__time tnum" data-time aria-hidden="true">0:00</span>
        <input class="kid-controls__seek" type="range" min="0" max="100" step="1" value="0" data-seek aria-label="Position in the video" />
        <span class="kid-controls__time tnum" data-duration aria-hidden="true">0:00</span>
      </div>
      <button type="button" class="kid-sound-on" data-sound hidden>${icon(VolumeX, { size: 20 })}<span>Tap for sound</span></button>
      <h1 class="visually-hidden" tabindex="-1">${esc(video.title)}</h1>
      <p class="k-small ink-2 kid-stage__note" role="status" data-note></p>
    </div>`)
  shell.body.append(stage)
  shell.body.insertAdjacentHTML('beforeend', moreVideos(others))
  const frame = find(stage, '[data-stage]')
  const host = find(stage, '[data-host]')
  const cover = find(stage, '[data-cover]')
  const controls = find(stage, '[data-controls]')
  const toggle = find<HTMLButtonElement>(stage, '[data-toggle]')
  const seek = find<HTMLInputElement>(stage, '[data-seek]')
  const timeEl = find(stage, '[data-time]')
  const durationEl = find(stage, '[data-duration]')
  const note = find(stage, '[data-note]')
  const soundBtn = find<HTMLButtonElement>(stage, '[data-sound]')

  /** The child's first tap in the player turns the sound on (it started muted to autoplay). */
  const unmute = (): boolean => {
    if (!muted || !player) return false
    muted = false
    soundBtn.hidden = true
    try {
      player.unMute()
    } catch (err) {
      report('player-unmute', err)
    }
    return true
  }

  const showCover = (kind: CoverKind | null) => {
    cover.hidden = kind === null
    if (kind) cover.innerHTML = coverMarkup(kind, video)
    frame.dataset.cover = kind ?? ''
  }

  const paintToggle = () => {
    toggle.innerHTML = icon(playing ? Pause : Play, { size: 24 })
    toggle.setAttribute('aria-label', playing ? 'Pause' : 'Play')
  }

  const problem = (kind: keyof typeof PROBLEMS) => {
    setPlaying(false)
    window.clearInterval(progressTimer)
    window.clearTimeout(graceTimer)
    const p = PROBLEMS[kind]
    frame.classList.add('is-problem')
    frame.innerHTML = emptyState({ icon: p.icon, title: p.title, line: p.line })
    controls.hidden = true
    note.textContent = ''
  }

  const paintProgress = () => {
    if (!player) return
    try {
      const at = player.getCurrentTime()
      const total = player.getDuration()
      if (total > 0) {
        seek.max = String(Math.floor(total))
        durationEl.textContent = timeText(total)
      }
      if (document.activeElement !== seek) seek.value = String(Math.floor(at))
      seek.style.setProperty('--seek-fill', total > 0 ? `${Math.min(100, (at / total) * 100).toFixed(1)}%` : '0%')
      timeEl.textContent = timeText(at)
      seek.setAttribute('aria-valuetext', `${timeText(at)} of ${timeText(total)}`)
    } catch (err) {
      report('player-progress', err)
      window.clearInterval(progressTimer)
    }
  }

  const play = () => {
    if (!player || !app.store.model().playState.canPlay) return
    try {
      player.playVideo()
    } catch (err) {
      report('player-play', err)
    }
  }
  const pause = () => {
    try {
      player?.pauseVideo()
    } catch (err) {
      report('player-pause', err)
    }
  }

  const onState = (state: number) => {
    note.textContent = ''
    setPlaying(state === PLAYING && app.store.model().playState.canPlay)
    paintToggle()
    if (state === PLAYING) {
      window.clearTimeout(graceTimer)
      showCover(null)
      controls.hidden = false
      soundBtn.hidden = !muted
    } else if (state === PAUSED) showCover('paused')
    else if (state === ENDED) showCover('ended')
    else if (state === BUFFERING && cover.hidden === false && frame.dataset.cover === 'start') showCover('loading')
  }

  const start = () => {
    if (!navigator.onLine) return problem('offline')
    note.textContent = 'Loading video…'
    const slot = document.createElement('div')
    host.replaceChildren(slot)
    loadYouTubeApi()
      .then((YT) => {
        if (disposed) return
        player = new YT.Player(slot, {
          host: 'https://www.youtube-nocookie.com',
          videoId: video.id,
          width: '100%',
          height: '100%',
          playerVars: { ...PLAYER_VARS, origin: window.location.origin },
          events: {
            onReady: () => {
              if (disposed) return
              note.textContent = ''
              try {
                const iframe = player?.getIframe()
                iframe?.setAttribute('tabindex', '-1')
                iframe?.setAttribute('title', video.title)
              } catch (err) {
                report('player-iframe', err)
              }
              // Muted autoplay is allowed everywhere; the first tap in the player turns the sound on.
              try {
                player?.mute()
                muted = true
              } catch (err) {
                report('player-mute', err)
              }
              play()
              progressTimer = window.setInterval(paintProgress, PROGRESS_MS)
              // iOS may refuse to start without a fresh tap: offer our own play button.
              graceTimer = window.setTimeout(() => {
                if (!playing && !disposed) showCover('start')
              }, AUTOPLAY_GRACE_MS)
            },
            onStateChange: (e) => onState(e.data),
            onError: (e) => problem(isEmbedBlockedError(e.data) ? 'blocked' : 'error'),
          },
        })
      })
      .catch((err: unknown) => {
        report('player-load', err)
        problem(navigator.onLine ? 'error' : 'offline')
      })
  }

  const onStageClick = (e: Event) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-again]')) {
      try {
        player?.seekTo(0, true)
      } catch (err) {
        report('player-seek', err)
      }
      return play()
    }
    if (t.closest('[data-more-jump]')) return document.getElementById('more-videos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (t.closest('[data-sound]')) return void unmute()
    if (t.closest('[data-cover-play]')) {
      unmute()
      return play()
    }
    // While it plays muted, the first tap on the video means "sound on", not "pause".
    if (t.closest('[data-shield]') && playing && unmute()) return
    if (t.closest('[data-shield]') || t.closest('[data-toggle]')) {
      unmute()
      return playing ? pause() : play()
    }
  }
  const onSeek = () => {
    try {
      player?.seekTo(Number(seek.value), true)
    } catch (err) {
      report('player-seek', err)
    }
  }
  stage.addEventListener('click', onStageClick)
  seek.addEventListener('change', onSeek)
  const onMore = (e: Event) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-more]')?.dataset.more
    const next = others.find((v) => v.id === id)
    if (next) app.go({ name: 'player', video: next })
  }
  shell.body.addEventListener('click', onMore)
  // The tile tap that opened this screen is the "first tap": start loading straight away (child critique 24).
  start()

  return () => {
    disposed = true
    window.clearInterval(progressTimer)
    window.clearTimeout(graceTimer)
    setPlaying(false)
    stage.removeEventListener('click', onStageClick)
    seek.removeEventListener('change', onSeek)
    shell.body.removeEventListener('click', onMore)
    shell.stop()
    try {
      player?.destroy()
    } catch (err) {
      report('player-destroy', err)
    }
  }
}
