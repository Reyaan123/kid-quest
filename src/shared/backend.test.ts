import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fakeDb = { rpc: vi.fn() }
vi.mock('@supabase/supabase-js', () => ({ createClient: () => fakeDb }))

import { attempt, codeOf, friendlyError, rpc } from './backend'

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
