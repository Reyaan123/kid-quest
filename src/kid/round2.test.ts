/** Round 2 child fixes: copy, streak today, answered-by names, set replaced, practice read-aloud. */
import { describe, expect, it } from 'vitest'
import type { Question } from '../logic/types'
import { answerCopy, noteFor } from './askTime'
import { EMPTY_OUTBOX } from './cache'
import { anchoredTime, answeredBy, CAPPED_LINE, dayPart, practiceLine, reasonsFor } from './copy'
import { practiceSub, rewardLabel } from './home'
import { minutesChipText } from './jarKit'
import { miniClock } from './play'
import { endSentence, hidesTitle, readAloudText, sequenceParts, spokenGap, storyText } from './practiceView'
import { outcomeLine, REPLACED_LINE } from './results'
import { requestJson, sanitizeRequest, sanitizeSnapshot, snapshotJson, type TimeRequest } from './state'
import { buildModel, createPairedStore, todayStreak } from './sync'
import { applyAward, localOutcome } from './syncCore'
import { MemoryStorage, award, fail, fakeRpc, kidState, ok, snap } from './testkit'

const REQ = { id: 'r1', minutes: 10, reason: 'finish_video', status: 'approved', granted_minutes: 10, created_at: '2026-12-03T10:00:00Z', expires_at: '2026-12-03T10:10:00Z' }

describe('answered_by_name (round 2)', () => {
  it('keeps the field only when the server sent it, and round-trips it through the cache', () => {
    const older = sanitizeRequest(REQ) as TimeRequest
    expect('answeredByName' in older).toBe(false)
    const named = sanitizeRequest({ ...REQ, answered_by_name: 'Grandma' }) as TimeRequest
    expect(named.answeredByName).toBe('Grandma')
    expect(sanitizeRequest(requestJson(named))?.answeredByName).toBe('Grandma')
    const rule = sanitizeRequest({ ...REQ, answered_by_name: null }) as TimeRequest
    expect(rule.answeredByName).toBeNull()
  })

  it('names the right grown-up, the parent on an older server, and no one for a rule', () => {
    const r = sanitizeRequest(REQ) as TimeRequest
    expect(answeredBy(r, 'alex')).toBe('Alex')
    expect(answeredBy({ ...r, answeredByName: 'grandma' }, 'alex')).toBe('Grandma')
    expect(answeredBy({ ...r, answeredByName: null }, 'alex')).toBeNull()
  })

  it('says who gave the minutes, or "You got" for an auto-answer', () => {
    const r = sanitizeRequest({ ...REQ, granted_minutes: 5 }) as TimeRequest
    expect(answerCopy({ ...r, answeredByName: 'Sam' }, { parentName: 'Alex' }, false, 20).title).toBe('Sam gave you 5 minutes')
    expect(answerCopy({ ...r, answeredByName: null }, { parentName: 'Alex' }, false, 20).title).toBe('You got 5 minutes more')
    const denied = answerCopy({ ...r, status: 'denied', answeredByName: 'Sam' }, { parentName: 'Alex' }, false, 0)
    expect(denied.line).toBe('Sam said not this time. You can still practice to add minutes.')
    const deniedCapped = answerCopy({ ...r, status: 'denied', answeredByName: 'Sam' }, { parentName: 'Alex' }, true, 0)
    expect(deniedCapped.line).toContain(CAPPED_LINE)
    expect(deniedCapped.practice).toBe(false)
    expect(answerCopy({ ...r, status: 'expired' }, { parentName: 'Alex' }, false, 0).line).toBe('No one answered in time. Try asking in person.')
    expect(noteFor('Sam', { ...r, note: 'dinner' })).toMatch(/^Sam says: /)
    expect(noteFor(null, { ...r, note: 'dinner' })).not.toMatch(/says/)
    expect(noteFor('Sam', r)).toBe('')
  })
})

describe('copy helpers', () => {
  it('never promises minutes after the daily maximum (N4)', () => {
    expect(practiceLine(false)).toBe('Practice to add more minutes.')
    expect(practiceLine(true)).toBe(CAPPED_LINE)
    expect(rewardLabel(true, false, 10)).toEqual({ text: '+10 min', minutes: true })
    expect(rewardLabel(true, true, 10)).toEqual({ text: 'Practice only', minutes: false })
    expect(rewardLabel(false, false, 10).text).toBe('Practice only')
  })

  it('offers "It\'s the weekend" only on a weekend or holiday (N13)', () => {
    const all = ['finish_video', 'weekend', 'with_friend'] as const
    expect(reasonsFor('2026-12-03', [], all)).not.toContain('weekend')
    expect(reasonsFor('2026-12-05', [], all)).toContain('weekend')
    expect(reasonsFor('2026-12-03', [{ from: '2026-12-01', to: '2026-12-04' }], all)).toContain('weekend')
  })

  it('anchors a K-1 time to a part of the day (N9)', () => {
    expect(dayPart(9, 0)).toBe('this morning')
    expect(dayPart(15, 0)).toBe('this afternoon')
    expect(dayPart(22, 0)).toBe('tonight')
    expect(dayPart(8, 1)).toBe('tomorrow morning')
    expect(dayPart(8, 3)).toBe('another day')
    expect(dayPart(2, 0)).toBe('tonight')
    expect(dayPart(1, 1)).toBe('tonight')
    const now = new Date('2026-12-03T12:00:00Z')
    expect(anchoredTime('2026-12-03T15:00:00Z', now, 'UTC')).toBe('this afternoon, at 3:00 pm')
    expect(anchoredTime('2026-12-04T08:00:00Z', now, 'UTC')).toBe('tomorrow morning, at 8:00 am')
    expect(anchoredTime('nope', now, 'UTC')).toBe('')
  })

  it('shows the list without a count to promise (N17)', () => {
    expect(practiceSub('spelling', 2, true)).toBe('Level 2 · Your list')
    expect(practiceSub('spelling', 2, false)).toBe('Level 2')
    expect(practiceSub('math', 1, true)).toBe('Level 1')
  })

  it('shows whole minutes in the Play header, seconds only under a minute', () => {
    expect(minutesChipText(17 * 60 + 20)).toBe('17 min')
    expect(minutesChipText(42)).toBe('0:42')
    expect(minutesChipText(0)).toBe('0 min')
  })

  it('draws a clock face for when play opens, nothing for a bad time', () => {
    expect(miniClock('2026-12-03T15:00:00Z', 'UTC')).toMatch(/^<svg/)
    expect(miniClock('nope', 'UTC')).toBe('')
  })
})

describe('streak today (N8)', () => {
  const NOW = new Date('2026-12-03T12:00:00Z')

  it('counts a passing set still waiting to send as today', () => {
    const state = snap({}, { streak_days: 2 })
    const outbox = { ...EMPTY_OUTBOX, quests: [{ id: 'q', subject: 'math' as const, correct: 5, total: 5, lesson: null, detail: null, day: '2026-12-03' }] }
    expect(todayStreak(state, outbox, '2026-12-03')).toEqual({ days: 3, passedToday: true })
    expect(todayStreak(state, outbox, '2026-12-04')).toEqual({ days: 2, passedToday: false })
    const failing = { ...EMPTY_OUTBOX, quests: [{ ...outbox.quests[0]!, correct: 0 }] }
    expect(todayStreak(state, failing, '2026-12-03').passedToday).toBe(false)
    expect(buildModel(state, outbox, NOW).passedToday).toBe(true)
  })

  it('does not double-count a pass the server already has', () => {
    const state = snap({}, { streak_days: 3, pass_days: ['2026-12-03'] })
    const outbox = { ...EMPTY_OUTBOX, quests: [{ id: 'q', subject: 'math' as const, correct: 5, total: 5, lesson: null, detail: null, day: '2026-12-03' }] }
    const s = todayStreak(state, outbox, '2026-12-03')
    expect(s.passedToday).toBe(true)
    expect(s.days).toBe(state.passDays.includes('2026-12-03') ? 3 : 4)
  })

  it('adds a day on a first pass when an older server sends no streak', () => {
    const state = snap({}, { streak_days: 2 })
    const next = applyAward(state, award(), NOW)
    expect(next.streakDays).toBe(3)
    expect(applyAward(next, award(), NOW).streakDays).toBe(3)
    expect(applyAward(state, award({ passed: false }), NOW).streakDays).toBe(2)
    expect(applyAward(state, { ...award(), streak_days: 9 } as never, NOW).streakDays).toBe(9)
  })
})

describe('one open set (N1, quest_replaced)', () => {
  it('tells the child the set was opened on another screen', async () => {
    const { rpc } = fakeRpc({
      kid_state: () => ok(kidState()),
      award_quest: () => fail('Something went wrong: quest_replaced', 'quest_replaced'),
    })
    const store = createPairedStore({ rpc, storage: new MemoryStorage(), now: () => new Date('2026-12-03T12:00:00Z'), newId: () => 'id-1', childId: 'child-1' })
    await store.refresh()
    const outcome = await store.completeQuest({ questId: 'q-1', subject: 'math', correct: 5, total: 5, lessonId: null })
    expect(outcome).toMatchObject({ rejected: true, replaced: true })
    expect(outcomeLine(outcome, 5, 5, 4)).toBe(REPLACED_LINE)
  })

  it('works from the message text alone (older shared backend)', async () => {
    const { rpc } = fakeRpc({
      kid_state: () => ok(kidState()),
      award_quest: () => fail('Something went wrong: quest_replaced'),
    })
    const store = createPairedStore({ rpc, storage: new MemoryStorage(), now: () => new Date('2026-12-03T12:00:00Z'), newId: () => 'id-1', childId: 'child-1' })
    await store.refresh()
    const outcome = await store.completeQuest({ questId: 'q-1', subject: 'math', correct: 5, total: 5, lessonId: null })
    expect(outcome.replaced).toBe(true)
  })

  it('leaves other outcomes alone', () => {
    expect(localOutcome({ correct: 5, total: 5 }, null, { rejected: true })).not.toHaveProperty('replaced')
  })
})

describe('kid_state round 2 fields', () => {
  it('reads jar events and features, and keeps them through the cache', () => {
    const raw = kidState({}, { features: ['one_open_quest', 'jar_events'], jar_events: [{ id: 2, kind: 'gift', minutes: 10, actor_name: 'Sam', reason: null, note: null, at: '2026-12-03T10:00:00Z' }] })
    const s = sanitizeSnapshot(raw)
    expect(s?.jarEvents).toHaveLength(1)
    const again = sanitizeSnapshot(snapshotJson(s!))
    expect(again?.jarEvents[0]).toMatchObject({ id: 2, actorName: 'Sam', minutes: 10 })
  })
})

describe('practice read-aloud and layout helpers', () => {
  const q = (over: Partial<Question> = {}): Question => ({ prompt: 'Who is in the story?', choices: ['A cat', 'A dog'], answer: 'A cat', ...over })
  const o = { band1: false, lesson: false, passageOpen: true }

  it('ends each spoken part with a stop and reads a gap as a pause', () => {
    expect(endSentence('Hi')).toBe('Hi.')
    expect(endSentence('Hi?')).toBe('Hi?')
    expect(endSentence('  ')).toBe('')
    expect(spokenGap('The cat ___ on the mat.')).toBe('The cat … what word? … on the mat.')
  })

  it('reads the story first for K-1 on the first passage question (N2)', () => {
    const item = q({ passage: 'Tom has a cat\nThe cat is red', passageTitle: 'Tom' })
    expect(storyText(item)).toBe('Tom. Tom has a cat. The cat is red.')
    expect(readAloudText(item, o, true)).toBe('Tom. Tom has a cat. The cat is red. Who is in the story?')
    expect(readAloudText(item, o)).toBe('Who is in the story?')
  })

  it('hides a title that would give a main-idea answer away (N5)', () => {
    expect(hidesTitle(q({ skill: 'read.main' }))).toBe(true)
    expect(hidesTitle(q({ prompt: 'What is the best title?' }))).toBe(true)
    expect(hidesTitle(q())).toBe(false)
    expect(storyText(q({ prompt: 'What is this mostly about?', passage: 'Cats nap.', passageTitle: 'Napping cats' }))).toBe('Cats nap.')
  })

  it('splits a number sequence into tiles and reads it naturally', () => {
    expect(sequenceParts('What number comes next? 28, 38, 48, 58, ?')).toEqual({ ask: 'What number comes next?', terms: ['28', '38', '48', '58'] })
    expect(sequenceParts('What is 4 + 5?')).toBeNull()
    expect(readAloudText(q({ prompt: 'What number comes next? 2, 4, 6, ?' }), o)).toBe('What number comes next? 2, 4, 6, what number?')
  })
})

describe('late_play_v2: spend batches strictly oldest first', () => {
  it('sends offline batches before a fresh live one, with p_at never going back', async () => {
    let offline = true
    const T0 = Date.parse('2026-12-03T10:00:00Z')
    const clock = { now: T0 }
    let n = 0
    const { rpc, calls } = fakeRpc({
      kid_state: () => ok(kidState({ balance_seconds: 900 }, { features: ['late_play_v2'], server_now: new Date(T0).toISOString() })),
      spend_time: () => (offline ? fail('Load failed') : ok(600)),
    })
    const store = createPairedStore({ rpc, storage: new MemoryStorage(), now: () => new Date(clock.now), newId: () => `b-${++n}`, childId: 'child-1' })
    await store.refresh()
    store.spend(30, 'video', 'abcdefghijk')
    await store.flush()
    clock.now += 10 * 60_000
    store.spend(20, 'game', 'pairs')
    clock.now += 10 * 60_000
    offline = false
    store.spend(10, 'game', 'toggle')
    await store.flush()
    const sent = calls.filter((c) => c.name === 'spend_time' && !offline).map((c) => c.args)
    const ats = sent.map((a) => String(a.p_at))
    expect(ats).toEqual([...ats].sort())
    expect(sent[sent.length - 1]?.p_ref).toBe('toggle')
    expect(sent[0]?.p_ref).toBe('abcdefghijk')
  })
})
