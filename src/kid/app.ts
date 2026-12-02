import type { Subject, Video } from '../logic/types'
import type { DeviceConfig } from './device'
import type { KidStore } from './model'
import type { LocalStore } from './localStore'
import type { PairedStore } from './sync'

export type GameName = 'bubbles' | 'memory'
export type Tab = 'home' | 'play' | 'lessons'
export type QuestSource =
  | { readonly kind: 'subject'; readonly subject: Subject }
  | { readonly kind: 'lesson'; readonly lessonId: string }

export type View =
  | { readonly name: 'setup' }
  | { readonly name: 'devicePin' }
  | { readonly name: 'tab'; readonly tab: Tab }
  | { readonly name: 'quest'; readonly source: QuestSource }
  | { readonly name: 'videos' }
  | { readonly name: 'player'; readonly video: Video }
  | { readonly name: 'game'; readonly game: GameName }
  | { readonly name: 'parent' }

/** Called when a view is replaced, to stop timers and listeners. */
export type Cleanup = () => void

export interface App {
  readonly root: HTMLElement
  readonly mode: 'standalone' | 'paired'
  readonly store: KidStore
  /** Standalone mode only: direct access to the saved state for the Parent controls. */
  readonly local: LocalStore | null
  /** Paired mode only: sync status and device actions. */
  readonly paired: PairedStore | null
  readonly device: {
    get(): DeviceConfig
    set(change: (current: DeviceConfig) => DeviceConfig): DeviceConfig
  }
  go(view: View): void
  /** Stop the current screen and the store (timers, listeners). Used before leaving the app flow. */
  dispose(): void
  /** Forget the pairing and return to the "Link to a parent" screen. */
  unlink(): Promise<void>
}

export const goHome = (app: App): void => app.go({ name: 'tab', tab: 'home' })
export const goPlay = (app: App): void => app.go({ name: 'tab', tab: 'play' })
