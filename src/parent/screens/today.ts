/**
 * Today (P3, DESIGN 14.4, v2): anything waiting for me first, what I missed while away, then one
 * cell per child. Live: the store refetches today_overview on realtime signals, focus and every
 * 60 s; panels patch in place.
 */
import { esc } from '../../shared/dom'
import { Clock, Hand, RotateCw } from '../../shared/icons'
import { iconButton, iconSquare, list, listRow, sectionLabel } from '../../shared/ui'
import type { Mount, Session } from '../app/session'
import * as api from '../data/api'
import { localDay, timeText, weekdayName, shortDate } from '../lib/format'
import { missedText } from '../lib/today'
import { familyAction, handleQuickAction } from './parts/actions'
import { childPanel, patchPanel } from './parts/childPanel'
import { bindRequestCards, syncRequestCards } from './parts/requestCards'
import { mountSkeleton, offlineBanner, showError } from './common'

const TIP_KEY = 'mj.parent.tipSeen'
const VISIT_KEY = 'mj.parent.lastVisit.'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* fine: the hint or summary shows again */
  }
}

/** "Thursday, Dec 3", plus "Updated 4:12 pm" and a refresh button when live updates are down. */
function dateLine(session: Session): string {
  const clock = session.clock()
  const day = localDay(new Date(), clock.tz)
  const date = `${weekdayName(day)}, ${shortDate(day)}`
  const store = session.store
  if (store.live && store.online) return `<span>${esc(date)}</span>`
  const at = store.updatedAt ? `Updated ${timeText(store.updatedAt, clock.tz, clock.h24)}` : 'Not updated yet'
  return `<span>${esc(date)} · ${esc(at)}</span>${iconButton({ icon: RotateCw, label: 'Refresh', attrs: { 'data-refresh': '' } })}`
}

/** Requests that ran out since the last visit (critique B2: "while you were away"). */
async function missedCell(since: string | null): Promise<string> {
  if (!since) return ''
  const r = await api.requests(2)
  if (!r.ok) return ''
  const missed = r.data.filter((q) => q.status === 'expired' && q.expiresAt > since)
  const summary = missedText(missed)
  if (!summary) return ''
  return (
    sectionLabel('While you were away') +
    list([listRow({ title: summary.count === 1 ? '1 request ran out' : `${summary.count} requests ran out`, sub: summary.text, lead: iconSquare(Clock), href: '#requests' })])
  )
}

export const mountToday: Mount = (host, session, _route, scope) => {
  const store = session.store
  const visitKey = VISIT_KEY + session.userId
  let lastVisit = read(visitKey)
  const markVisit = () => write(visitKey, new Date().toISOString())
  if (!lastVisit) markVisit()
  scope.add(markVisit)
  // Coming back to the installed app counts as a new visit: show what ran out meanwhile.
  scope.listen(document, 'visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      lastVisit = new Date().toISOString()
      markVisit()
    } else void drawMissed()
  })

  host.innerHTML =
    `<header class="page-header pp-header"><h1 class="page-header__title" tabindex="-1">Today</h1><div class="page-header__meta" data-family-action></div></header>` +
    `<p class="pp-today__date" data-date>${dateLine(session)}</p>` +
    `<div data-banner></div>` +
    `<div class="section pp-requests" data-requests-wrap hidden>${sectionLabel('Waiting for you', 'waiting-label')}<div class="pp-requests__list" data-requests></div></div>` +
    `<div class="section" data-missed hidden></div>` +
    `<div class="section pp-panels" data-panels></div>` +
    `<p class="section-footer pp-tip" data-tip hidden></p>` +
    `<div class="section">${list([listRow({ title: 'All requests', sub: 'Last 30 days', lead: iconSquare(Hand), href: '#requests' })])}</div>`

  const panelsHost = host.querySelector<HTMLElement>('[data-panels]') as HTMLElement
  const requestsHost = host.querySelector<HTMLElement>('[data-requests]') as HTMLElement
  const requestsWrap = host.querySelector<HTMLElement>('[data-requests-wrap]') as HTMLElement
  const missedHost = host.querySelector<HTMLElement>('[data-missed]') as HTMLElement
  let firstDraw = true

  const drawMeta = () => {
    const date = host.querySelector<HTMLElement>('[data-date]')
    if (date && !date.contains(document.activeElement)) date.innerHTML = dateLine(session)
    const action = host.querySelector<HTMLElement>('[data-family-action]')
    if (action && !action.contains(document.activeElement)) action.innerHTML = familyAction(store.today ?? [])
    const bannerHost = host.querySelector<HTMLElement>('[data-banner]')
    if (!bannerHost) return
    if (!store.online) bannerHost.innerHTML = offlineBanner(session)
    else if (store.error && store.today) showError(bannerHost, 'Couldn’t load today. Try again.', () => void store.refresh())
    else bannerHost.replaceChildren()
  }

  const drawPanels = () => {
    const children = store.today ?? []
    const ids = children.map((c) => c.id)
    const existing = [...panelsHost.querySelectorAll<HTMLElement>('[data-child]')]
    const sameSet = existing.length === ids.length && existing.every((el, i) => el.dataset.child === ids[i])
    if (!sameSet) {
      panelsHost.innerHTML = children.map((c) => childPanel(c, session)).join('')
      return
    }
    for (const el of existing) {
      const c = store.child(el.dataset.child ?? '')
      if (c) patchPanel(el, c, session)
    }
  }

  const drawTip = () => {
    const tip = host.querySelector<HTMLElement>('[data-tip]')
    if (!tip) return
    const first = store.today?.[0]
    const anyRequest = store.pending().length > 0 || (store.today ?? []).some((c) => c.recent.some((r) => r.kind === 'request'))
    if (anyRequest) write(TIP_KEY, '1')
    tip.hidden = !first || read(TIP_KEY) === '1' || anyRequest
    if (first) tip.textContent = `When ${first.nickname} asks for more time, it shows up here.`
  }

  async function drawMissed(): Promise<void> {
    const markup = await missedCell(lastVisit)
    if (scope.dead) return
    missedHost.innerHTML = markup
    missedHost.hidden = !markup
  }

  const draw = () => {
    if (store.today === null) {
      if (store.error) showError(panelsHost, 'Couldn’t load today. Try again.', () => void store.refresh())
      return
    }
    if (store.today.length === 0 && !store.stale) {
      session.go('#onboarding/1')
      return
    }
    drawMeta()
    syncRequestCards(requestsHost, session, !firstDraw)
    requestsWrap.hidden = !requestsHost.querySelector('[data-request]')
    drawPanels()
    drawTip()
    firstDraw = false
  }

  if (store.today === null) mountSkeleton(panelsHost, 'panels', scope)
  draw()
  void drawMissed()
  if (store.stale || store.today === null) void store.refresh()

  scope.add(
    store.on((e) => {
      if (e.type === 'today') draw()
      if (e.type === 'connection') drawMeta()
    }),
  )
  bindRequestCards(requestsHost, session, scope, () => {
    requestsWrap.hidden = !requestsHost.querySelector('[data-request]')
  })
  scope.listen(host, 'click', (e) => {
    if ((e.target as HTMLElement).closest('[data-refresh]')) {
      void store.refresh()
      return
    }
    handleQuickAction(e, session)
  })
  // Relative times ("Last seen 4 min ago") and the date line age on their own.
  scope.interval(() => {
    if (store.today) {
      drawPanels()
      drawMeta()
    }
  }, 60_000)
}
