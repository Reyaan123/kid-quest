import { describe, expect, it } from 'vitest'
import { parseRoute, routeHash } from './route'

describe('route', () => {
  it('parses tabs, pages and ids', () => {
    expect(parseRoute('#classes')).toEqual({ tab: 'classes', page: '', id: '' })
    expect(parseRoute('#/family/child/abc-123')).toEqual({ tab: 'family', page: 'child', id: 'abc-123' })
    expect(parseRoute('#lessons/materials')).toEqual({ tab: 'lessons', page: 'materials', id: '' })
    expect(parseRoute('#lessons/edit/x1')).toEqual({ tab: 'lessons', page: 'edit', id: 'x1' })
  })

  it('falls back safely', () => {
    expect(parseRoute('')).toEqual({ tab: 'family', page: '', id: '' })
    expect(parseRoute('#access_token=abc&type=magiclink')).toEqual({ tab: 'family', page: '', id: '' })
    expect(parseRoute('#family/child')).toEqual({ tab: 'family', page: '', id: '' })
    expect(parseRoute('#family/child/bad id!')).toEqual({ tab: 'family', page: '', id: '' })
    expect(parseRoute('#account/child/abc')).toEqual({ tab: 'account', page: '', id: '' })
  })

  it('builds hashes', () => {
    expect(routeHash({ tab: 'family' })).toBe('#family')
    expect(routeHash({ tab: 'lessons', page: 'edit', id: 'q' })).toBe('#lessons/edit/q')
  })
})
