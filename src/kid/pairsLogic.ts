/** Pairs and Toggle rules (K7.1, K7.2), pure so they can be tested. */
import type { Rng } from '../logic/types'
import { mix } from '../logic/bank/util'

export interface PairsSize {
  readonly key: string
  readonly cols: number
  readonly rows: number
  readonly pairs: number
  /** Short name for the size picker. */
  readonly label: string
}

const SIZES: Readonly<Record<'small' | 'medium' | 'large' | 'xl', PairsSize>> = {
  small: { key: '3x4', cols: 3, rows: 4, pairs: 6, label: '12 cards' },
  medium: { key: '4x4', cols: 4, rows: 4, pairs: 8, label: '16 cards' },
  large: { key: '4x5', cols: 4, rows: 5, pairs: 10, label: '20 cards' },
  xl: { key: '5x6', cols: 5, rows: 6, pairs: 15, label: '30 cards' },
}

/** Board sizes a child can pick, smallest first (child critique 20: room to grow). */
export function pairsSizes(band: 1 | 2 | 3): PairsSize[] {
  return band === 1 ? [SIZES.small, SIZES.medium, SIZES.large] : [SIZES.medium, SIZES.large, SIZES.xl]
}

/** The default board: K–1 gets 3 × 4 (6 pairs); everyone else 4 × 4 (8 pairs). */
export function pairsSize(band: 1 | 2 | 3): PairsSize {
  return pairsSizes(band)[0] as PairsSize
}

/** Face indices for a shuffled board: `pairs` faces from 0..faces-1, each appearing twice. */
export function dealPairs(rng: Rng, pairs: number, faces = 15): number[] {
  const chosen = mix(rng, Array.from({ length: Math.max(pairs, faces) }, (_, i) => i)).slice(0, pairs)
  return mix(rng, [...chosen, ...chosen])
}

export interface ToggleSpec {
  readonly size: number
  readonly minPresses: number
  readonly maxPresses: number
}

/** 3 × 3 for the first 8 levels, then 4 × 4 with few moves, 5 × 5 only from level 21 (child critique 19). */
export function toggleSpec(level: number): ToggleSpec {
  if (level <= 3) return { size: 3, minPresses: 1, maxPresses: 2 }
  if (level <= 8) return { size: 3, minPresses: 2, maxPresses: 4 }
  if (level <= 20) return { size: 4, minPresses: 3, maxPresses: 5 }
  return { size: 5, minPresses: 4, maxPresses: 7 }
}

/** The cells a press flips: itself and its four neighbours. */
export function pressCells(i: number, size: number): number[] {
  const r = Math.floor(i / size)
  const c = i % size
  return [
    [r, c],
    [r - 1, c],
    [r + 1, c],
    [r, c - 1],
    [r, c + 1],
  ]
    .filter(([y, x]) => y !== undefined && x !== undefined && y >= 0 && x >= 0 && y < size && x < size)
    .map(([y, x]) => (y as number) * size + (x as number))
}

/** Flip cell i and its four neighbours. Returns a new board. */
export function press(board: readonly boolean[], i: number, size: number): boolean[] {
  const next = [...board]
  for (const k of pressCells(i, size)) next[k] = !next[k]
  return next
}

export const solved = (board: readonly boolean[]): boolean => board.every((on) => !on)

export interface ToggleDeal {
  readonly board: boolean[]
  /** Cells that solve it (pressing each once, in any order). Its length is the "fewest taps" target. */
  readonly solution: number[]
}

/** Apply k distinct random presses to a solved board, so it is always solvable in exactly those k taps. */
export function dealToggle(rng: Rng, level: number): ToggleDeal {
  const spec = toggleSpec(level)
  const cells = spec.size * spec.size
  for (let guard = 0; guard < 20; guard++) {
    const k = spec.minPresses + Math.floor(rng() * (spec.maxPresses - spec.minPresses + 1))
    const presses = mix(rng, Array.from({ length: cells }, (_, n) => n)).slice(0, k)
    let board = Array.from({ length: cells }, () => false)
    for (const i of presses) board = press(board, i, spec.size)
    if (!solved(board)) return { board, solution: [...presses].sort((a, b) => a - b) }
  }
  return { board: press(Array.from({ length: cells }, () => false), 0, spec.size), solution: [0] }
}

/** Kept for callers that only need the board. */
export function toggleBoard(rng: Rng, level: number): boolean[] {
  return dealToggle(rng, level).board
}

/**
 * The presses still needed after the child's own taps: each tap toggles that cell in or out of the
 * solution (presses commute and pressing twice cancels). The first one is the hint.
 */
export function remainingPresses(solution: readonly number[], taps: readonly number[]): number[] {
  const need = new Set(solution)
  for (const t of taps) {
    if (need.has(t)) need.delete(t)
    else need.add(t)
  }
  return [...need].sort((a, b) => a - b)
}
