/** Signed-in boot: load the profile, start the family store and the shell. */
import * as backend from '../../shared/backend'
import { banner, skeleton, skeletonRegion, revealSkeletonAfterDelay } from '../../shared/ui'
import * as api from '../data/api'
import type { Profile } from '../lib/model'
import { makeClock, type Session } from './session'
import { startShell } from './shell'
import { clearFamilyCache, FamilyStore } from './store'
import { flushUndo } from './undo'
import { forgetInvite, pendingInvite } from './invite'
import { forgetPushOnSignOut } from './push'
import { markSigningOut } from '../data/net'


function isDemo(): boolean {
  const info = (backend as { demoInfo?: () => unknown }).demoInfo
  if (typeof info !== 'function') return false
  const value = info() as { demo?: boolean; on?: boolean; active?: boolean } | boolean | null
  if (typeof value === 'boolean') return value
  return Boolean(value && (value.demo ?? value.on ?? value.active ?? true))
}

function loadingFrame(root: HTMLElement): () => void {
  root.innerHTML = `<div class="page pp-boot">${skeletonRegion(
    skeleton({ kind: 'line', width: 30 }) + skeleton({ kind: 'block', height: 200 }) + skeleton({ kind: 'block', height: 200 }),
  )}</div>`
  const region = root.querySelector<HTMLElement>('.skeleton-region')
  return region ? revealSkeletonAfterDelay(region) : () => undefined
}

function errorFrame(root: HTMLElement, message: string, retry: () => void): void {
  root.innerHTML = `<div class="page pp-boot"><h1 class="t-title" tabindex="-1">Minute Jar</h1>${banner({
    kind: 'error',
    text: message,
    retryAttrs: { 'data-retry': '' },
  })}</div>`
  root.querySelector('[data-retry]')?.addEventListener('click', retry, { once: true })
}

/** Ensures the family time zone is set once, from this browser (API.md 11: on sign-up). */
async function ensureTimezone(profile: Profile): Promise<Profile> {
  if (profile.onboarded) return profile
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  if (!tz || tz === profile.timezone) return profile
  const r = await api.updateProfile(profile.id, { timezone: tz })
  return r.ok ? { ...profile, timezone: tz } : profile
}

export async function createSession(root: HTMLElement, user: { id: string; email: string }): Promise<() => void> {
  markSigningOut(false)
  const cancelSkeleton = loadingFrame(root)
  const loaded = await api.getProfile(user.id)
  cancelSkeleton()
  if (!loaded.ok) {
    let stopped = false
    let inner: (() => void) | null = null
    errorFrame(root, 'Couldn’t load your family. Check your connection and try again.', () => {
      if (stopped) return
      void createSession(root, user).then((stop) => {
        if (stopped) stop()
        else inner = stop
      })
    })
    return () => {
      stopped = true
      inner?.()
    }
  }
  let profile = await ensureTimezone(loaded.data)
  const store = new FamilyStore(user.id)
  const session: Session = {
    userId: user.id,
    email: user.email,
    demo: isDemo(),
    store,
    profile: () => profile,
    setProfile: (next) => {
      profile = next
    },
    clock: () => makeClock(profile.timezone),
    go: (hash) => {
      if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'))
      else location.hash = hash
    },
    signOut: async () => {
      flushUndo()
      forgetInvite()
      markSigningOut()
      store.stop()
      clearFamilyCache(user.id)
      // Before the auth session ends: the delete call needs it (coordinator, API.md 15).
      await forgetPushOnSignOut()
      await api.signOut()
    },
    refreshShell: () => undefined,
  }
  store.start()
  void store.refresh()
  // An invite link opened before signing in: go on to join that family now.
  const invite = pendingInvite()
  if (invite && !location.hash.startsWith('#join')) history.replaceState(null, '', `#join/${invite}`)
  const stopShell = startShell(root, session)
  return () => {
    stopShell()
    store.stop()
  }
}
