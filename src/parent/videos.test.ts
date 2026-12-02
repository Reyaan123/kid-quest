import { describe, expect, it } from 'vitest'
import { MAX_VIDEOS, addVideo, removeVideo, titleFromOembed } from './videos'

describe('videos', () => {
  it('adds, rejects duplicates and enforces the cap', () => {
    const a = { id: 'dQw4w9WgXcQ', title: 'A' }
    const first = addVideo([], a)
    expect('videos' in first && first.videos).toEqual([a])
    expect(addVideo([a], a)).toEqual({ error: 'That video is already on the list.' })
    const full = Array.from({ length: MAX_VIDEOS }, (_, i) => ({ id: `id${i}`.padEnd(11, 'x'), title: 't' }))
    expect('error' in addVideo(full, a)).toBe(true)
  })

  it('removes by id without mutating', () => {
    const list = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }]
    expect(removeVideo(list, 'a')).toEqual([{ id: 'b', title: 'B' }])
    expect(list).toHaveLength(2)
  })

  it('reads oembed titles with a fallback', () => {
    expect(titleFromOembed({ title: ' Cool  ' })).toBe('Cool')
    expect(titleFromOembed({})).toBe('Video')
    expect(titleFromOembed(null)).toBe('Video')
  })
})
