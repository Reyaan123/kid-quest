import { afterEach, describe, expect, it, vi } from 'vitest'
import { newId } from './ids'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('newId', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('makes a v4 uuid with the built-in generator', () => {
    expect(newId()).toMatch(UUID)
  })

  it('falls back when randomUUID is missing', () => {
    vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => a.fill(7) })
    expect(newId()).toMatch(UUID)
  })

  it('falls back when crypto is missing entirely and stays unique', () => {
    vi.stubGlobal('crypto', undefined)
    const ids = new Set(Array.from({ length: 50 }, newId))
    expect(ids.size).toBe(50)
    for (const id of ids) expect(id).toMatch(UUID)
  })
})
