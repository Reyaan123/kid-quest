/**
 * Minute Jar for parents: boot. Theme + kit, demo strip, auth state -> auth screen or the shell.
 * Everything goes through src/shared/backend.ts, so the demo client and the real one behave alike.
 */
import '../shared/theme.css'
import './parent.css'
import './activity.css'
import './screens.css'
import './pages.css'
import * as backend from '../shared/backend'
import { initUi } from '../shared/ui'
import { createSession } from './app/boot'
import { renderDemoStrip } from './screens/demoStrip'
import { renderAuth, renderNotConnected } from './screens/auth'

interface AuthUser {
  readonly id: string
  readonly email?: string
  readonly is_anonymous?: boolean
}

function boot(root: HTMLElement): void {
  initUi('parent')
  renderDemoStrip()
  const db = backend.supabase()
  if (!db) {
    renderNotConnected(root)
    return
  }
  let currentUid: string | null | undefined
  let stop: (() => void) | null = null
  let latest = 0

  const show = async (user: AuthUser | null) => {
    const mine = ++latest
    stop?.()
    stop = null
    if (!user || user.is_anonymous) {
      stop = renderAuth(root, { anonymousSession: user?.is_anonymous === true })
      return
    }
    const started = await createSession(root, { id: user.id, email: user.email ?? '' })
    if (mine !== latest) {
      started()
      return
    }
    stop = started
  }

  const onSession = (user: AuthUser | null) => {
    const uid = user?.id ?? null
    if (uid === currentUid) return
    currentUid = uid
    // Never await Supabase inside the auth callback itself; hop out of it first.
    window.setTimeout(() => void show(user), 0)
  }

  db.auth.onAuthStateChange((_event, session) => onSession(session?.user ?? null))
  db.auth.getSession().then(
    ({ data }) => onSession(data.session?.user ?? null),
    () => onSession(null),
  )
}

const root = document.querySelector<HTMLElement>('#app')
if (root) boot(root)
