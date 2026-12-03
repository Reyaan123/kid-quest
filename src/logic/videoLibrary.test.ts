import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, test } from 'vitest'
// @ts-expect-error plain .mjs script without type declarations
import { parseLibrary, titleMatches } from '../../scripts/verify-videos.mjs'
import { STARTER_VIDEOS } from './content'
import { isVideoId } from './youtube'
import { DEFAULT_VIDEO_COUNT, defaultVideos, LIBRARY, TODDLER_BLOCKLIST } from './videoLibrary'

const BANDS = [1, 2, 3] as const
const CATEGORIES = ['Science', 'Nature & animals', 'Math', 'Stories & reading', 'Art & making', 'How things work']

describe('curated video library (PRODUCT 15)', () => {
  test('at least 36 unique, well-formed ids', () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(36)
    expect(new Set(LIBRARY.map((v) => v.id)).size).toBe(LIBRARY.length)
    for (const v of LIBRARY) {
      expect(isVideoId(v.id), v.id).toBe(true)
      expect(v.title.length, v.id).toBeGreaterThan(2)
      expect(v.title.length, v.id).toBeLessThanOrEqual(60)
      expect(v.channel, v.id).toBeTruthy()
      expect(v.minutes, v.id).toBeGreaterThan(0)
      expect(v.bands.length, v.id).toBeGreaterThan(0)
    }
  })
  test('12 to 20 videos per band, at least 6 per category', () => {
    for (const band of BANDS) {
      const n = LIBRARY.filter((v) => v.bands.includes(band)).length
      expect(n, `band ${band}`).toBeGreaterThanOrEqual(12)
      expect(n, `band ${band}`).toBeLessThanOrEqual(20)
    }
    for (const c of CATEGORIES) expect(LIBRARY.filter((v) => v.category === c).length, c).toBeGreaterThanOrEqual(6)
  })
  test('each band has 8 band-matched defaults across at least 5 categories', () => {
    for (const band of BANDS) {
      const ids = defaultVideos(band).map((v) => v.id)
      expect(ids).toHaveLength(DEFAULT_VIDEO_COUNT)
      const picked = LIBRARY.filter((v) => ids.includes(v.id))
      expect(picked.every((v) => v.bands.includes(band))).toBe(true)
      expect(new Set(picked.map((v) => v.category)).size).toBeGreaterThanOrEqual(5)
    }
  })
  test('STARTER_VIDEOS comes from the library', () => {
    expect(STARTER_VIDEOS.length).toBe(DEFAULT_VIDEO_COUNT)
    for (const v of STARTER_VIDEOS) expect(LIBRARY.some((x) => x.id === v.id)).toBe(true)
  })
  test('no toddler or nursery-rhyme video anywhere in src/logic (titles, channels or source text)', () => {
    for (const v of LIBRARY) for (const re of TODDLER_BLOCKLIST) expect(re.test(`${v.title} ${v.channel}`), v.id).toBe(false)
    const files: string[] = []
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name)
        if (statSync(p).isDirectory()) walk(p)
        else if (/\.ts$/.test(name) && !/\.test\.ts$/.test(name) && !p.endsWith('videoLibrary.ts')) files.push(p)
      }
    }
    walk(resolve(__dirname))
    for (const f of files) {
      const text = readFileSync(f, 'utf8')
      for (const re of TODDLER_BLOCKLIST) expect(re.test(text), `${f} matches ${re}`).toBe(false)
    }
    for (const old of ['XqZsoesa55w', 'e_04ZrNroTo', 'pZw9veQ76fo', 'hq3yfQnllfQ', '75NQK-Sm1YY'])
      for (const f of files) expect(readFileSync(f, 'utf8').includes(old), `${f} still has ${old}`).toBe(false)
  })
  test('the verify script reads every library entry (the file stays one entry per line)', () => {
    const parsed = parseLibrary(readFileSync(resolve(__dirname, 'videoLibrary.ts'), 'utf8')) as { id: string; title: string; channel: string; bands: number[] }[]
    expect(parsed.map((p) => p.id)).toEqual(LIBRARY.map((v) => v.id))
    expect(parsed.map((p) => p.channel)).toEqual(LIBRARY.map((v) => v.channel))
    expect(parsed.map((p) => p.bands)).toEqual(LIBRARY.map((v) => [...v.bands]))
  })
  test('title matching ignores case and punctuation but needs every word', () => {
    expect(titleMatches('Sophie’s Masterpiece', "'Sophie's Masterpiece' read by CCH Pounder")).toBe(true)
    expect(titleMatches('Numberblocks: Count in 2s', '@Numberblocks- Count in 2s | Homeschooling')).toBe(true)
    expect(titleMatches('Baby Shark', 'Numberblocks: One')).toBe(false)
  })
})
