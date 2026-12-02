import { describe, expect, it, vi } from 'vitest'
import { MAX_VOICES, RECIPES, recipeLength, SoundEngine, STORAGE_KEY, tickRecipe, type SoundEnv } from './sound'

/** Minimal fake of the WebAudio pieces the engine uses. */
class FakeParam {
  value = 0
  calls: Array<[string, number, number?]> = []
  setValueAtTime(v: number, t: number) {
    this.calls.push(['set', v, t])
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.calls.push(['linear', v, t])
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    this.calls.push(['exp', v, t])
  }
  cancelScheduledValues(t: number) {
    this.calls.push(['cancel', t])
  }
}

class FakeNode {
  connect = vi.fn()
}

class FakeOsc extends FakeNode {
  type = 'sine'
  frequency = new FakeParam()
  start = vi.fn()
  stop = vi.fn()
}

class FakeGain extends FakeNode {
  gain = new FakeParam()
}

class FakeCtx {
  static last: FakeCtx | null = null
  state = 'running'
  currentTime = 1
  destination = new FakeNode()
  oscs: FakeOsc[] = []
  gains: FakeGain[] = []
  comp = { threshold: new FakeParam(), ratio: new FakeParam(), connect: vi.fn() }
  constructor() {
    FakeCtx.last = this
  }
  createOscillator() {
    const o = new FakeOsc()
    this.oscs.push(o)
    return o
  }
  createGain() {
    const g = new FakeGain()
    this.gains.push(g)
    return g
  }
  createDynamicsCompressor() {
    return this.comp
  }
  resume = vi.fn(() => Promise.resolve())
}

function makeEnv(app = 'kid', stored: string | null = null) {
  const store = new Map<string, string>()
  if (stored !== null) store.set(STORAGE_KEY, stored)
  const doc = {
    documentElement: { dataset: { app } },
    visibilityState: 'visible',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }
  const nav = { vibrate: vi.fn(), audioSession: { type: 'auto' } }
  const env: SoundEnv = {
    AudioContextCtor: FakeCtx as unknown as typeof AudioContext,
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) },
    doc: doc as unknown as Document,
    nav: nav as unknown as Navigator,
  }
  return { env, store, doc, nav }
}

function ready(app = 'kid', stored: string | null = null) {
  const parts = makeEnv(app, stored)
  const engine = new SoundEngine(parts.env)
  engine.unlock()
  return { ...parts, engine, ctx: FakeCtx.last as FakeCtx }
}

describe('recipes (DESIGN 10.2)', () => {
  it('matches the spec for correct and wrong', () => {
    expect(RECIPES.correct.peak).toBe(0.18)
    expect(RECIPES.correct.notes.map((n) => [n.wave, n.freq, n.at, n.decay])).toEqual([
      ['triangle', 659.25, 0, 0.12],
      ['triangle', 880, 0.07, 0.22],
    ])
    expect(RECIPES.wrong.notes[0]).toMatchObject({ wave: 'sine', freq: 330, glideTo: 247, glide: 0.18, attack: 0.01, decay: 0.24 })
  })
  it('uses the same arpeggio for pass and solved at their own gains', () => {
    expect(RECIPES.solved.notes).toEqual(RECIPES.pass.notes)
    expect([RECIPES.pass.peak, RECIPES.solved.peak]).toEqual([0.16, 0.14])
    expect(RECIPES.pass.notes.map((n) => n.at)).toEqual([0, 0.09, 0.18, 0.27])
  })
  it('raises tick pitch by 40 Hz per index and keeps the bell partials', () => {
    expect(tickRecipe(3).notes[0]?.freq).toBe(720)
    expect(RECIPES.approved.notes.map((n) => n.level ?? 1)).toEqual([1, 0.5, 0.15])
    expect(recipeLength(RECIPES.timeUp)).toBeCloseTo(0.32 + 0.005 + 0.18 + 0.02)
  })
})

describe('engine', () => {
  it('builds master -> compressor -> destination and sets the ambient audio session first', () => {
    const { ctx, nav } = ready()
    expect((nav as unknown as { audioSession: { type: string } }).audioSession.type).toBe('ambient')
    expect(ctx.gains[0]?.gain.value).toBe(0.6)
    expect(ctx.comp.threshold.value).toBe(-18)
    expect(ctx.comp.ratio.value).toBe(4)
  })

  it('schedules the exact envelope for each note', () => {
    const { engine, ctx } = ready()
    engine.play('flip')
    const noteGain = ctx.gains[ctx.gains.length - 1] as FakeGain
    expect(noteGain.gain.calls).toEqual([
      ['set', 0, 1],
      ['linear', 0.06, 1.001],
      ['exp', 0.0001, 1.031],
    ])
    expect(ctx.oscs[0]?.stop).toHaveBeenCalledWith(expect.closeTo(1.051, 6))
  })

  it('never plays more than three voices at once', () => {
    const { engine } = ready()
    for (let i = 0; i < 5; i++) engine.tick(i)
    expect(engine.activeVoices()).toBe(MAX_VOICES)
  })

  it('stays silent in the parent app, when hidden, during video, and when muted', () => {
    const parent = ready('parent')
    parent.engine.play('correct')
    expect(FakeCtx.last).toBe(parent.ctx)
    expect(parent.engine.canPlay()).toBe(false)

    const kid = ready()
    kid.doc.visibilityState = 'hidden'
    expect(kid.engine.canPlay()).toBe(false)
    kid.doc.visibilityState = 'visible'
    kid.engine.setVideoPlaying(true)
    expect(kid.engine.canPlay()).toBe(false)
    kid.engine.setVideoPlaying(false)
    kid.engine.setEnabled(false)
    expect(kid.engine.canPlay()).toBe(false)
    expect(kid.store.get(STORAGE_KEY)).toBe('off')
  })

  it('reads the persisted setting and resumes a suspended context on later gestures', () => {
    const muted = ready('kid', 'off')
    expect(muted.engine.isEnabled()).toBe(false)
    const { engine, ctx } = ready()
    ctx.state = 'suspended'
    engine.unlock()
    expect(ctx.resume).toHaveBeenCalled()
  })

  it('plays warn once per session and vibrates on Android patterns', () => {
    const { engine, ctx, nav } = ready()
    engine.play('warn')
    const after = ctx.oscs.length
    engine.play('warn')
    expect(ctx.oscs.length).toBe(after)
    engine.play('pass')
    expect(nav.vibrate).toHaveBeenCalledWith([20, 40, 20])
    engine.setEnabled(false)
    nav.vibrate.mockClear()
    engine.play('wrong')
    expect(nav.vibrate).not.toHaveBeenCalled()
  })

  it('installs gesture listeners for unlocking', () => {
    const { engine, doc } = ready()
    const remove = engine.installUnlock()
    expect(doc.addEventListener).toHaveBeenCalledWith('pointerdown', expect.any(Function), true)
    expect(doc.addEventListener).toHaveBeenCalledWith('keydown', expect.any(Function), true)
    expect(doc.addEventListener).toHaveBeenCalledWith('touchend', expect.any(Function), true)
    remove()
    expect(doc.removeEventListener).toHaveBeenCalledTimes(5)
  })

  it('resumes a suspended context and then plays', async () => {
    const { engine, ctx } = ready()
    ctx.state = 'suspended'
    ctx.resume.mockImplementation(() => {
      ctx.state = 'running'
      return Promise.resolve()
    })
    engine.play('flip')
    expect(ctx.oscs).toHaveLength(0)
    await Promise.resolve()
    await Promise.resolve()
    expect(ctx.oscs).toHaveLength(1)
  })
})
