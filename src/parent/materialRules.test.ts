import { describe, expect, it } from 'vitest'
import {
  MATERIAL_MAX_CHARS, cleanMaterial, excerpt, isTextFile, normalizeMatches, passagesFor, similarityLabel,
  titleFromFileName, validateMaterial,
} from './materialRules'

describe('materialRules', () => {
  it('validates title and size', () => {
    expect(validateMaterial('', 'x'.repeat(50))).toMatch(/title/)
    expect(validateMaterial('T', 'short')).toMatch(/text/)
    expect(validateMaterial('T', 'x'.repeat(MATERIAL_MAX_CHARS + 1))).toMatch(/too long/)
    expect(validateMaterial('T', 'A decent paragraph about plants.')).toBeNull()
  })

  it('cleans and caps material', () => {
    const c = cleanMaterial('  Title\u0000 ', `${'a'.repeat(MATERIAL_MAX_CHARS)}zzz`)
    expect(c.title).toBe('Title')
    expect(c.content).toHaveLength(MATERIAL_MAX_CHARS)
  })

  it('accepts text files and derives titles', () => {
    expect(isTextFile('notes.TXT')).toBe(true)
    expect(isTextFile('a.md')).toBe(true)
    expect(isTextFile('a.pdf')).toBe(false)
    expect(titleFromFileName('week_3-plants.md')).toBe('week 3 plants')
  })

  it('normalises search responses of any shape', () => {
    const item = { material_id: 'm1', title: 'Plants', content: ' Roots drink. ', similarity: 1.4 }
    expect(normalizeMatches([item])[0]).toEqual({ materialId: 'm1', title: 'Plants', content: 'Roots drink.', similarity: 1 })
    expect(normalizeMatches({ results: [item] })).toHaveLength(1)
    expect(normalizeMatches({ matches: [item, { content: '' }, 5] })).toHaveLength(1)
    expect(normalizeMatches({ chunks: [{ content: 'x' }] })[0]).toMatchObject({ title: 'Material', similarity: 0 })
    expect(normalizeMatches('nope')).toEqual([])
    expect(normalizeMatches(null)).toEqual([])
  })

  it('filters passages by chosen materials', () => {
    const ms = normalizeMatches([
      { material_id: 'a', content: 'one', similarity: 0.9 },
      { material_id: 'b', content: 'two', similarity: 0.8 },
    ])
    expect(passagesFor(ms, [])).toEqual(['one', 'two'])
    expect(passagesFor(ms, ['b'])).toEqual(['two'])
    expect(similarityLabel(0.876)).toBe('88% match')
  })

  it('excerpts long text', () => {
    expect(excerpt('a  b\n c')).toBe('a b c')
    expect(excerpt('x'.repeat(400), 50)).toHaveLength(50)
  })
})
