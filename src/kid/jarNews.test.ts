/** Jar news (round 2 `jar_events`): the child's words and the device's "last seen" marker. */
import { describe, expect, it } from 'vitest'
import { jarEventLine, jarEventSentence, markAllSeen, markAnswerSeen, readSeen, seenKey, unseenEvents, writeSeen } from './jarNews'
import { sanitizeJarEvents, type JarEvent } from './state'
import { MemoryStorage } from './testkit'

const ev = (over: Partial<JarEvent> = {}): JarEvent => ({
  id: 1,
  kind: 'gift',
  minutes: 10,
  actorName: 'grandma',
  reason: null,
  note: null,
  at: '2026-12-03T15:00:00.000Z',
  ...over,
})

describe('jarEventLine', () => {
  it('names the grown-up who gave minutes, with their note', () => {
    expect(jarEventLine(ev())).toEqual({ title: 'Grandma gave you 10 minutes', detail: '' })
    expect(jarEventLine(ev({ note: 'dinner' })).detail).toMatch(/^Grandma says: /)
  })

  it('never names a grown-up for something a rule did', () => {
    const auto = jarEventLine(ev({ kind: 'auto_answer', actorName: null, minutes: 5 }))
    expect(auto.title).toBe('You got 5 minutes more')
    expect(auto.detail).toBe('Your grown-up set this up to say yes.')
    const carry = jarEventLine(ev({ kind: 'take_back', actorName: null, minutes: -40, reason: 'carry_over' }))
    expect(carry.title).toBe('40 minutes left your jar overnight')
    for (const l of [auto, carry]) expect(JSON.stringify(l)).not.toMatch(/Grandma|Alex/)
    // A gift from a grown-up who was removed since: no name, and no "set this up" claim.
    expect(jarEventLine(ev({ actorName: null }))).toEqual({ title: 'You got 10 minutes more', detail: '' })
  })

  it('says a take-back calmly, with the reason', () => {
    expect(jarEventLine(ev({ kind: 'take_back', minutes: -10, actorName: 'alex', reason: 'consequence' }))).toEqual({ title: 'Alex took 10 minutes back', detail: 'Consequence' })
    expect(jarEventLine(ev({ kind: 'take_back', minutes: -5, actorName: 'alex', reason: 'mistake' })).detail).toBe('They were added by mistake')
    expect(jarEventLine(ev({ kind: 'undo', minutes: -10, actorName: 'sam', reason: 'undo' })).title).toBe('Sam changed their mind: 10 minutes back')
  })

  it('joins title and detail in one sentence for speech and lists', () => {
    expect(jarEventSentence(ev({ kind: 'take_back', minutes: -10, actorName: 'alex', reason: 'consequence' }))).toBe('Alex took 10 minutes back · Consequence')
    expect(jarEventSentence(ev())).toBe('Grandma gave you 10 minutes')
  })
})

describe('seen store', () => {
  it('treats everything as seen on a newly linked device', () => {
    const s = new MemoryStorage()
    expect(unseenEvents(s, 'c1', [ev({ id: 3 }), ev({ id: 2 })])).toEqual([])
    expect(readSeen(s, 'c1')).toBe(3)
    const empty = new MemoryStorage()
    expect(unseenEvents(empty, 'c1', [])).toEqual([])
    expect(readSeen(empty, 'c1')).toBe(0)
  })

  it('returns new events oldest first, then nothing once marked', () => {
    const s = new MemoryStorage()
    writeSeen(s, 'c1', 2)
    const events = [ev({ id: 5 }), ev({ id: 4 }), ev({ id: 2 })]
    expect(unseenEvents(s, 'c1', events).map((e) => e.id)).toEqual([4, 5])
    markAllSeen(s, 'c1', events)
    expect(unseenEvents(s, 'c1', events)).toEqual([])
  })

  it('does not start from zero on a snapshot without jar events support', () => {
    const s = new MemoryStorage()
    expect(unseenEvents(s, 'c1', [], false)).toEqual([])
    expect(readSeen(s, 'c1')).toBeNull()
    expect(unseenEvents(s, 'c1', [ev({ id: 7 })], true)).toEqual([])
    expect(readSeen(s, 'c1')).toBe(7)
  })

  it('marks an answer seen only when nothing else is waiting', () => {
    const s = new MemoryStorage()
    writeSeen(s, 'c1', 1)
    markAnswerSeen(s, 'c1', [ev({ id: 3, kind: 'answer' }), ev({ id: 2, kind: 'take_back', minutes: -5, reason: 'consequence' })])
    expect(readSeen(s, 'c1')).toBe(1)
    markAnswerSeen(s, 'c1', [ev({ id: 4, kind: 'answer' }), ev({ id: 1 })])
    expect(readSeen(s, 'c1')).toBe(4)
  })

  it('never moves the marker backwards and ignores junk', () => {
    const s = new MemoryStorage()
    writeSeen(s, 'c1', 9)
    writeSeen(s, 'c1', 4)
    expect(readSeen(s, 'c1')).toBe(9)
    s.setItem(seenKey('c1'), 'abc')
    expect(readSeen(s, 'c1')).toBeNull()
  })
})

describe('sanitizeJarEvents', () => {
  it('keeps well-formed events, newest first, at most 20, and drops zero changes', () => {
    const raw = [
      { id: 1, kind: 'gift', minutes: 10, actor_name: 'Alex', reason: null, note: null, at: '2026-12-01T10:00:00Z' },
      { id: 3, kind: 'take_back', minutes: -40, actor_name: null, reason: 'carry_over', note: null, at: '2026-12-02T00:00:00Z' },
      { id: 2, kind: 'gift', minutes: 0, actor_name: 'Alex', at: '2026-12-01T11:00:00Z' },
      { id: 4, kind: 'nope', minutes: 5, at: '2026-12-01T11:00:00Z' },
      { id: 'x', kind: 'gift', minutes: 5, at: '2026-12-01T11:00:00Z' },
    ]
    const out = sanitizeJarEvents(raw)
    expect(out.map((e) => e.id)).toEqual([3, 1])
    expect(out[0]).toMatchObject({ actorName: null, reason: 'carry_over', minutes: -40 })
    const many = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, kind: 'gift', minutes: 5, actor_name: 'A', at: '2026-12-01T10:00:00Z' }))
    expect(sanitizeJarEvents(many)).toHaveLength(20)
    expect(sanitizeJarEvents(many)[0]?.id).toBe(30)
    expect(sanitizeJarEvents('nope')).toEqual([])
  })
})
