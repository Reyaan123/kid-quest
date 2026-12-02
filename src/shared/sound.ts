/**
 * Minute Jar sound engine (DESIGN.md 10, haptics 11). WebAudio synthesis only, no audio files.
 * Child app only: it never makes a sound when <html data-app> is not "kid".
 *
 *   import { sound } from '../shared/sound'
 *   sound.installUnlock()      // once at boot: creates/resumes the AudioContext on a user gesture
 *   sound.play('correct')
 *   sound.tick(i)              // from animateJar({ onTick })
 *   sound.setEnabled(false)    // grown-up "Sounds" switch, persisted in localStorage['mj.sound']
 */

export type SoundName =
  | 'correct'
  | 'wrong'
  | 'streak3'
  | 'pass'
  | 'noPass'
  | 'tick'
  | 'approved'
  | 'warn'
  | 'timeUp'
  | 'flip'
  | 'match'
  | 'solved'

export interface Note {
  wave: OscillatorType
  freq: number
  /** Start offset from t0, seconds. */
  at: number
  attack: number
  decay: number
  /** Exponential glide target (Hz), reached after `glide` seconds. */
  glideTo?: number
  glide?: number
  /** Multiplier on the sound's peak gain (bell partials). */
  level?: number
}

export interface Recipe {
  peak: number
  notes: Note[]
}

const tri = (freq: number, at: number, decay: number, attack = 0.005): Note => ({ wave: 'triangle', freq, at, attack, decay })
const sine = (freq: number, at: number, decay: number, attack = 0.005, level?: number): Note => ({
  wave: 'sine',
  freq,
  at,
  attack,
  decay,
  ...(level !== undefined ? { level } : {}),
})

const C5 = 523.25
const E5 = 659.25
const G5 = 783.99
const C6 = 1046.5
const A5 = 880

const CORRECT: Note[] = [tri(E5, 0, 0.12), tri(A5, 0.07, 0.22)]
const ARPEGGIO: Note[] = [tri(C5, 0, 0.3), tri(E5, 0.09, 0.3), tri(G5, 0.18, 0.3), tri(C6, 0.27, 0.3)]

/** DESIGN 10.2, exactly. */
export const RECIPES: Record<Exclude<SoundName, 'tick'>, Recipe> = {
  correct: { peak: 0.18, notes: CORRECT },
  wrong: { peak: 0.12, notes: [{ wave: 'sine', freq: 330, glideTo: 247, glide: 0.18, at: 0, attack: 0.01, decay: 0.24 }] },
  streak3: { peak: 0.16, notes: [...CORRECT, tri(1108.73, 0.16, 0.2)] },
  pass: { peak: 0.16, notes: ARPEGGIO },
  noPass: { peak: 0.1, notes: [sine(392, 0, 0.26), sine(C5, 0.14, 0.26)] },
  approved: {
    peak: 0.15,
    notes: [sine(880, 0, 0.9, 0.003), sine(1320, 0, 0.6, 0.003, 0.5), sine(2640, 0, 0.3, 0.003, 0.15)],
  },
  warn: { peak: 0.12, notes: [sine(C5, 0, 0.12), sine(C5, 0.24, 0.12)] },
  timeUp: { peak: 0.14, notes: [sine(784, 0, 0.18), sine(E5, 0.16, 0.18), sine(C5, 0.32, 0.18)] },
  flip: { peak: 0.06, notes: [sine(1200, 0, 0.03, 0.001)] },
  match: { peak: 0.12, notes: [tri(A5, 0, 0.12), tri(1318.5, 0.06, 0.12)] },
  solved: { peak: 0.14, notes: ARPEGGIO },
}

export function tickRecipe(index: number): Recipe {
  return { peak: 0.07, notes: [sine(600 + 40 * index, 0, 0.04, 0.002)] }
}

/** Seconds until the last note of a recipe has fully stopped. */
export function recipeLength(r: Recipe): number {
  return Math.max(...r.notes.map((n) => n.at + n.attack + n.decay + 0.02))
}

export const MAX_VOICES = 3
const UNLOCK_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const
export const STORAGE_KEY = 'mj.sound'
const MASTER_GAIN = 0.6
const FLOOR = 0.0001

/** Android only (iOS has no navigator.vibrate). Respects the Sounds setting. */
const HAPTICS: Partial<Record<SoundName, number | number[]>> = {
  wrong: 12,
  pass: [20, 40, 20],
  timeUp: 40,
}

interface Voice {
  gain: GainNode
  oscs: OscillatorNode[]
  endsAt: number
}

export interface SoundEnv {
  AudioContextCtor?: typeof AudioContext
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
  doc?: Document
  nav?: Navigator
}

function browserEnv(): SoundEnv {
  if (typeof window === 'undefined') return {}
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }
  let storage: SoundEnv['storage'] = null
  try {
    storage = window.localStorage
  } catch {
    storage = null
  }
  return { AudioContextCtor: w.AudioContext ?? w.webkitAudioContext, storage, doc: document, nav: navigator }
}

export class SoundEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private voices: Voice[] = []
  private videoPlaying = false
  private warnPlayed = false
  private enabled: boolean
  private readonly env: SoundEnv

  constructor(env: SoundEnv = browserEnv()) {
    this.env = env
    this.enabled = this.readEnabled()
  }

  private readEnabled(): boolean {
    try {
      return this.env.storage?.getItem(STORAGE_KEY) !== 'off'
    } catch {
      return true
    }
  }

  isEnabled(): boolean {
    return this.enabled
  }

  setEnabled(on: boolean): void {
    this.enabled = on
    try {
      this.env.storage?.setItem(STORAGE_KEY, on ? 'on' : 'off')
    } catch {
      /* storage unavailable (private mode): keep the in-memory setting */
    }
    if (!on) this.stopAll()
  }

  /** While a YouTube video plays, the app stays silent. */
  setVideoPlaying(playing: boolean): void {
    this.videoPlaying = playing
    if (playing) this.stopAll()
  }

  /** Create (first gesture) or resume (later gestures) the context. iOS needs a user gesture. */
  unlock(): void {
    if (!this.isKidApp()) return
    if (!this.ctx) this.createContext()
    this.resume()
  }

  private resume(): Promise<void> {
    const ctx = this.ctx
    if (!ctx || ctx.state === 'running') return Promise.resolve()
    return ctx.resume().catch(() => undefined)
  }

  /**
   * Unlock on user gestures. WebKit only grants audio on activation events (touchend, pointerup,
   * click, keydown), so listen to those as well as pointerdown. Returns a remover.
   */
  installUnlock(): () => void {
    const doc = this.env.doc
    if (!doc) return () => undefined
    const handler = () => this.unlock()
    for (const type of UNLOCK_EVENTS) doc.addEventListener(type, handler, true)
    return () => {
      for (const type of UNLOCK_EVENTS) doc.removeEventListener(type, handler, true)
    }
  }

  private isKidApp(): boolean {
    return this.env.doc?.documentElement.dataset.app === 'kid'
  }

  private createContext(): void {
    const Ctor = this.env.AudioContextCtor
    if (!Ctor) return
    const session = (this.env.nav as (Navigator & { audioSession?: { type: string } }) | undefined)?.audioSession
    if (session) {
      try {
        session.type = 'ambient'
      } catch {
        /* older Safari: ignore */
      }
    }
    const ctx = new Ctor()
    const master = ctx.createGain()
    master.gain.value = MASTER_GAIN
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -18
    comp.ratio.value = 4
    master.connect(comp)
    comp.connect(ctx.destination)
    this.ctx = ctx
    this.master = master
  }

  /** Settings allow sound right now (setting on, child app, tab visible, no video playing). */
  private audible(): boolean {
    return this.enabled && this.isKidApp() && !this.videoPlaying && this.env.doc?.visibilityState === 'visible'
  }

  /** True when a sound would be audible right now. */
  canPlay(): boolean {
    return this.audible() && this.ctx !== null && this.ctx.state === 'running'
  }

  play(name: SoundName, index = 0): void {
    if (!this.audible() || !this.ctx) return
    if (name === 'warn') {
      if (this.warnPlayed) return
      this.warnPlayed = true
    }
    this.vibrate(name)
    const recipe = name === 'tick' ? tickRecipe(index) : RECIPES[name]
    if (this.ctx.state === 'running') {
      this.schedule(recipe)
      return
    }
    // Suspended (iOS after backgrounding): resume, then play if still allowed.
    void this.resume().then(() => {
      if (this.canPlay()) this.schedule(recipe)
    })
  }

  tick(index: number): void {
    this.play('tick', index)
  }

  private vibrate(name: SoundName): void {
    const pattern = HAPTICS[name]
    const nav = this.env.nav
    if (!pattern || typeof nav?.vibrate !== 'function') return
    try {
      nav.vibrate(pattern)
    } catch {
      /* ignored */
    }
  }
  private schedule(recipe: Recipe): void {
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    const now = ctx.currentTime
    this.voices = this.voices.filter((v) => v.endsAt > now)
    while (this.voices.length >= MAX_VOICES) this.drop(this.voices.shift())
    const voiceGain = ctx.createGain()
    voiceGain.gain.value = 1
    voiceGain.connect(master)
    const oscs = recipe.notes.map((n) => this.note(ctx, voiceGain, n, recipe.peak, now))
    this.voices.push({ gain: voiceGain, oscs, endsAt: now + recipeLength(recipe) })
  }

  private note(ctx: AudioContext, out: GainNode, n: Note, peak: number, now: number): OscillatorNode {
    const t = now + n.at
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = n.wave
    osc.frequency.setValueAtTime(n.freq, t)
    if (n.glideTo) osc.frequency.exponentialRampToValueAtTime(n.glideTo, t + (n.glide ?? n.decay))
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak * (n.level ?? 1), t + n.attack)
    g.gain.exponentialRampToValueAtTime(FLOOR, t + n.attack + n.decay)
    osc.connect(g)
    g.connect(out)
    osc.start(t)
    osc.stop(t + n.attack + n.decay + 0.02)
    return osc
  }

  private drop(voice: Voice | undefined): void {
    if (!voice || !this.ctx) return
    const t = this.ctx.currentTime
    voice.gain.gain.cancelScheduledValues(t)
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, t)
    voice.gain.gain.linearRampToValueAtTime(0, t + 0.015)
    for (const osc of voice.oscs) {
      try {
        osc.stop(t + 0.02)
      } catch {
        /* already stopped */
      }
    }
  }

  private stopAll(): void {
    this.voices.forEach((v) => this.drop(v))
    this.voices = []
  }

  /** Concurrent voices (for tests). */
  activeVoices(): number {
    const now = this.ctx?.currentTime ?? 0
    return this.voices.filter((v) => v.endsAt > now).length
  }
}

/** App-wide singleton. */
export const sound = new SoundEngine()
