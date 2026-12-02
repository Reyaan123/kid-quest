/** Shared helpers for kid-app unit tests. */
import { DEFAULT_SETTINGS, type StorageLike } from '../logic/store'
import type { KidState, QuestAward, Result } from '../shared/backend'
import type { RpcFn } from './sync'

export class MemoryStorage implements StorageLike {
  readonly data = new Map<string, string>()
  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value)
  }
  removeItem(key: string): void {
    this.data.delete(key)
  }
}

export function kidState(overrides: Partial<KidState['child']> = {}): KidState {
  return {
    child: {
      id: 'child-1',
      nickname: 'Ava',
      avatar: 'owl',
      settings: DEFAULT_SETTINGS,
      videos: [],
      balance_seconds: 600,
      earned_date: null,
      earned_seconds: 0,
      stars: 4,
      quests_done: 2,
      locked: false,
      ...overrides,
    },
    lessons: [],
  }
}

export const award = (overrides: Partial<QuestAward> = {}): QuestAward => ({
  passed: true,
  stars: 3,
  seconds_awarded: 600,
  capped: false,
  balance_seconds: 1200,
  ...overrides,
})

export const ok = <T>(data: T): Result<T> => ({ ok: true, data })
export const fail = (error: string, code?: string): Result<never> => (code ? { ok: false, error, code } : { ok: false, error })
export const OFFLINE = 'Can’t reach the server. Check the internet connection.'

export interface Call {
  readonly name: string
  readonly args: Record<string, unknown>
}

/** A scripted rpc: each handler answers one rpc name; calls are recorded. */
export function fakeRpc(handlers: Record<string, (args: Record<string, unknown>) => Result<unknown>>): { rpc: RpcFn; calls: Call[] } {
  const calls: Call[] = []
  const rpc = (async (name: string, args: Record<string, unknown> = {}) => {
    calls.push({ name, args })
    const handler = handlers[name]
    return handler ? handler(args) : fail('no handler')
  }) as RpcFn
  return { rpc, calls }
}
