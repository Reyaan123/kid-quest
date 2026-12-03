// @vitest-environment happy-dom
/** Late play (BACKEND-TODO item 3): the spend clock stops the moment play is blocked, and what was played is flushed. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { App } from './app'
import { mountFunShell } from './funShell'
import type { KidModel } from './model'
import type { KidPlayState } from './playRules'
import type { PairedStore } from './sync'
import { buildModel } from './sync'
import { EMPTY_OUTBOX } from './cache'
import { snap } from './testkit'

const OK: KidPlayState = { canPlay: true, canPractice: true, block: 'ok', until: null }
const CAP: KidPlayState = { canPlay: false, canPractice: true, block: 'play_cap', until: '2026-12-04T00:00:00.000Z' }

function fakeApp() {
  let play: KidPlayState = OK
  const listeners = new Set<() => void>()
  const spent: number[] = []
  const flush = vi.fn(async () => undefined)
  const base: KidModel = buildModel(snap({ balance_seconds: 600 }), EMPTY_OUTBOX, new Date())
  const store = {
    model: () => ({ ...base, playState: play }),
    spend: (s: number) => spent.push(s),
    flush,
    onChange: (fn: () => void) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  } as unknown as PairedStore
  const root = document.createElement('div')
  document.body.append(root)
  const go = vi.fn()
  const app = { root, store, demo: null, online: () => true, go, current: () => ({ name: 'game', game: 'pairs' }) } as unknown as App
  return {
    app,
    spent,
    flush,
    go,
    setPlay(next: KidPlayState, notify = false) {
      play = next
      if (notify) listeners.forEach((fn) => fn())
    },
  }
}

describe('funShell spend clock', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance', 'Date'] })
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
  })
  afterEach(() => {
    vi.useRealTimers()
    document.body.replaceChildren()
  })

  it('spends while play is allowed', () => {
    const f = fakeApp()
    const shell = mountFunShell(f.app, { title: 'Pairs', kind: 'game', ref: 'pairs', isActive: () => true })
    vi.advanceTimersByTime(3000)
    expect(f.spent.reduce((a, b) => a + b, 0)).toBe(3)
    shell.stop()
  })

  it('stops at the tick play is capped, suspends the game, flushes, and never spends again', () => {
    const f = fakeApp()
    const onSuspend = vi.fn()
    const shell = mountFunShell(f.app, { title: 'Pairs', kind: 'game', ref: 'pairs', isActive: () => true, onSuspend })
    vi.advanceTimersByTime(2000)
    const before = f.spent.reduce((a, b) => a + b, 0)
    f.flush.mockClear()
    f.setPlay(CAP)
    vi.advanceTimersByTime(10_000)
    expect(f.spent.reduce((a, b) => a + b, 0)).toBe(before)
    expect(onSuspend).toHaveBeenCalled()
    expect(f.flush).toHaveBeenCalled()
    expect(document.body.textContent).toContain('That’s all the play for today')
    // Leaving while blocked bills no leftover part-second into the block.
    shell.stop()
    expect(f.spent.reduce((a, b) => a + b, 0)).toBe(before)
  })

  it('reacts to a store change at once, without waiting for the next tick', () => {
    const f = fakeApp()
    const onSuspend = vi.fn()
    const shell = mountFunShell(f.app, { title: 'Pairs', kind: 'game', ref: 'pairs', isActive: () => true, onSuspend })
    vi.advanceTimersByTime(1000)
    f.setPlay({ ...CAP, block: 'paused', until: null }, true)
    expect(onSuspend).toHaveBeenCalled()
    expect(document.body.textContent).toContain('Play is paused')
    shell.stop()
  })

  it('goes to the bedtime screen when bedtime starts mid-play', () => {
    const f = fakeApp()
    const shell = mountFunShell(f.app, { title: 'Pairs', kind: 'game', ref: 'pairs', isActive: () => true })
    f.setPlay({ canPlay: false, canPractice: false, block: 'bedtime', until: null })
    vi.advanceTimersByTime(600)
    expect(f.go).toHaveBeenCalledWith({ name: 'bedtime' })
    shell.stop()
  })

  it('picks up again once play is allowed', () => {
    const f = fakeApp()
    const shell = mountFunShell(f.app, { title: 'Pairs', kind: 'game', ref: 'pairs', isActive: () => true })
    f.setPlay(CAP)
    vi.advanceTimersByTime(3000)
    expect(f.spent).toEqual([])
    f.setPlay(OK, true)
    vi.advanceTimersByTime(3000)
    expect(f.spent.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(2)
    shell.stop()
  })
})
