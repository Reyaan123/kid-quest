/**
 * Error reporting on the child device (engineering critique 14): nothing goes to the console or to a
 * third party. The last 50 errors stay in localStorage so a grown-up can copy them from the
 * "This device" sheet; the UI shows a visible, recoverable state instead of failing silently.
 */
import type { StorageLike } from '../logic/store'

export const ERRORS_KEY = 'mj.errors'
export const MAX_ERRORS = 50
const MAX_TEXT = 300

export interface ErrorEntry {
  /** ISO time. */
  readonly at: string
  /** Where it happened ("render:practice", "sync", "unhandled"). */
  readonly where: string
  readonly message: string
}

function text(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${err.message}`.slice(0, MAX_TEXT)
  if (typeof err === 'string') return err.slice(0, MAX_TEXT)
  try {
    return JSON.stringify(err).slice(0, MAX_TEXT)
  } catch {
    return 'Unknown error'
  }
}

export function readErrors(storage: StorageLike): ErrorEntry[] {
  try {
    const raw: unknown = JSON.parse(storage.getItem(ERRORS_KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .filter((e): e is ErrorEntry => typeof e === 'object' && e !== null && typeof e.at === 'string' && typeof e.where === 'string' && typeof e.message === 'string')
      .slice(-MAX_ERRORS)
  } catch {
    return []
  }
}

/** Add one error to the ring buffer (oldest dropped). Never throws. */
export function recordError(storage: StorageLike, where: string, err: unknown, now: Date = new Date()): void {
  try {
    const next = [...readErrors(storage), { at: now.toISOString(), where: where.slice(0, 40), message: text(err) }].slice(-MAX_ERRORS)
    storage.setItem(ERRORS_KEY, JSON.stringify(next))
  } catch {
    /* storage full or blocked: nothing more we can do quietly */
  }
}

/** Plain-text report for "Copy diagnostics". */
export function diagnostics(storage: StorageLike, version: string, userAgent: string): string {
  const lines = readErrors(storage).map((e) => `${e.at}  ${e.where}  ${e.message}`)
  return [`Minute Jar ${version}`, userAgent, `${lines.length} recent errors`, ...lines].join('\n')
}

/** Report an error from app code. */
export function report(where: string, err: unknown): void {
  if (typeof window === 'undefined') return
  recordError(window.localStorage, where, err)
}

/** Catch everything that escapes (once per page). */
export function installErrorHooks(): void {
  window.addEventListener('error', (e) => report('unhandled', e.error ?? e.message))
  window.addEventListener('unhandledrejection', (e) => report('promise', e.reason))
}
