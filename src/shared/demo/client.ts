/**
 * A stand-in for the supabase-js v2 client, backed by the demo store. It implements the parts the apps use:
 * `rpc`, `from`, `channel` / `removeChannel`, `auth` and `functions.invoke`, with the database's semantics.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Ctx } from './access'
import { createDemoAuth } from './auth'
import { createDemoFunctions } from './functions'
import { randomUuid } from './ids'
import { DemoQuery, failureResponse, type Exec, type PostgrestResponse } from './query'
import { DemoChannel, type Visibility } from './realtime'
import { callRpc } from './rpc'
import type { DemoStore } from './store'
import { DbError, type AppKey, type DemoDoc, type Json } from './types'

export interface DemoClientOptions {
  readonly store: DemoStore
  readonly app: AppKey
  readonly newId?: () => string
}

/** The thenable `rpc()` returns; `single`/`maybeSingle`/`limit` work on set-returning results. */
class DemoRpcCall implements PromiseLike<PostgrestResponse> {
  private mode: 'single' | 'maybe' | null = null
  private max: number | null = null
  private shouldThrow = false
  private readonly runCall: () => Json

  constructor(runCall: () => Json) {
    this.runCall = runCall
  }

  single(): this {
    this.mode = 'single'
    return this
  }
  maybeSingle(): this {
    this.mode = 'maybe'
    return this
  }
  limit(n: number): this {
    this.max = n
    return this
  }
  select(): this { return this }
  abortSignal(): this { return this }
  returns(): this { return this }
  throwOnError(): this {
    this.shouldThrow = true
    return this
  }

  private result(): PostgrestResponse {
    try {
      let data = this.runCall()
      if (Array.isArray(data) && this.max !== null) data = data.slice(0, this.max)
      if (this.mode && Array.isArray(data)) {
        if (data.length === 1) data = data[0]
        else if (data.length === 0 && this.mode === 'maybe') data = null
        else return failureResponse(new DbError('PGRST116', 'JSON object requested, multiple (or no) rows returned', `The result contains ${data.length} rows`))
      }
      return { data, error: null, count: null, status: 200, statusText: 'OK' }
    } catch (err) {
      return failureResponse(err)
    }
  }

  then<A = PostgrestResponse, B = never>(
    onfulfilled?: ((value: PostgrestResponse) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return Promise.resolve()
      .then(() => this.result())
      .then((res) => {
        if (this.shouldThrow && res.error) throw Object.assign(new Error(res.error.message), res.error)
        return res
      })
      .then(onfulfilled, onrejected)
  }
}

const withoutUndefined = (args: Record<string, unknown>) => Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined))

export function createDemoClient(options: DemoClientOptions) {
  const { store, app } = options
  const newId = options.newId ?? randomUuid
  const ctxFor = (doc: DemoDoc): Ctx => ({ doc, uid: doc.sessions[app], now: store.now(), newId })
  const exec: Exec = (fn) => store.transact((doc) => fn(ctxFor(doc)))

  // One parsed snapshot per delivery burst, so realtime RLS checks do not re-read storage per row.
  let cached: DemoDoc | null = null
  const visible: Visibility = (fn) => {
    if (!cached) {
      cached = store.read()
      setTimeout(() => { cached = null }, 0)
    }
    return fn(ctxFor(cached))
  }

  const channels = new Set<DemoChannel>()
  const client = {
    /** Lets app code (and tests) tell the demo client apart: `'isDemo' in db`. */
    isDemo: true as const,
    auth: createDemoAuth(store, app),
    functions: createDemoFunctions(store, exec, () => undefined),
    from: (table: string) => new DemoQuery(exec, table),
    rpc: (name: string, args: Record<string, unknown> = {}) => new DemoRpcCall(() => exec((ctx) => callRpc(ctx, name, withoutUndefined(args)))),
    channel: (name: string) => {
      const ch = new DemoChannel(name, visible, (cb) => store.onChanges(cb))
      channels.add(ch)
      return ch
    },
    removeChannel: async (ch: DemoChannel): Promise<'ok'> => {
      channels.delete(ch)
      return ch.unsubscribe()
    },
    removeAllChannels: async (): Promise<'ok'[]> => {
      const all = [...channels]
      channels.clear()
      return Promise.all(all.map((ch) => ch.unsubscribe()))
    },
    getChannels: () => [...channels],
    schema: () => client,
  }
  return client
}

export type DemoClient = ReturnType<typeof createDemoClient>

/** The demo client typed as the real one, so app code needs no special cases. */
export const asSupabase = (c: DemoClient): SupabaseClient => c as unknown as SupabaseClient
