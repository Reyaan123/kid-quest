/** What every signed-in screen receives. */
import { prefers24h } from '../lib/format'
import type { Profile } from '../lib/model'
import type { Route } from '../lib/route'
import type { Clock } from '../lib/today'
import type { Scope } from './scope'
import type { FamilyStore } from './store'

export interface Session {
  readonly userId: string
  readonly email: string
  readonly demo: boolean
  readonly store: FamilyStore
  /** Current profile (updated in place by Settings / onboarding through setProfile). */
  profile(): Profile
  setProfile(next: Profile): void
  /** Family time zone, wall clock preference and "now". */
  clock(): Clock
  go(hash: string): void
  signOut(): Promise<void>
  /** Re-render the shell (teaching tab appears or disappears). */
  refreshShell(): void
}

export interface ScreenHandle {
  /** True while the screen holds unsaved edits: leaving asks "Discard changes?" first (P5.3). */
  isDirty?: () => boolean
}

export type Mount = (host: HTMLElement, session: Session, route: Route, scope: Scope) => ScreenHandle | void

export function makeClock(tz: string): Clock {
  return { tz, h24: prefers24h(), now: new Date() }
}

