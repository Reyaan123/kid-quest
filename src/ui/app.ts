import type { AppState, Subject, Video } from '../logic/types'

export type GameName = 'bubbles' | 'memory'

export type View =
  | { readonly name: 'setup' }
  | { readonly name: 'hub' }
  | { readonly name: 'quest'; readonly subject: Subject }
  | { readonly name: 'videos' }
  | { readonly name: 'player'; readonly video: Video }
  | { readonly name: 'game'; readonly game: GameName }
  | { readonly name: 'parent' }

/** Called when a view is replaced, to stop timers and listeners. */
export type Cleanup = () => void

export interface App {
  readonly root: HTMLElement
  getState(): AppState
  /** Apply an immutable update, persist it, and return the new state. */
  update(change: (state: AppState) => AppState): AppState
  go(view: View): void
}
