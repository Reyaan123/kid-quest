/** Local game memory (K7): Pairs best score per board size, Toggle level. Per device, per child. */
import { clampInt, isRecord } from '../logic/sanitize'

export interface GameMemory {
  /** Fewest moves per board size key ("3x4", "4x4"). */
  readonly pairsBest: Readonly<Record<string, number>>
  readonly toggleLevel: number
}

const EMPTY: GameMemory = { pairsBest: {}, toggleLevel: 1 }
const key = (childId: string): string => `mj.games.${childId}`

export function loadGames(childId: string): GameMemory {
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(key(childId)) ?? 'null')
    if (!isRecord(raw)) return EMPTY
    const best = isRecord(raw.pairsBest) ? raw.pairsBest : {}
    const pairsBest = Object.fromEntries(Object.entries(best).filter(([k]) => /^\dx\d$/.test(k)).map(([k, v]) => [k, clampInt(v, 1, 999, 999)]))
    return { pairsBest, toggleLevel: clampInt(raw.toggleLevel, 1, 999, 1) }
  } catch {
    return EMPTY
  }
}

export function saveGames(childId: string, change: (m: GameMemory) => GameMemory): GameMemory {
  const next = change(loadGames(childId))
  try {
    window.localStorage.setItem(key(childId), JSON.stringify(next))
  } catch {
    /* private mode: scores last for this visit */
  }
  return next
}
