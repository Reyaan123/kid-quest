/**
 * Today (P3, DESIGN 14.4): anything waiting for me first, then one panel per child. Live: the
 * store refetches today_overview on realtime signals, focus and every 60 s; panels patch in place.
 */
import { esc } from '../../shared/dom'
import { sectionLabel } from '../../shared/ui'
import type { Mount } from '../app/session'
import { shortDay, localDay } from '../lib/format'
import { handleQuickAction } from './parts/actions'
import { toggleActivity } from './parts/activityRows'
import { childPanel, patchPanel } from './parts/childPanel'
import { bindRequestCards, syncRequestCards } from './parts/requestCards'
import { header, liveMeta, mountSkeleton, offlineBanner, showError } from './common'

const TIP_KEY = 'mj.parent.tipSeen'

function tipSeen(): boolean {
  try {
    return localStorage.getItem(TIP_KEY) === '1'
  } catch {
    return false
  }
}

function markTipSeen(): void {
  try {
    localStorage.setItem(TIP_KEY, '1')
  } catch {
    /* fine: the tip shows again */
  }
}

export const mountToday: Mount = (host, session, _route, scope) => {
  const store = session.store
  const date = () => shortDay(localDay(new Date(), session.clock().tz))
  host.innerHTML =
    header('Today', `<span class="pp-today__meta"><span>${esc(date())}</span><span data-live-meta>${liveMeta(session)}</span></span>`) +
    `<div data-banner></div>` +
    `<div class="pp-requests" data-requests-wrap hidden>${sectionLabel('Waiting for you', 'waiting-label')}<div class="pp-requests__list" data-requests></div></div>` +
    `<div class="pp-panels" data-panels></div>` +
    `<p class="t-small ink-2 pp-tip" data-tip hidden></p>`

  const panelsHost = host.querySelector<HTMLElement>('[data-panels]') as HTMLElement
  const requestsHost = host.querySelector<HTMLElement>('[data-requests]') as HTMLElement
  const requestsWrap = host.querySelector<HTMLElement>('[data-requests-wrap]') as HTMLElement
  let firstDraw = true

  const drawMeta = () => {
    const meta = host.querySelector<HTMLElement>('[data-live-meta]')
    if (meta) meta.innerHTML = liveMeta(session)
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
    if (anyRequest) markTipSeen()
    tip.hidden = !first || tipSeen() || anyRequest
    if (first) tip.textContent = `When ${first.nickname} asks for more time, it shows up here.`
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
    if (toggleActivity(e)) return
    handleQuickAction(e, session)
  })
  // Relative times ("Last seen 4 min ago") and the date line age on their own.
  scope.interval(() => {
    if (store.today) drawPanels()
  }, 60_000)
}
