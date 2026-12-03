/**
 * Route name -> screen. Only Today is in the main bundle; every other screen loads on demand
 * (a few KB each, cached by the service worker) to keep the first screen small.
 */
import type { Mount, ScreenHandle } from '../app/session'
import type { Route } from '../lib/route'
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
  requests: lazy(() => import('./requests').then((m) => m.mountRequests)),
  onboarding: lazy(() => import('./onboarding').then((m) => m.mountOnboarding)),
  activity: lazy(() => import('./activity').then((m) => m.mountActivity)),
  week: lazy(() => import('./week').then((m) => m.mountWeek)),
  child: lazy(() => import('./child').then((m) => m.mountChild)),
  family: lazy(() => import('./family').then((m) => m.mountFamily)),
  settings: lazy(() => import('./settings').then((m) => m.mountSettings)),
  classes: lazy(() => import('./classes').then((m) => m.mountClasses)),
  class: lazy(() => import('./classes').then((m) => m.mountClass)),
  join: lazy(() => import('./join').then((m) => m.mountJoin)),
  auth: mountAuthRedirect,
}
