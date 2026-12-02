import '../shared/theme.css'
import './parent.css'
import { friendlyError, isConfigured, supabase } from '../shared/backend'
import { toast } from '../shared/dom'
import { getProfile } from './api'
import { renderAuth } from './authScreen'
import { renderSetup } from './setupScreen'
import { startShell } from './shell'
import type { Ctx } from './ui'

const root = document.querySelector<HTMLElement>('#app')

function boot(app: HTMLElement): void {
  const db = supabase()
  if (!isConfigured() || !db) return renderSetup(app)
  let currentUid: string | null | undefined
  let stopShell: (() => void) | null = null
  /** Each sign-in change takes a number; a slow profile load from an older one must not draw over a newer one. */
  let latest = 0

  const show = async (user: { id: string; email?: string; is_anonymous?: boolean } | null) => {
    const mine = ++latest
    stopShell?.()
    stopShell = null
    if (!user || user.is_anonymous) {
      renderAuth(app, user?.is_anonymous ? 'This browser is linked to a student as a Student device. Signing in here will replace that link.' : '')
      return
    }
    const profile = await getProfile(user.id)
    if (mine !== latest) return
    const name = profile.ok ? (profile.data?.display_name ?? '') : ''
    const ctx: Ctx = {
      userId: user.id,
      email: user.email ?? '',
      profile: { displayName: name },
      go: (hash) => {
        window.location.hash = hash
      },
      signOut: () => void db.auth.signOut(),
    }
    stopShell = startShell(app, ctx)
  }

  const onSession = (session: { user: { id: string; email?: string; is_anonymous?: boolean } } | null) => {
    const uid = session?.user.id ?? null
    if (uid === currentUid) return
    currentUid = uid
    // Never await Supabase calls inside the auth callback itself; hop out of it first.
    window.setTimeout(() => void show(session?.user ?? null), 0)
  }

  db.auth.onAuthStateChange((_event, session) => onSession(session))
  db.auth.getSession().then(({ data }) => onSession(data.session), (err) => toast(friendlyError(err), 'warn'))
}

if (root) boot(root)
