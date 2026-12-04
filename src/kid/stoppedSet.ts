/**
 * The practice set that is open right now, kept in localStorage while it runs. If the app is closed or
 * reloaded mid-set, the next launch counts it as left (its questions are "seen", the unanswered ones
 * come back first), so reloading can't re-roll a hard set into an easier one (child critique 6, 28).
 * Tiny on purpose: it is in the first load; the memory logic itself is loaded lazily.
 */
/** The parts of Storage this module uses. */
export interface SetStorage {
  getItem(key: string): string | null
  removeItem(key: string): void
}

export const activeSetKey = (childId: string): string => `mj.activeSet.${childId}`

/** Marks sets saved by this page load, so launch-time settling never touches a set running right now. */
export const PAGE_TOKEN = Math.random().toString(36).slice(2, 12)

export function hasStoppedSet(storage: SetStorage, childId: string): boolean {
  try {
    return storage.getItem(activeSetKey(childId)) !== null
  } catch {
    return false
  }
}

export function clearActiveSet(storage: SetStorage, childId: string): void {
  try {
    storage.removeItem(activeSetKey(childId))
  } catch {
    /* blocked storage: nothing was saved either */
  }
}

/** The page token of the tab that saved the open set, or null. */
export function activeSetOwner(storage: SetStorage, childId: string): string | null {
  try {
    const raw: unknown = JSON.parse(storage.getItem(activeSetKey(childId)) ?? 'null')
    const owner = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).owner : null
    return typeof owner === 'string' ? owner : null
  } catch {
    return null
  }
}
