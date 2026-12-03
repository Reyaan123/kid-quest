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
import { ChevronRight, Clapperboard, Clock, Grid3x3, Hand, icon, LayoutGrid, Lock, Moon, Pause, Play, WifiOff, type IconNode } from '../shared/icons'
import { button, emptyState, iconSquare, list, listRow, sectionHeader, showToast } from '../shared/ui'
import { goLearn, type App, type Cleanup, type GameName } from './app'
import { canAsk, openAskSheet } from './askTime'
import { blockCopy, capitalize, clockTime } from './copy'
import { mountFrame } from './frame'
import { loadGames } from './gameStore'
import { kidJarChip } from './jarKit'
import { serverNow, type KidModel } from './model'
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
  return entry ? `${entry.channel} · ${entry.minutes} min` : ''
}

function stateCard(m: KidModel): string {
  const copy = blockCopy(m.playState, { parentName: m.parentName, timeZone: m.timeZone, minutesPerSet: m.settings.minutesPerQuest, band1: m.settings.difficulty === 1, now: serverNow(m) })
  if (!copy) return ''
  return `
    <section class="kid-card kid-state" aria-labelledby="state-h">
      <span class="kid-state__icon">${icon(STATE_ICONS[m.playState.block] ?? Lock, { size: 28 })}</span>
      <h2 class="kid-state__title" id="state-h">${esc(copy.title)}</h2>
      <p class="kid-state__line">${esc(copy.line)}</p>
      ${button({ label: 'Practice', variant: 'primary', size: 'L', block: 'phone', attrs: { 'data-practice': '' } })}
    </section>`
}

/** A row right under the header: "Ask for more time", or "Waiting for Alex · sent 4:12 pm". */
function askRow(app: App, m: KidModel): string {
  const waiting = m.pendingRequest
  const low = m.balanceSeconds < LOW_JAR_SECONDS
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

function videoTile(v: Video, i: number, open: boolean, online: boolean): string {
  const badge = !online ? icon(WifiOff, { size: 18 }) : open ? icon(Play, { size: 18, className: 'icon--solid' }) : icon(Lock, { size: 18 })
  const state = !online ? ', needs internet' : open ? '' : ', locked'
  const meta = videoMeta(v.id)
  return `
    <li class="kid-tile${open && online ? '' : ' kid-tile--off'}">
      <button type="button" class="kid-tile__btn" data-video="${i}">
        <span class="kid-tile__thumb"><img src="${esc(thumbnailUrl(v.id))}" alt="" loading="lazy" decoding="async" width="320" height="180" /><span class="kid-tile__badge">${badge}</span></span>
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
  const row = (game: GameName, title: string, sub: string, glyph: IconNode) =>
    `<li class="kid-game-tile">
      <button type="button" class="kid-game-tile__btn${open ? '' : ' is-locked'}" data-game="${game}">
        <span class="kid-game-tile__art kid-game-tile__art--${game}">${icon(glyph, { size: 32 })}</span>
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
      <header class="kid-head"><h1 class="k-title" tabindex="-1">Play</h1>${kidJarChip(m.balanceSeconds, m.settings.dailyMaxMinutes)}</header>
      ${askRow(app, m)}
      ${stateCard(m)}
      ${videosSection(videos, m.playState.canPlay, online)}
      ${gamesSection(m)}
    </div>`)
  const blockedTitle = () => {
    const now = app.store.model()
    return blockCopy(now.playState, { parentName: now.parentName, timeZone: now.timeZone, minutesPerSet: now.settings.minutesPerQuest, band1: now.settings.difficulty === 1, now: serverNow(now) })?.title ?? ''
  }
  const onClick = (e: Event) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-practice]')) return goLearn(app)
    const ask = t.closest<HTMLElement>('[data-ask]')
    if (ask) {
      if (ask.getAttribute('aria-disabled') === 'true') return showToast('Connect to the internet to ask.')
      return openAskSheet(app)
    }
    const video = t.closest<HTMLElement>('[data-video]')
    const game = t.closest<HTMLElement>('[data-game]')
    if (!video && !game) return
    if (video && !app.online()) return showToast('Videos need the internet.')
    if (!app.store.model().playState.canPlay) return showToast(blockedTitle())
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
