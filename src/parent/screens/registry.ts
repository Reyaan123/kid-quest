/**
 * Route name -> screen. The everyday screens (Today, requests, activity, family, child pages,
 * settings) are in the main bundle; first-run onboarding, the week view and the teaching tools
 * load on demand to keep the first screen small.
 */
import type { Mount, ScreenHandle } from '../app/session'
import type { Route } from '../lib/route'
import { mountActivity } from './activity'
import { mountChild } from './child'
import { mountFamily } from './family'
import { mountRequests } from './requests'
import { mountSettings } from './settings'
import { mountToday } from './today'
import { mountSkeleton, showError } from './common'

const mountAuthRedirect: Mount = (_host, session) => {
  session.go('#today')
}

/** Wrap a dynamically imported screen; keeps its unsaved-changes guard working. */
function lazy(load: () => Promise<Mount>): Mount {
  return (host, session, route, scope) => {
    const ref: { isDirty?: () => boolean } = {}
    mountSkeleton(host, 'rows', scope)
    const run = () =>
      load().then(
        (mount) => {
          if (scope.dead) return
          host.replaceChildren()
          const handle: ScreenHandle | void = mount(host, session, route, scope)
          if (handle?.isDirty) ref.isDirty = handle.isDirty
          host.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true })
        },
        () => {
          if (!scope.dead) showError(host, 'Couldn’t open this screen. Check your connection and try again.', () => void run())
        },
      )
    void run()
    return { isDirty: () => ref.isDirty?.() ?? false }
  }
}

export const MOUNTS: Record<Route['name'], Mount> = {
  today: mountToday,
  requests: mountRequests,
  onboarding: lazy(() => import('./onboarding').then((m) => m.mountOnboarding)),
  activity: mountActivity,
  week: lazy(() => import('./week').then((m) => m.mountWeek)),
  child: mountChild,
  family: mountFamily,
  settings: mountSettings,
  classes: lazy(() => import('./classes').then((m) => m.mountClasses)),
  class: lazy(() => import('./classes').then((m) => m.mountClass)),
  auth: mountAuthRedirect,
}
