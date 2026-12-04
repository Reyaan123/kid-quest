/**
 * Play tab (K5, DESIGN 15.7, v2): the jar chip, "Ask for more time" right under the header when it
 * matters (visual critique 29), the blocked-state card, video tiles from the grown-up's list (or the
 * curated band library) and the two games. Re-renders in place on every change (main.ts).
 */
import type { Band } from '../logic/bank/select'
import type { Video } from '../logic/types'
import { LIBRARY, TODDLER_BLOCKLIST, defaultVideos } from '../logic/videoLibrary'
import { thumbnailUrl } from '../logic/youtube'
import { esc, html } from '../shared/dom'
import { ChevronRight, Clapperboard, Clock, Grid3x3, Hand, icon, LayoutGrid, Lock, Moon, Pause, Volume2, WifiOff, type IconNode } from '../shared/icons'
import { button, emptyState, iconSquare, list, listRow, sectionHeader, showToast } from '../shared/ui'
import { goLearn, type App, type Cleanup, type GameName } from './app'
import { asksUsedUp, canAsk, openAskSheet } from './askTime'
import { blockCopy, capitalize, clockTime, OFFLINE_BANNER, type BlockCopy } from './copy'
import { mountFrame } from './frame'
import { loadGames } from './gameStore'
import { kidMinutesChip } from './jarKit'
import { capReached, serverNow, type KidModel } from './model'
import { pairsSize } from './pairsLogic'

const STATE_ICONS: Record<string, IconNode> = { empty: Lock, paused: Pause, before_window: Clock, after_window: Clock, bedtime: Moon }
/** Show the ask row under the header when the jar holds less than this (or an ask is waiting). */
const LOW_JAR_SECONDS = 300

const blocked = (title: string): boolean => TODDLER_BLOCKLIST.some((re) => re.test(title))

/**
 * The child's videos: the grown-up's list, minus anything on the toddler blocklist (round-1 critique:
 * those were seeded silently, never chosen). When nothing is left, the curated videos for the band.
 */
export function playableVideos(own: readonly Video[], band: Band): Video[] {
  const kept = own.filter((v) => !blocked(v.title))
  return kept.length > 0 ? kept : defaultVideos(band)
}

/** "SciShow Kids · 4 min" for library videos. */
function videoMeta(id: string): string {
  const entry = LIBRARY.find((x) => x.id === id)
  return entry ? entry.channel : ''
}

const playCopy = (m: KidModel): BlockCopy | null =>
  blockCopy(m.playState, { parentName: m.parentName, timeZone: m.timeZone, minutesPerSet: m.settings.minutesPerQuest, band1: m.settings.difficulty === 1, now: serverNow(m), capped: capReached(m) })

/** A small clock face showing when play opens (K-1, child critique N9): something to point at. */
export function miniClock(iso: string, timeZone: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  let h = 0
  let mi = 0
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(d)
    h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 12
    mi = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)
  } catch {
    return ''
  }
  const hand = (turn: number, len: number, w: number) => {
    const a = turn * 2 * Math.PI
    return `<line x1="32" y1="32" x2="${(32 + len * Math.sin(a)).toFixed(1)}" y2="${(32 - len * Math.cos(a)).toFixed(1)}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round"/>`
  }
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * 2 * Math.PI
    return `<circle cx="${(32 + 23 * Math.sin(a)).toFixed(1)}" cy="${(32 - 23 * Math.cos(a)).toFixed(1)}" r="${i % 3 === 0 ? 2.2 : 1.3}" fill="currentColor"/>`
  }).join('')
  return `<svg class="kid-mini-clock" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="29" fill="var(--surface)" stroke="currentColor" stroke-width="3"/>${ticks}${hand((h + mi / 60) / 12, 13, 4)}${hand(mi / 60, 19, 3)}<circle cx="32" cy="32" r="3" fill="currentColor"/></svg>`
}

function stateCard(m: KidModel): string {
  const copy = playCopy(m)
  if (!copy) return ''
  const band1 = m.settings.difficulty === 1
  const until = m.playState.until
  const clockFace = band1 && until && m.playState.block !== 'empty' ? miniClock(until, m.timeZone) : ''
  const lead = clockFace || icon(STATE_ICONS[m.playState.block] ?? Lock, { size: 28 })
  const say = band1 ? `<button type="button" class="kid-say kid-state__say" data-say-state aria-label="Hear this">${icon(Volume2, { size: 22 })}</button>` : ''
  return `
    <section class="kid-card kid-state" aria-labelledby="state-h">
      ${say}
      <span class="kid-state__icon${clockFace ? ' kid-state__icon--clock' : ''}">${lead}</span>
      <h2 class="kid-state__title" id="state-h">${esc(copy.title)}</h2>
      <p class="kid-state__line">${esc(copy.line)}</p>
      ${button({ label: 'Practice', variant: 'primary', size: 'L', block: 'phone', attrs: { 'data-practice': '' } })}
    </section>`
}

/** A row right under the header: "Ask for more time", or "Waiting for Alex · sent 4:12 pm". */
function askRow(app: App, m: KidModel): string {
  const waiting = m.pendingRequest
  const low = m.balanceSeconds < LOW_JAR_SECONDS
  // Today's 5 asks are used: say so, with nothing to tap (child critique N13).
  if (!waiting && low && asksUsedUp(m) && (m.playState.block === 'ok' || m.playState.block === 'empty')) {
    return list([listRow({ title: 'You’ve asked 5 times today', sub: 'You can ask again tomorrow.', lead: iconSquare(Hand, { size: 44 }) })], { className: 'kid-ask-row kid-ask-row--done' })
  }
  if (!waiting && !(low && canAsk(m))) return ''
  const name = capitalize(m.parentName)
  const offline = !app.online() && !waiting
  const title = waiting ? `Waiting for ${name}` : 'Ask for more time'
  const sub = waiting ? `Sent at ${clockTime(waiting.createdAt, m.timeZone)}` : offline ? 'Connect to the internet to ask.' : `${name} can say yes from their phone.`
  return list([
    listRow({
      title,
      sub,
      lead: iconSquare(Hand, { size: 44 }),
      action: true,
      chevron: !offline,
      attrs: { 'data-ask': '', 'aria-label': waiting ? `${title}. ${sub}` : title, 'aria-disabled': offline ? 'true' : undefined },
    }),
  ], { className: 'kid-ask-row' })
}

/** Library minutes for a video, or null for the grown-up's own videos. */
function videoMinutes(id: string): number | null {
  return LIBRARY.find((x) => x.id === id)?.minutes ?? null
}

/**
 * A duration capsule at the bottom right on dark material; a glyph only when the tile can't play
 * (visual critique 19: a white play badge covered the thumbnail's own text).
 */
function videoTile(v: Video, i: number, open: boolean, online: boolean): string {
  const glyph = !online ? icon(WifiOff, { size: 16 }) : open ? '' : icon(Lock, { size: 16 })
  const mins = videoMinutes(v.id)
  const capsule = glyph || mins !== null ? `<span class="kid-tile__badge">${glyph}${mins !== null ? `<span>${mins} min</span>` : ''}</span>` : ''
  const state = !online ? ', needs internet' : open ? '' : ', locked'
  const meta = videoMeta(v.id)
  return `
    <li class="kid-tile${open && online ? '' : ' kid-tile--off'}">
      <button type="button" class="kid-tile__btn" data-video="${i}">
        <span class="kid-tile__thumb"><img src="${esc(thumbnailUrl(v.id))}" alt="" loading="lazy" decoding="async" width="320" height="180" />${capsule}</span>
        <span class="kid-tile__title">${esc(v.title)}</span>
        ${meta ? `<span class="kid-tile__meta">${esc(meta)}</span>` : ''}${state ? `<span class="visually-hidden">${state}</span>` : ''}
      </button>
    </li>`
}

function videosSection(videos: readonly Video[], open: boolean, online: boolean): string {
  const body = videos.length
    ? `<ul class="kid-tiles" role="list">${videos.map((v, i) => videoTile(v, i, open, online)).join('')}</ul>`
    : emptyState({ icon: Clapperboard, title: 'No videos yet', line: 'A grown-up can add some.' })
  return `<section class="section" aria-labelledby="videos-h">${sectionHeader({ title: 'Videos', id: 'videos-h' })}${body}</section>`
}

function gamesSection(m: KidModel): string {
  const games = loadGames(m.childId)
  const size = pairsSize(m.settings.difficulty)
  const best = games.pairsBest[size.key]
  const open = m.playState.canPlay
  // One inset-grouped list with 44 pt art squircles, like the rest of the app (visual critique 19).
  const row = (game: GameName, title: string, sub: string, glyph: IconNode) =>
    `<li class="kid-game-tile">
      <button type="button" class="kid-game-tile__btn${open ? '' : ' is-locked'}" data-game="${game}">
        <span class="kid-game-tile__art kid-game-tile__art--${game}">${icon(glyph, { size: 24 })}</span>
        <span class="kid-game-tile__text"><span class="kid-game-tile__title">${esc(title)}</span><span class="kid-game-tile__sub">${esc(sub)}</span>${open ? '' : '<span class="visually-hidden">, locked</span>'}</span>
        ${open ? icon(ChevronRight, { size: 20, className: 'kid-game-tile__chevron' }) : icon(Lock, { size: 20, className: 'kid-game-tile__chevron' })}
      </button>
    </li>`
  return `
    <section class="section" aria-labelledby="games-h">
      ${sectionHeader({ title: 'Games', id: 'games-h' })}
      <ul class="kid-game-tiles" role="list">
        ${row('pairs', 'Pairs', best ? `Find the pairs · best ${best} moves` : 'Find the matching pairs', LayoutGrid)}
        ${row('toggle', 'Toggle', `Level ${games.toggleLevel} · Turn the squares off`, Grid3x3)}
      </ul>
    </section>`
}

export function renderPlay(app: App): Cleanup {
  const m = app.store.model()
  const online = app.online()
  const videos = playableVideos(m.videos, m.settings.difficulty)
  const view = html(`
    <div class="kid-play" data-view="play">
      <header class="kid-head"><h1 class="k-title" tabindex="-1">Play</h1>${kidMinutesChip(m.balanceSeconds)}</header>
      ${askRow(app, m)}
      ${stateCard(m)}
      ${videosSection(videos, m.playState.canPlay, online)}
      ${gamesSection(m)}
    </div>`)
  const blockedTitle = () => playCopy(app.store.model())?.title ?? ''
  /** K-1 hears every message on the Play side (child critique N9). */
  const say = (text: string) => {
    if (!text || app.store.model().settings.difficulty !== 1) return
    void import('./speech').then((sp) => sp.speak(text))
  }
  const toast = (text: string) => {
    showToast(text)
    say(text)
  }
  const onClick = (e: Event) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-practice]')) return goLearn(app)
    if (t.closest('[data-say-state]')) {
      const copy = playCopy(app.store.model())
      return say([copy ? `${copy.title}. ${copy.line}` : '', app.online() ? '' : OFFLINE_BANNER].filter(Boolean).join(' '))
    }
    const ask = t.closest<HTMLElement>('[data-ask]')
    if (ask) {
      if (ask.getAttribute('aria-disabled') === 'true') return toast('Connect to the internet to ask.')
      return openAskSheet(app)
    }
    const video = t.closest<HTMLElement>('[data-video]')
    const game = t.closest<HTMLElement>('[data-game]')
    if (!video && !game) return
    if (video && !app.online()) return toast('Videos need the internet.')
    if (!app.store.model().playState.canPlay) return toast(blockedTitle())
    if (video) {
      const v = videos[Number(video.dataset.video)]
      if (v) app.go({ name: 'player', video: v })
      return
    }
    app.go({ name: 'game', game: game?.dataset.game as GameName })
  }
  view.addEventListener('click', onClick)
  const { cleanup } = mountFrame(app, view, { tab: 'play', offlineBanner: true })
  return () => {
    view.removeEventListener('click', onClick)
    cleanup()
  }
}
