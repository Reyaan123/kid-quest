/**
 * `client.auth` for the demo. Each app keeps its own session (grown-up / kid), stored in the demo document.
 * Nothing leaves the browser and no password is ever stored: in the demo any password is accepted.
 */
import { randomUuid } from './ids'
import type { DemoStore } from './store'
import { browserTimeZone, isValidTimeZone } from './time'
import type { AppKey, DemoDoc, JsonObject, UserRow } from './types'

const SESSION_SECONDS = 3600

export type AuthEvent = 'INITIAL_SESSION' | 'SIGNED_IN' | 'SIGNED_OUT' | 'USER_UPDATED' | 'TOKEN_REFRESHED'

export interface DemoUser {
  readonly id: string
  readonly aud: 'authenticated'
  readonly role: 'authenticated'
  readonly email: string | undefined
  readonly is_anonymous: boolean
  readonly user_metadata: JsonObject
  readonly app_metadata: { readonly provider: string; readonly providers: readonly string[] }
  readonly created_at: string
}

export interface DemoSession {
  readonly access_token: string
  readonly refresh_token: string
  readonly token_type: 'bearer'
  readonly expires_in: number
  readonly expires_at: number
  readonly user: DemoUser
}

interface AuthError {
  readonly name: string
  readonly message: string
  readonly status: number
  readonly code?: string
}

const authError = (message: string, status = 400, code?: string, name = 'AuthApiError'): AuthError => ({ name, message, status, code })

export function toUser(u: UserRow): DemoUser {
  return {
    id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email ?? undefined, is_anonymous: u.is_anonymous,
    user_metadata: u.user_metadata, app_metadata: { provider: u.is_anonymous ? 'anonymous' : 'email', providers: u.is_anonymous ? [] : ['email'] },
    created_at: u.created_at,
  }
}

function toSession(u: UserRow, now: number): DemoSession {
  const expiresAt = Math.floor(now / 1000) + SESSION_SECONDS
  return {
    access_token: `demo.${u.id}`, refresh_token: `demo-refresh.${u.id}`, token_type: 'bearer', expires_in: SESSION_SECONDS,
    expires_at: expiresAt, user: toUser(u),
  }
}

/** The `handle_new_user` trigger: a grown-up gets a profile (sanitised display name). */
function addProfile(doc: DemoDoc, u: UserRow, now: number): void {
  if (u.is_anonymous || doc.tables.profiles.some((p) => p.id === u.id) || doc.tables.devices.some((d) => d.user_id === u.id)) return
  const wanted = typeof u.user_metadata.display_name === 'string' ? u.user_metadata.display_name : (u.email ?? '').split('@')[0]
  const clean = wanted.replace(/[<>]/g, '').slice(0, 60).trim()
  const tz = browserTimeZone()
  doc.tables.profiles.push({
    id: u.id, display_name: clean || 'Grown-up', timezone: isValidTimeZone(tz) ? tz : 'America/New_York', teaching: false,
    onboarded: false, created_at: new Date(now).toISOString(),
  })
}

interface Listener {
  readonly id: string
  readonly callback: (event: AuthEvent, session: DemoSession | null) => void
}

export function createDemoAuth(store: DemoStore, app: AppKey) {
  const listeners = new Set<Listener>()

  const current = (): DemoSession | null => {
    const doc = store.read()
    const uid = doc.sessions[app]
    const user = doc.users.find((u) => u.id === uid)
    return user ? toSession(user, store.now()) : null
  }

  const notify = (event: AuthEvent) => {
    const session = current()
    setTimeout(() => listeners.forEach((l) => l.callback(event, session)), 0)
  }

  const signInAs = (uid: string) => {
    store.transact((doc) => {
      doc.sessions[app] = uid
    })
    notify('SIGNED_IN')
    return { data: { user: current()?.user ?? null, session: current() }, error: null }
  }

  const findEmail = (doc: DemoDoc, email: string) => doc.users.find((u) => !u.is_anonymous && u.email?.toLowerCase() === email.trim().toLowerCase())
  const demoParent = (doc: DemoDoc) => doc.users.find((u) => !u.is_anonymous && doc.tables.children.length > 0
    && doc.tables.children.some((c) => c.owner_id === u.id)) ?? doc.users.find((u) => !u.is_anonymous)

  return {
    /** Used by `useDemoChild` and tests: switch this app's session to an existing user. */
    _signInAs: signInAs,
    async getSession() {
      return { data: { session: current() }, error: null }
    },
    async getUser() {
      const s = current()
      return s
        ? { data: { user: s.user }, error: null }
        : { data: { user: null }, error: authError('Auth session missing!', 400, undefined, 'AuthSessionMissingError') }
    },
    async refreshSession() {
      const s = current()
      return { data: { session: s, user: s?.user ?? null }, error: s ? null : authError('Auth session missing!', 400, undefined, 'AuthSessionMissingError') }
    },
    async setSession() {
      return { data: { session: current(), user: current()?.user ?? null }, error: null }
    },
    onAuthStateChange(callback: (event: AuthEvent, session: DemoSession | null) => void) {
      const listener: Listener = { id: randomUuid(), callback }
      listeners.add(listener)
      const session = current()
      setTimeout(() => {
        if (listeners.has(listener)) callback('INITIAL_SESSION', session)
      }, 0)
      return { data: { subscription: { id: listener.id, callback, unsubscribe: () => void listeners.delete(listener) } } }
    },
    async signUp(credentials: { email?: string; password?: string; options?: { data?: JsonObject } }) {
      const email = (credentials.email ?? '').trim()
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { data: { user: null, session: null }, error: authError('Unable to validate email address: invalid format', 400, 'validation_failed') }
      if (!credentials.password || credentials.password.length < 6) {
        return { data: { user: null, session: null }, error: authError('Password should be at least 6 characters.', 422, 'weak_password', 'AuthWeakPasswordError') }
      }
      const existing = findEmail(store.read(), email)
      if (existing) return { data: { user: null, session: null }, error: authError('User already registered', 422, 'user_already_exists') }
      const uid = store.transact((doc) => {
        const user: UserRow = { id: randomUuid(), email, is_anonymous: false, user_metadata: { ...(credentials.options?.data ?? {}) }, created_at: new Date(store.now()).toISOString() }
        doc.users.push(user)
        addProfile(doc, user, store.now())
        return user.id
      })
      return signInAs(uid)
    },
    async signInWithPassword(credentials: { email?: string; password?: string }) {
      if (!credentials.email || !credentials.password) return { data: { user: null, session: null }, error: authError('Invalid login credentials', 400, 'invalid_credentials') }
      const doc = store.read()
      // Demo: any password works; an unknown email signs in to the sample family (Alex).
      const user = findEmail(doc, credentials.email) ?? demoParent(doc)
      if (!user) return { data: { user: null, session: null }, error: authError('Invalid login credentials', 400, 'invalid_credentials') }
      return signInAs(user.id)
    },
    async signInWithOtp() {
      // Pretend the magic link was sent; nothing leaves the browser in the demo.
      return { data: { user: null, session: null, messageId: null }, error: null }
    },
    async signInAnonymously(options?: { options?: { data?: JsonObject } }) {
      const uid = store.transact((doc) => {
        const user: UserRow = { id: randomUuid(), email: null, is_anonymous: true, user_metadata: { ...(options?.options?.data ?? {}) }, created_at: new Date(store.now()).toISOString() }
        doc.users.push(user)
        return user.id
      })
      return signInAs(uid)
    },
    async signOut() {
      store.transact((doc) => {
        doc.sessions[app] = null
      })
      notify('SIGNED_OUT')
      return { error: null }
    },
    async updateUser(attrs: { email?: string; password?: string; data?: JsonObject }) {
      const doc = store.read()
      const uid = doc.sessions[app]
      const user = doc.users.find((u) => u.id === uid)
      if (!user) return { data: { user: null }, error: authError('Auth session missing!', 400, undefined, 'AuthSessionMissingError') }
      if (attrs.email && user.is_anonymous && doc.tables.devices.some((d) => d.user_id === user.id)) {
        return { data: { user: null }, error: authError('device_accounts_cannot_upgrade', 500, 'unexpected_failure') }
      }
      store.transact((d) => {
        const u = d.users.find((x) => x.id === uid)
        if (!u) return
        if (attrs.data) u.user_metadata = { ...u.user_metadata, ...attrs.data }
        if (attrs.email) {
          u.email = attrs.email.trim()
          if (u.is_anonymous) {
            u.is_anonymous = false
            addProfile(d, u, store.now())
          }
        }
      })
      notify('USER_UPDATED')
      return { data: { user: current()?.user ?? null }, error: null }
    },
    async resetPasswordForEmail() {
      return { data: {}, error: null }
    },
    async exchangeCodeForSession() {
      return { data: { session: current(), user: current()?.user ?? null }, error: null }
    },
    startAutoRefresh() {},
    stopAutoRefresh() {},
  }
}

export type DemoAuth = ReturnType<typeof createDemoAuth>
