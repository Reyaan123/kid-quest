/**
 * Calls into supabase()/attempt() that keep the database's error code and details (API.md 1, 9):
 * the parent app needs `not_pending` + its current status to word the request card honestly.
 * Works the same against the demo client (only plain query-builder calls go through here).
 */
import { attempt, friendlyError } from '../../shared/backend'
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
  invalid_timezone: 'That time zone isn’t recognised. Pick one from the list.',
  rate_limited: 'Too many tries. Wait a few minutes and try again.',
  try_again: 'Couldn’t make a code just now. Try again.',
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
  if (code) return fail(PARENT_MESSAGES[code] ?? friendlyError(code), code, e.details ?? null)
  if (e.code === '23514') return fail('That wasn’t accepted. Check the values and try again.', 'check_violation')
  if (e.code === '42501') return fail('You don’t have access to that.', 'permission')
  if (/fetch|network|Load failed|timed out/i.test(message)) return fail(typeof navigator !== 'undefined' && navigator.onLine === false ? OFFLINE : NETWORK, 'network')
  return fail(friendlyError(message), null)
}

/**
 * Run a query-builder call. The builder's own error comes back as data so the code survives
 * attempt()'s friendly wrapping; attempt() still supplies the timeout and the "no backend" guard.
 */
export async function call<T>(run: (db: SupabaseClient) => PromiseLike<Answer>): Promise<Res<T>> {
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

export const callRpc = <T>(name: string, args: Record<string, unknown> = {}): Promise<Res<T>> => call<T>((db) => db.rpc(name, args))

/** Keep the value, drop the error: for screens that map a Res<T> to Res<U>. */
export function mapRes<T, U>(r: Res<T>, f: (v: T) => U): Res<U> {
  return r.ok ? { ok: true, data: f(r.data) } : r
}
