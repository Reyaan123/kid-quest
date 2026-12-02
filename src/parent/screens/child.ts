/** #child/{id}[/page]: loads the child row once, then hands it to the page. */
import type { Scope } from '../app/scope'
import type { Mount, ScreenHandle, Session } from '../app/session'
import * as api from '../data/api'
import type { ChildRecord } from '../lib/model'
import type { ChildPage } from '../lib/route'
import { backLink, header, mountSkeleton, showError } from './common'
import { mountChildDevices } from './childDevices'
import { mountChildOverview } from './childOverview'
import { mountChildRules } from './childRules'
import { mountChildVideos } from './childVideos'
import { mountChildWords } from './childWords'

export type ChildMount = (host: HTMLElement, session: Session, child: ChildRecord, scope: Scope) => ScreenHandle | void

const PAGES: Record<ChildPage, ChildMount> = {
  overview: mountChildOverview,
  rules: mountChildRules,
  words: mountChildWords,
  videos: mountChildVideos,
  devices: mountChildDevices,
}

export const mountChild: Mount = (host, session, route, scope) => {
  if (route.name !== 'child') return
  const handle: { isDirty?: () => boolean } = {}
  const load = async () => {
    mountSkeleton(host, route.page === 'overview' ? 'panels' : 'form', scope)
    const r = await api.getChild(route.id)
    if (scope.dead) return
    if (!r.ok) {
      const known = session.store.child(route.id)?.nickname
      host.innerHTML = backLink('Family', '#family') + header(known ? `Couldn’t open ${known}` : 'Couldn’t open this page') + `<div data-err></div>`
      const err = host.querySelector<HTMLElement>('[data-err]')
      if (err) showError(err, r.code === 'not_found' ? 'This child isn’t in your family any more.' : r.error, () => void load())
      return
    }
    const page = PAGES[route.page](host, session, r.data, scope)
    if (page?.isDirty) handle.isDirty = page.isDirty
    host.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
  }
  void load()
  return { isDirty: () => handle.isDirty?.() ?? false }
}
