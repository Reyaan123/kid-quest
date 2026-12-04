/**
 * Undo for actions the backend can't reverse (critique M3): the action waits a few seconds behind
 * a toast with Undo, then runs. Closing or hiding the app runs it at once, so nothing is lost.
 */
import { dismissToast, showToast } from '../../shared/ui'

export const UNDO_MS = 5000

interface Pending {
  readonly run: () => void
  readonly timer: number
}

const pending = new Set<Pending>()
let installed = false

/** Commit everything that is waiting now (app hidden, sign-out, a newer Undo toast). */
export function flushUndo(): void {
  if (pending.size === 0) return
  dismissToast()
  flushAll()
}

/** True while an action waits behind Undo (the shell holds back a reload until it is sent). */
export const hasPendingUndo = (): boolean => pending.size > 0

function flushAll(): void {
  for (const p of [...pending]) {
    window.clearTimeout(p.timer)
    pending.delete(p)
    p.run()
  }
}

function install(): void {
  if (installed) return
  installed = true
  window.addEventListener('pagehide', flushUndo)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushUndo()
  })
}

export interface UndoableOptions {
  /** Toast text while the action waits ("Adding 10 minutes for Theo."). */
  readonly message: string
  /** Runs after the wait (or at once if the page is hidden). */
  readonly commit: () => Promise<void> | void
  /** Runs when the parent taps Undo; the commit never happens. */
  readonly undo: () => void
  /** Toast after Undo ("Kept Theo's jar as it was."); a function is read after `undo` ran. */
  readonly undoneMessage: string | (() => string)
}

/** Schedules `commit` behind an Undo toast. Returns a function that commits right away. */
export function undoable(o: UndoableOptions): () => void {
  install()
  // One Undo at a time: the toast slot is single, so an older waiting action is sent now.
  flushAll()
  let done = false
  const run = () => {
    if (done) return
    done = true
    pending.delete(entry)
    void o.commit()
  }
  const entry: Pending = { run, timer: window.setTimeout(run, UNDO_MS) }
  pending.add(entry)
  showToast(o.message, {
    duration: UNDO_MS,
    action: {
      label: 'Undo',
      onClick: () => {
        if (done) return
        done = true
        window.clearTimeout(entry.timer)
        pending.delete(entry)
        o.undo()
        showToast(typeof o.undoneMessage === 'function' ? o.undoneMessage() : o.undoneMessage)
      },
    },
  })
  return run
}
