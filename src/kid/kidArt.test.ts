import { describe, expect, it } from 'vitest'
import { initials, monogram } from './kidArt'
import { asAvatar } from './model'

describe('initials', () => {
  it('uses the first letter of up to two words', () => {
    expect(initials('ava')).toBe('A')
    expect(initials('  mia  lee kim ')).toBe('ML')
  })
  it('falls back for empty names', () => {
    expect(initials('   ')).toBe('?')
  })
})

describe('monogram', () => {
  it('escapes the name and accent', () => {
    const out = monogram('<b>x', 'blue">', 40)
    expect(out).not.toContain('<b>')
    expect(out).toContain('&gt;" style')
    expect(out).toContain('&lt;</span>')
  })
})

describe('asAvatar', () => {
  it('keeps colours, maps old animals and defaults the rest', () => {
    expect(asAvatar('teal')).toBe('teal')
    expect(asAvatar('owl')).toBe('purple')
    expect(asAvatar('dragon')).toBe('blue')
    expect(asAvatar(7)).toBe('blue')
  })
})
