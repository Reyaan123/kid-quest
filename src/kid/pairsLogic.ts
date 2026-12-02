/** Pairs and Toggle rules (K7.1, K7.2), pure so they can be tested. */
import type { Rng } from '../logic/types'
import { mix } from '../logic/bank/util'

export interface PairsSize {
  readonly key: string
  readonly cols: number
  readonly rows: number
  readonly pairs: number
}

/** K–1 gets a 3 × 4 board (6 pairs); everyone else 4 × 4 (8 pairs). */
export function pairsSize(band: 1 | 2 | 3): PairsSize {
  return band === 1 ? { key: '3x4', cols: 3, rows: 4, pairs: 6 } : { key: '4x4', cols: 4, rows: 4, pairs: 8 }
}

/** Face indices (0..7) for a shuffled board: each face appears twice. */
export function dealPairs(rng: Rng, pairs: number): number[] {
  const faces = mix(rng, [0, 1, 2, 3, 4, 5, 6, 7]).slice(0, pairs)
  return mix(rng, [...faces, ...faces])
}

export interface ToggleSpec {
  readonly size: number
  readonly minPresses: number
  readonly maxPresses: number
}

export function toggleSpec(level: number): ToggleSpec {
  if (level <= 5) return { size: 3, minPresses: 2, maxPresses: 4 }
  if (level <= 15) return { size: 4, minPresses: 4, maxPresses: 7 }
  return { size: 5, minPresses: 6, maxPresses: 10 }
}

/** Flip cell i and its four neighbours. Returns a new board. */
export function press(board: readonly boolean[], i: number, size: number): boolean[] {
  const next = [...board]
  const r = Math.floor(i / size)
  const c = i % size
  const cells = [
    [r, c],
    [r - 1, c],
    [r + 1, c],
    [r, c - 1],
    [r, c + 1],
  ]
  for (const [y, x] of cells) {
    if (y === undefined || x === undefined || y < 0 || x < 0 || y >= size || x >= size) continue
    const k = y * size + x
    next[k] = !next[k]
  }
  return next
}

export const solved = (board: readonly boolean[]): boolean => board.every((on) => !on)

/** Apply k distinct random presses to a solved board, so it is always solvable (in at most k taps). */
export function toggleBoard(rng: Rng, level: number): boolean[] {
  const spec = toggleSpec(level)
  const cells = spec.size * spec.size
  for (let guard = 0; guard < 20; guard++) {
    const k = spec.minPresses + Math.floor(rng() * (spec.maxPresses - spec.minPresses + 1))
    let board = Array.from({ length: cells }, () => false)
    for (const i of mix(rng, Array.from({ length: cells }, (_, n) => n)).slice(0, k)) board = press(board, i, spec.size)
    if (!solved(board)) return board
  }
  return press(Array.from({ length: cells }, () => false), 0, spec.size)
}
