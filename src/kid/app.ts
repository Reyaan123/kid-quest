/** Views, the App handle every screen receives, and the router with its gates (PIN, bedtime, play rules). */
import type { Subject, Video } from '../logic/types'
import type { KidDemo } from './demo'
import type { DeviceConfig } from './device'
import type { PairedStore } from './sync'

export type GameName = 'pairs' | 'toggle'
export type Tab = 'learn' | 'play'
export type QuestSource = { readonly kind: 'subject'; readonly subject: Subject } | { readonly kind: 'lesson'; readonly lessonId: string }

export type View =
  | { readonly name: 'pin' }
  | { readonly name: 'learn' }
  | { readonly name: 'play' }
  | { readonly name: 'practice'; readonly source: QuestSource }
  | { readonly name: 'player'; readonly video: Video }
  | { readonly name: 'game'; readonly game: GameName }
  | { readonly name: 'bedtime' }

/** Called when a view is replaced, to stop timers and listeners. */
export type Cleanup = () => void
export type Renderer = (app: App, view: View) => Cleanup

export interface DeviceAccess {
  get(): DeviceConfig
  set(change: (current: DeviceConfig) => DeviceConfig): DeviceConfig
}

export interface App {
  readonly root: HTMLElement
  readonly store: PairedStore
  readonly device: DeviceAccess
  readonly demo: KidDemo | null
  go(view: View): void
  current(): View
  /** True while the browser says it has a network and the last sync did not fail. */
  online(): boolean
  /** Stop the current screen and the store (timers, listeners). */
  dispose(): void
  /** Forget the pairing and return to the link screen. */
  unlink(): Promise<void>
}

export const goLearn = (app: App): void => app.go({ name: 'learn' })
export const goPlay = (app: App): void => app.go({ name: 'play' })

const isFun = (v: View): boolean => v.name === 'player' || v.name === 'game'
/** Views that re-render in place when data changes (the rest manage their own updates). */
export const isLiveView = (v: View): boolean => v.name === 'learn' || v.name === 'play' || v.name === 'bedtime'

/** Apply the gates: PIN first, then bedtime over everything, then play rules for videos and games. */
export function gate(view: View, hasPin: boolean, block: string, canPlay: boolean): View {
  if (!hasPin) return { name: 'pin' }
  if (view.name === 'pin') return { name: 'learn' }
  if (block === 'bedtime' && view.name !== 'practice') return { name: 'bedtime' }
  if (block !== 'bedtime' && view.name === 'bedtime') return { name: 'learn' }
  if (isFun(view) && !canPlay) return { name: 'play' }
  return view
}
