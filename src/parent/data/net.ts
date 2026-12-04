/**
 * Calls into supabase()/attempt() that keep the database's error code and details (API.md 1, 9):
 * the parent app needs `not_pending` + its current status to word the request card honestly.
 * Works the same against the demo client (only plain query-builder calls go through here).
 */
import { attempt, friendlyError, isDemo, supabase } from '../../shared/backend'
import type { SupabaseClient } from '@supabase/supabase-js'

export type Res<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: string; readonly code: string | null; readonly details: string | null }

interface DbError {
  readonly message?: string
  readonly code?: string
  readonly details?: string | null
}

type Answer = { data: unknown; error: DbError | null }

const PARENT_MESSAGES: Record<string, string> = {
  not_owner: 'You don’t have access to that.',
  not_found: 'That isn’t there any more.',
  not_pending: 'That request was already answered.',
  invalid_input: 'That wasn’t accepted. Check the values and try again.',
  invalid_timezone: 'That time zone isn’t recognized. Pick one from the list.',
  rate_limited: 'That’s a lot of changes in a minute. Wait a moment and try again.',
  bonus_limit: 'Grown-ups with “Requests only” can give up to 30 minutes a day to each child. You’ve reached that today.',
  not_allowed: 'Another grown-up set this pause, so only a grown-up with full access can lift or shorten it.',
  already_member: 'You’re already in this family. Nothing changed.',
  quest_replaced: 'That set was opened on another screen.',
  try_again: 'Couldn’t make a code just now. Try again.',
  too_many_children: 'You’ve reached the limit of 12 children in one family.',
  too_many_classes: 'You’ve reached the limit of 20 classes.',
  too_many_devices: '6 devices are already linked. Unlink one first.',
  auth: 'Your sign-in ended. Sign in again.',
  too_many_invites: 'You already have 5 invite codes waiting. Cancel one first.',
  too_many_members: 'That family already has 5 grown-ups helping. Ask them to remove someone first.',
  too_many_families: 'You’re already helping in 3 families. Leave one first.',
}

const OFFLINE = 'You’re offline. Connect to the internet and try again.'
const NETWORK = 'Couldn’t reach the server. Check your connection and try again.'

/** True when the failure is the network, not the server saying no. */
export const isNetworkError = (r: { ok: false; code: string | null; error: string }): boolean => r.code === 'network'

function fail(error: string, code: string | null, details: string | null = null): Res<never> {
  return { ok: false, error, code, details }
}

/** Map a database error to a parent-facing sentence. */
export function fromDbError(e: DbError): Res<never> {
  const message = e.message ?? ''
  const code = e.code === 'P0001' && /^[a-z_]+$/.test(message) ? message : null
  // `auth` (no user reached the database) is a lost session: recover it like a dead JWT.
  if (code === 'auth') return fail(PARENT_MESSAGES.auth as string, 'auth')
  if (code) return fail(PARENT_MESSAGES[code] ?? friendlyError(code), code, e.details ?? null)
  if (e.code === '23514') return fail('That wasn’t accepted. Check the values and try again.', 'check_violation')
  if (e.code === 'PGRST301' || e.code === 'PGRST302' || /jwt|refresh_token_not_found|session_not_found/i.test(message)) return fail('Your sign-in ended. Sign in again.', 'auth')
  if (e.code === '42501') return fail('You don’t have access to that.', 'permission')
  if (/fetch|network|Load failed|timed out/i.test(message)) return fail(typeof navigator !== 'undefined' && navigator.onLine === false ? OFFLINE : NETWORK, 'network')
  return fail(friendlyError(message), null)
}

/**
 * Run a query-builder call. The builder's own error comes back as data so the code survives
 * attempt()'s friendly wrapping; attempt() still supplies the timeout and the "no backend" guard.
 */
async function callOnce<T>(run: (db: SupabaseClient) => PromiseLike<Answer>): Promise<Res<T>> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return fail(OFFLINE, 'network')
  const outer = await attempt<Answer>((db) => Promise.resolve(run(db)).then((answer) => ({ data: answer, error: null })))
  if (!outer.ok) {
    const network = /reach the server|internet|timed out/i.test(outer.error)
    return fail(network ? NETWORK : outer.error, network ? 'network' : (outer.code ?? null))
  }
  const answer = outer.data
  if (answer?.error) return fromDbError(answer.error)
  return { ok: true, data: answer?.data as T }
}

const SIGNED_OUT_KEY = 'mj.parent.signedOut'
let recovering: Promise<boolean> | null = null
let signingOut = false

/** A deliberate sign-out is in progress: failed calls must not report "your sign-in ended". */
export function markSigningOut(on = true): void {
  signingOut = on
}

/**
 * A lost session (expired JWT, revoked refresh token) surfaces as PGRST301 or as 42501 from a
 * signed-out role. Refresh once; if there is no session to refresh, sign out with a clear note
 * (critique engineering finding 2, parent side) instead of showing errors on every screen.
 */
function recoverSession(): Promise<boolean> {
  recovering ??= (async () => {
    const db = supabase()
    if (!db) return false
    try {
      const { data } = await db.auth.getSession()
      if (data.session) {
        const refreshed = await db.auth.refreshSession()
        if (!refreshed.error && refreshed.data.session) return true
        // Only a dead token ends the session; a network blip or a 5xx must never sign anyone out.
        const err = refreshed.error as { status?: number; code?: string; message?: string } | null
        const dead = Boolean(err && (/refresh_token_not_found|refresh_token_already_used|session_not_found|invalid refresh token/i.test(`${err.code ?? ''} ${err.message ?? ''}`) || err.status === 400 || err.status === 401))
        if (!dead) return false
      }
    } catch {
      return false
    }
    if (signingOut) return false
    try {
      sessionStorage.setItem(SIGNED_OUT_KEY, 'You were signed out because your sign-in ended. Sign in again to keep going.')
    } catch {
      /* the note is optional */
    }
    try {
      await db.auth.signOut({ scope: 'local' })
    } catch {
      /* already signed out */
    }
    return false
  })().finally(() => {
    window.setTimeout(() => (recovering = null), 5000)
  })
  return recovering
}

/**
 * Run a query-builder call. The builder's own error comes back as data so the code survives
 * attempt()'s friendly wrapping; attempt() still supplies the timeout and the "no backend" guard.
 */
export async function call<T>(run: (db: SupabaseClient) => PromiseLike<Answer>): Promise<Res<T>> {
  const first = await callOnce<T>(run)
  if (first.ok || (first.code !== 'auth' && first.code !== 'permission')) return first
  if (isDemo() || signingOut) return first
  const db = supabase()
  const { data } = (await db?.auth.getSession().catch(() => null)) ?? { data: { session: null } }
  // 42501 with a live session is a real permission problem, not a lost sign-in.
  if (first.code === 'permission' && data?.session && !sessionExpired(data.session)) return first
  return (await recoverSession()) ? callOnce<T>(run) : first
}

function sessionExpired(session: { expires_at?: number }): boolean {
  return typeof session.expires_at === 'number' && session.expires_at * 1000 <= Date.now()
}

export const callRpc = <T>(name: string, args: Record<string, unknown> = {}): Promise<Res<T>> => call<T>((db) => db.rpc(name, args))

/** Keep the value, drop the error: for screens that map a Res<T> to Res<U>. */
export function mapRes<T, U>(r: Res<T>, f: (v: T) => U): Res<U> {
  return r.ok ? { ok: true, data: f(r.data) } : r
}
