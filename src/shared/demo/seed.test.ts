import { describe, expect, it } from 'vitest'
import { validQuestDetail, validSchedule, validSettings, validVideos, validWordList } from './rules'
import { createSeed, DEMO_VIDEOS, demoIds, HISTORY_DAYS, seedPlayStates } from './seed'
import { LA, T0 } from './testkit'
import { addDays, localDate } from './time'

// The ids verified against YouTube oEmbed (STARTER_VIDEOS in src/logic/content.ts at the time of writing).
const VERIFIED_IDS = new Set(['75NQK-Sm1YY', 'hq3yfQnllfQ', 'pZw9veQ76fo', 'e_04ZrNroTo', 'XqZsoesa55w'])

describe('createSeed', () => {
  it('is deterministic for the same instant and zone', () => {
    expect(createSeed(T0, LA)).toEqual(createSeed(T0, LA))
  })

  it('keeps people, children and devices on fixed ids at any time of day', () => {
    const ids = demoIds()
    for (const t of [T0, T0 + 5 * 3600_000, T0 + 13 * 3600_000]) {
      const doc = createSeed(t, LA)
      expect(doc.tables.children.map((c) => c.id)).toEqual([ids.maya, ids.theo])
      expect(doc.sessions).toEqual({ grownup: ids.parent, kid: ids.mayaDevice })
    }
  })

  it('builds the sample family from PRODUCT.md section 9', () => {
    const doc = createSeed(T0, LA)
    expect(doc.tables.profiles[0]).toMatchObject({ display_name: 'Alex', timezone: LA, onboarded: true })
    expect(doc.tables.children.map((c) => [c.nickname, c.avatar, c.settings.difficulty])).toEqual([['Maya', 'teal', 2], ['Theo', 'gold', 1]])
    expect(doc.tables.devices.map((d) => d.label)).toEqual(['Maya’s iPad', 'Family iPhone'])
    expect(doc.tables.children[0].word_list).toHaveLength(10)
    expect(doc.tables.lessons[0]).toMatchObject({ status: 'published' })
  })

  it('stores only valid rows (the CHECK constraints would accept them)', () => {
    const doc = createSeed(T0, LA)
    for (const c of doc.tables.children) {
      expect(validSettings(c.settings)).toBe(true)
      expect(validSchedule(c.schedule)).toBe(true)
      expect(validWordList(c.word_list)).toBe(true)
      expect(validVideos(c.videos)).toBe(true)
    }
    for (const q of doc.tables.quest_log) {
      expect(q.detail === null || validQuestDetail(q.detail)).toBe(true)
      expect(q.detail?.filter((d) => d.ok).length).toBe(q.correct)
    }
  })

  it('uses only verified video ids', () => {
    expect(DEMO_VIDEOS.every((v) => VERIFIED_IDS.has(v.id))).toBe(true)
    const doc = createSeed(T0, LA)
    for (const e of doc.tables.activity_events.filter((x) => x.kind === 'play' && x.data.type === 'video')) {
      expect(VERIFIED_IDS.has(String(e.data.ref))).toBe(true)
    }
  })

  it('spans 14 family-local days and never writes the future', () => {
    const doc = createSeed(T0, LA)
    const days = new Set(doc.tables.quest_log.map((q) => localDate(Date.parse(q.created_at), LA)))
    expect([...days].every((d) => d >= addDays(localDate(T0, LA), -(HISTORY_DAYS - 1)))).toBe(true)
    expect(days.size).toBeGreaterThanOrEqual(9)
    const latest = [...doc.tables.activity_events.map((e) => e.ended_at ?? e.at), ...doc.tables.quest_log.map((q) => q.created_at)].sort().pop()
    expect(Date.parse(latest as string)).toBeLessThanOrEqual(T0)
    const ids = doc.tables.activity_events.map((e) => e.id)
    expect(ids).toEqual([...ids].sort((a, b) => a - b))
    expect(doc.seq.activity_events).toBe(Math.max(...ids))
  })

  it('opens on the live moment: Maya asking for 10 minutes a minute ago', () => {
    const doc = createSeed(T0, LA)
    const pending = doc.tables.time_requests.filter((r) => r.status === 'pending')
    expect(pending).toHaveLength(1)
    expect(pending[0]).toMatchObject({ child_id: demoIds().maya, minutes: 10, reason: 'finish_video', created_at: new Date(T0 - 60_000).toISOString() })
    expect(doc.tables.children[0].balance_seconds).toBeLessThan(300)
    const outcomes = doc.tables.time_requests.map((r) => r.status).sort()
    expect(outcomes).toEqual(['approved', 'approved', 'approved', 'denied', 'denied', 'expired', 'pending'])
  })

  it('has history kinds for every activity row type', () => {
    const kinds = new Set(createSeed(T0, LA).tables.activity_events.map((e) => e.kind))
    for (const k of ['practice', 'play', 'bonus', 'request', 'decision', 'pause', 'resume', 'pause_ended', 'rules', 'words', 'device_linked']) {
      expect(kinds.has(k)).toBe(true)
    }
  })

  it('keeps Maya explorable at any hour and Theo on a schedule', () => {
    const doc = createSeed(T0, LA)
    expect(seedPlayStates(doc, T0)).toEqual({ Maya: 'ok', Theo: 'ok' })
    expect(seedPlayStates(doc, Date.parse('2026-12-03T05:00:00Z'))).toEqual({ Maya: 'ok', Theo: 'bedtime' })
  })
})
