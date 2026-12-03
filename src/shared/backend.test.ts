import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const fakeDb = { rpc: vi.fn() }
vi.mock('@supabase/supabase-js', () => ({ createClient: () => fakeDb }))

import { attempt, backendReady, codeOf, demoInfo, friendlyError, initBackend, isConfigured, isDemo, rpc, supabase } from './backend'

// The apps await initBackend() before mounting; load both backends once for these tests.
beforeAll(async () => {
  await initBackend({})
  await initBackend({ url: 'http://localhost:54321', anonKey: 'anon' })
})

describe('initBackend', () => {
  it('reports ready once the needed backend is loaded', () => {
    expect(backendReady({})).toBe(true)
    expect(backendReady({ url: 'http://localhost:54321', anonKey: 'anon' })).toBe(true)
  })
})

describe('codeOf', () => {
  it('finds coded business errors in raw and friendly text', () => {
    expect(codeOf('P0001: too_fast')).toBe('too_fast')
    expect(codeOf('invalid_input')).toBe('invalid_input')
    expect(codeOf(friendlyError('rate_limited'))).toBe('rate_limited')
    expect(codeOf(friendlyError('not_paired'))).toBe('not_paired')
    expect(codeOf(friendlyError('too_fast'))).toBe('too_fast')
  })

  it('returns null for transport and server failures', () => {
    for (const text of ['TypeError: Load failed', 'Failed to fetch', 'timed out', 'Internal Server Error', '']) {
      expect(codeOf(text)).toBeNull()
    }
  })
})

describe('friendlyError', () => {
  it('treats Safari "Load failed" and timeouts as a connection problem', () => {
    expect(friendlyError(new TypeError('Load failed'))).toMatch(/Can’t reach the server/)
    expect(friendlyError('timed out')).toMatch(/Can’t reach the server/)
  })

  it('explains too_fast kindly', () => {
    expect(friendlyError('too_fast')).toMatch(/Take your time/)
  })
})

describe('attempt', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://localhost:54321')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
    fakeDb.rpc.mockReset()
  })
  afterEach(() => vi.unstubAllEnvs())

  it('turns a hung request into a retryable failure instead of hanging', async () => {
    const res = await attempt(() => new Promise(() => undefined), 20)
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.error).toMatch(/Can’t reach the server/)
      expect(res.code).toBeUndefined()
    }
  })

  it('reports a request with no signed-in user as code auth (not not_paired), and never matches words that merely contain "auth"', async () => {
    fakeDb.rpc.mockResolvedValue({ data: null, error: { message: 'auth' } })
    expect(await rpc('kid_state')).toMatchObject({ ok: false, code: 'auth' })
    fakeDb.rpc.mockResolvedValue({ data: null, error: { message: 'permission denied: author not authenticated' } })
    const res = await rpc('kid_state')
    expect(res).toMatchObject({ ok: false })
    expect((res as { code?: string }).code).toBeUndefined()
    expect(friendlyError('auth')).toMatch(/session/i)
  })

  it('passes the server error code through', async () => {
    fakeDb.rpc.mockResolvedValue({ data: null, error: { message: 'too_fast' } })
    const res = await rpc('award_quest', { p_quest: 'q', p_correct: 1 })
    expect(res).toMatchObject({ ok: false, code: 'too_fast' })
  })

  it('returns data on success', async () => {
    fakeDb.rpc.mockResolvedValue({ data: { quest_id: 'x', total: 5 }, error: null })
    expect(await rpc('start_quest', { p_subject: 'math' })).toEqual({ ok: true, data: { quest_id: 'x', total: 5 } })
  })
})

describe('demo mode', () => {
  const memory = () => {
    const map = new Map<string, string>()
    return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) }
  }
  const at = (path: string) => {
    vi.stubGlobal('location', { pathname: path, search: path.includes('?') ? path.slice(path.indexOf('?')) : '', href: `https://example.test${path}` })
  }
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', memory())
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('is on without Supabase env vars, and the apps run connected against the demo client', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    at('/parent/')
    expect(isDemo()).toBe(true)
    expect(isConfigured()).toBe(true)
    expect((supabase() as unknown as { isDemo?: boolean }).isDemo).toBe(true)
    const today = await rpc<{ child: { nickname: string } }[]>('today_overview')
    expect(today.ok && today.data.map((c) => c.child.nickname)).toEqual(['Maya', 'Theo'])
    expect(demoInfo()).toMatchObject({ on: true, app: 'parent', text: 'Demo · Sample family, saved only in this browser', canExit: false })
  })

  it('is off with a backend unless the tab asked for ?demo=1 (sticky), and ?demo=0 turns it off', () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://localhost:54321')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
    at('/parent/')
    expect(isDemo()).toBe(false)
    expect(demoInfo()).toBeNull()
    at('/parent/?demo=1')
    expect(isDemo()).toBe(true)
    at('/parent/#today')
    expect(isDemo()).toBe(true)
    expect(demoInfo()?.canExit).toBe(true)
    at('/kid/?demo=0')
    expect(isDemo()).toBe(false)
    expect(supabase()).toBe(fakeDb)
  })

  it('names the kid device in the strip, switches child, and passes error details through', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    at('/kid/')
    const info = demoInfo()
    expect(info).toMatchObject({ app: 'kid', childName: 'Maya', text: 'Demo · Maya’s device', tip: expect.stringMatching(/another tab/) })
    const theo = info?.children.find((c) => c.nickname === 'Theo')
    expect(await info?.useChild(theo?.id ?? '')).toBe(true)
    expect(demoInfo()?.text).toBe('Demo · Theo’s device')
    const state = await rpc<{ child: { nickname: string } }>('kid_state')
    expect(state.ok && state.data.child.nickname).toBe('Theo')
    expect(await rpc('request_time', { p_minutes: 7, p_reason: 'weekend' })).toMatchObject({ ok: false, code: 'invalid_input' })
    at('/parent/')
    const stale = await rpc('decide_request', { p_id: '7e9a0f1c-0000-4000-8000-000000000000', p_approve: true })
    expect(stale).toMatchObject({ ok: false, code: 'not_found', error: expect.stringMatching(/couldn’t be found/) })
  })
})
