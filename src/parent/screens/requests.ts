/** Requests (P4.7, DESIGN 14.7): pending cards first, then the last 30 days with outcomes. */
import { Hand } from '../../shared/icons'
import { chip, emptyState, list, listRow, monogram, sectionLabel } from '../../shared/ui'
import type { Mount } from '../app/session'
import * as api from '../data/api'
import { REASON_TEXT, requestChip } from '../lib/activityText'
import { whenText } from '../lib/format'
import type { NamedRequest } from '../lib/model'
import { bindRequestCards, syncRequestCards } from './parts/requestCards'
import { header, mountSkeleton, offlineBanner, showError } from './common'

export const mountRequests: Mount = (host, session, _route, scope) => {
  host.innerHTML =
    header('Requests') +
    `<div data-banner>${offlineBanner(session)}</div>` +
    `<div class="pp-requests" data-pending-wrap hidden>${sectionLabel('Waiting for you')}<div class="pp-requests__list" data-pending></div></div>` +
    `<div class="section" data-history></div>`
  const pendingHost = host.querySelector<HTMLElement>('[data-pending]') as HTMLElement
  const pendingWrap = host.querySelector<HTMLElement>('[data-pending-wrap]') as HTMLElement
  const historyHost = host.querySelector<HTMLElement>('[data-history]') as HTMLElement

  const avatarOf = (childId: string) => session.store.child(childId)?.avatar ?? 'blue'

  const row = (r: NamedRequest): string => {
    const clock = session.clock()
    const c = requestChip(r.status, r.grantedMinutes)
    return listRow({
      title: `${r.nickname} · ${r.minutes} min · ${REASON_TEXT[r.reason]}`,
      sub: whenText(r.createdAt, clock.now, clock.tz, clock.h24),
      lead: monogram(r.nickname, avatarOf(r.childId), 32),
      trail: chip(c.label, c.tone),
    })
  }

  const drawPending = () => {
    syncRequestCards(pendingHost, session, true)
    pendingWrap.hidden = !pendingHost.querySelector('[data-request]')
  }

  const load = async () => {
    const r = await api.requests(30)
    if (scope.dead) return
    if (!r.ok) {
      showError(historyHost, 'Couldn’t load requests. Try again.', () => void load())
      return
    }
    const past = r.data.filter((x) => x.status !== 'pending' || new Date(x.expiresAt).getTime() <= Date.now())
    if (past.length === 0 && session.store.pending().length === 0) {
      historyHost.innerHTML = emptyState({ icon: Hand, title: 'No requests in the last 30 days.', line: 'When your child asks for more time, you can answer here or on Today.' })
      return
    }
    historyHost.innerHTML = past.length
      ? `<span class="section-label">Last 30 days</span>${list(past.map(row), { label: 'Requests in the last 30 days' })}`
      : `<p class="t-small ink-2">Nothing answered in the last 30 days yet.</p>`
  }

  mountSkeleton(historyHost, 'rows', scope)
  drawPending()
  void load()
  bindRequestCards(pendingHost, session, scope, () => {
    pendingWrap.hidden = true
    void load()
  })
  scope.add(
    session.store.on((e) => {
      if (e.type === 'today') drawPending()
      if (e.type === 'topics' && e.topics.has('requests')) void load()
      if (e.type === 'connection') {
        const b = host.querySelector<HTMLElement>('[data-banner]')
        if (b) b.innerHTML = offlineBanner(session)
      }
    }),
  )
}
