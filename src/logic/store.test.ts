import { describe, expect, test } from 'vitest'
import { STORAGE_KEY, defaultState, exportBackup, importBackup, loadState, sanitizeSettings, sanitizeState, sanitizeVideos, saveState, type StorageLike } from './store'
import { STARTER_VIDEOS } from './content'

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data = { ...initial }
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) }
}

describe('sanitizeSettings', () => {
  test('clamps out-of-range values', () => {
    const s = sanitizeSettings({ minutesPerQuest: 999, dailyMaxMinutes: -1, questionsPerQuest: 4, passMark: 9, difficulty: 7 })
    expect(s).toEqual({ minutesPerQuest: 60, dailyMaxMinutes: 5, questionsPerQuest: 4, passMark: 4, difficulty: 3, subjects: ['math', 'spelling', 'reading', 'patterns'] })
  })
  test('subjects: missing or junk means all four; invalid values are dropped; order is canonical', () => {
    expect(sanitizeSettings({}).subjects).toEqual(['math', 'spelling', 'reading', 'patterns'])
    expect(sanitizeSettings({ subjects: 'math' }).subjects).toEqual(['math', 'spelling', 'reading', 'patterns'])
    expect(sanitizeSettings({ subjects: [] }).subjects).toEqual(['math', 'spelling', 'reading', 'patterns'])
    expect(sanitizeSettings({ subjects: ['reading', 'bogus', 'math', 'math'] }).subjects).toEqual(['math', 'reading'])
  })
  test('falls back to defaults for junk', () => {
    expect(sanitizeSettings('nope')).toEqual(defaultState().settings)
    expect(sanitizeSettings({ minutesPerQuest: 'ten' }).minutesPerQuest).toBe(10)
  })
})

describe('sanitizeVideos', () => {
  test('drops invalid and duplicate ids and trims titles', () => {
    const vids = sanitizeVideos([
      { id: 'XqZsoesa55w', title: '  Shark  ' },
      { id: 'XqZsoesa55w', title: 'dup' },
      { id: 'bad', title: 'x' },
      'junk',
      { id: 'e_04ZrNroTo' },
    ])
    expect(vids).toEqual([
      { id: 'XqZsoesa55w', title: 'Shark' },
      { id: 'e_04ZrNroTo', title: 'Video' },
    ])
  })
  test('missing list gives the starter videos; empty list stays empty', () => {
    expect(sanitizeVideos(undefined)).toEqual(STARTER_VIDEOS)
    expect(sanitizeVideos([])).toEqual([])
  })
})

describe('sanitizeState', () => {
  test('rejects a malformed pin hash and bad dates', () => {
    const s = sanitizeState({ pinHash: '1234', earnedToday: { date: 'yesterday', seconds: 50 }, childName: 'A'.repeat(50) })
    expect(s.pinHash).toBeNull()
    expect(s.earnedToday).toEqual({ date: '', seconds: 0 })
    expect(s.childName).toHaveLength(20)
  })
  test('non-objects give the default state', () => {
    expect(sanitizeState(null)).toEqual(defaultState())
    expect(sanitizeState([1, 2])).toEqual(defaultState())
  })
})

describe('load and save', () => {
  test('round-trips state through storage', () => {
    const storage = memoryStorage()
    const state = { ...defaultState(), childName: 'Ava', stars: 4 }
    expect(saveState(storage, state)).toBe(true)
    expect(loadState(storage)).toEqual({ state, recovered: false })
  })
  test('first run is not reported as recovered', () => {
    expect(loadState(memoryStorage()).recovered).toBe(false)
  })
  test('corrupt data falls back and is reported', () => {
    const result = loadState(memoryStorage({ [STORAGE_KEY]: '{not json' }))
    expect(result.recovered).toBe(true)
    expect(result.state).toEqual(defaultState())
  })
  test('storage errors are handled', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(loadState(broken).recovered).toBe(true)
    expect(saveState(broken, defaultState())).toBe(false)
  })
})

describe('backups', () => {
  test('export then import restores the state', () => {
    const state = { ...defaultState(), childName: 'Kai', balanceSeconds: 120 }
    expect(importBackup(exportBackup(state, new Date(0)))).toEqual(state)
  })
  test('rejects files that are not backups', () => {
    expect(() => importBackup('hello')).toThrow('not valid JSON')
    expect(() => importBackup('{"kind":"other"}')).toThrow('not a Kid Quest backup')
  })
})
