/** Play tab (K5, DESIGN 15.7): jar chip, the blocked-state panel, video tiles and the two games. */
import { thumbnailUrl } from '../logic/youtube'
import { esc, html } from '../shared/dom'
import { CirclePlay, Clock, Grid3x3, Hand, icon, LayoutGrid, Lock, Moon, Pause, WifiOff, type IconNode } from '../shared/icons'
import { button, emptyState, iconSquare, jarChip, list, listRow, sectionHeader, showToast } from '../shared/ui'
import { goLearn, type App, type Cleanup, type GameName } from './app'
import { canAsk, openAskSheet } from './askTime'
import { blockCopy, capitalize } from './copy'
import { mountFrame } from './frame'
import { loadGames } from './gameStore'
import type { KidModel } from './model'
import { pairsSize } from './pairsLogic'

const STATE_ICONS: Record<string, IconNode> = { empty: Lock, paused: Pause, before_window: Clock, after_window: Clock, bedtime: Moon }

function statePanel(app: App, m: KidModel): string {
  const copy = blockCopy(m.playState, m.parentName, m.timeZone, m.settings.minutesPerQuest)
  if (!copy) return ''
  const ask = m.playState.block === 'empty' && canAsk(m) ? askButton(app, m, 'secondary') : ''
  return `
    <section class="panel kid-state" aria-labelledby="state-h">
      <span class="kid-state__icon">${icon(STATE_ICONS[m.playState.block] ?? Lock, { size: 32 })}</span>
      <h2 class="k-h2" id="state-h">${esc(copy.title)}</h2>
      <p class="k-body ink-2">${esc(copy.line)}</p>
      <div class="btn-stack">${button({ label: 'Practice', variant: 'primary', size: 'L', block: 'phone', attrs: { 'data-practice': '' } })}${ask}</div>
    </section>`
}

function askButton(app: App, m: KidModel, variant: 'secondary' | 'quiet'): string {
  const waiting = m.pendingRequest !== null
  const offline = !app.online() && !waiting
  const label = waiting ? `Waiting for ${capitalize(m.parentName)}` : 'Ask for more time'
  const note = offline ? '<p class="k-small ink-2" id="ask-offline">Connect to the internet to ask.</p>' : ''
  return button({ label, variant, size: variant === 'quiet' ? 'M' : 'L', block: variant === 'secondary' ? 'phone' : false, icon: Hand, disabled: offline, describedBy: offline ? 'ask-offline' : undefined, attrs: { 'data-ask': '' } }) + note
}

function videoTile(v: KidModel['videos'][number], i: number, open: boolean, online: boolean): string {
  const badge = !online ? icon(WifiOff, { size: 20 }) : open ? icon(CirclePlay, { size: 20 }) : icon(Lock, { size: 20 })
  const state = !online ? ', needs internet' : open ? '' : ', locked'
  return `
    <li class="kid-tile${open && online ? '' : ' kid-tile--off'}">
      <button type="button" class="kid-tile__btn" data-video="${i}" aria-label="Play ${esc(v.title)}${state}">
        <span class="kid-tile__thumb"><img src="${esc(thumbnailUrl(v.id))}" alt="" loading="lazy" decoding="async" width="320" height="180" /><span class="kid-tile__badge">${badge}</span></span>
        <span class="kid-tile__title">${esc(v.title)}</span>
      </button>
    </li>`
}

function videosSection(m: KidModel, online: boolean): string {
  const open = m.playState.canPlay
  const body = m.videos.length
    ? `<ul class="kid-tiles" role="list">${m.videos.map((v, i) => videoTile(v, i, open, online)).join('')}</ul>`
    : emptyState({ icon: CirclePlay, title: 'No videos yet', line: 'A grown-up can add some.' })
  return `<section class="section" aria-labelledby="videos-h">${sectionHeader({ title: 'Videos', id: 'videos-h' })}${body}</section>`
}

function gamesSection(m: KidModel): string {
  const games = loadGames(m.childId)
  const size = pairsSize(m.settings.difficulty)
  const best = games.pairsBest[size.key]
  const open = m.playState.canPlay
  const row = (game: GameName, title: string, sub: string, glyph: IconNode) =>
    listRow({
      title,
      sub,
      lead: iconSquare(glyph, { subject: 'logic', size: 56 }),
      trail: open ? '' : icon(Lock, { size: 20, label: 'Locked' }),
      action: true,
      chevron: open,
      attrs: { 'data-game': game, 'data-locked': open ? undefined : '' },
      className: 'kid-game-row',
    })
  return `
    <section class="section" aria-labelledby="games-h">
      ${sectionHeader({ title: 'Games', id: 'games-h' })}
      ${list([
        row('pairs', 'Pairs', `Find all ${size.pairs} pairs${best ? ` · best ${best} moves` : ''}`, LayoutGrid),
        row('toggle', 'Toggle', `Turn every square off · level ${games.toggleLevel}`, Grid3x3),
      ])}
    </section>`
}

export function renderPlay(app: App): Cleanup {
  const m = app.store.model()
  const online = app.online()
  const quietAsk = m.playState.block === 'ok' && canAsk(m) ? `<div class="kid-play__ask">${askButton(app, m, 'quiet')}</div>` : ''
  const view = html(`
    <div class="kid-play">
      <header class="kid-head"><h1 class="k-title" tabindex="-1">Play</h1>${jarChip(m.balanceSeconds, m.settings.dailyMaxMinutes)}</header>
      ${statePanel(app, m)}
      ${videosSection(m, online)}
      ${gamesSection(m)}
      ${quietAsk}
    </div>`)
  const blockedTitle = () => blockCopy(app.store.model().playState, m.parentName, m.timeZone, m.settings.minutesPerQuest)?.title ?? ''
  const onClick = (e: Event) => {
    const t = e.target as HTMLElement
    if (t.closest('[data-practice]')) return goLearn(app)
    if (t.closest('[data-ask]')) return openAskSheet(app)
    const video = t.closest<HTMLElement>('[data-video]')
    const game = t.closest<HTMLElement>('[data-game]')
    if (!video && !game) return
    if (video && !app.online()) return showToast('Videos need the internet.')
    if (!app.store.model().playState.canPlay) return showToast(blockedTitle())
    if (video) {
      const v = app.store.model().videos[Number(video.dataset.video)]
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
