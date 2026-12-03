/**
 * Level rules that can't be gamed (round-1 critique, UX 6).
 *
 * The old rule (≥ 90% in one set to go up, < 60% to go down) let a child miss exactly one
 * question per 5-question set and stay on level 1 forever at full pay, and drop a level with one
 * deliberately failed set. Now:
 * - Up: the last 10 answers since the last move are at least 80% right. Missing one per set
 *   (4 of 5) still climbs after two sets.
 * - Down: the last 10 answers since the last move are at most 50% right AND the last two
 *   finished sets were both under 60%. One bad (or thrown) set never drops a level.
 * - Floor: the level never drops more than one below the best level reached in this band, and
 *   never below level 1 of the parent's grade band (the band's content is the floor).
 * - An abandoned set never moves the level (its questions still count as seen elsewhere).
 */
import type { Level } from './math1'

export const ROLLING_WINDOW = 10
export const UP_RATE = 0.8
export const DOWN_RATE = 0.5
export const FAIL_SET_RATE = 0.6
export const RECENT_SET_SCORES = 5

export interface LevelState {
  readonly level: Level
  /** Best level reached in the current band. */
  readonly peak: Level
  /** Right/wrong for each answer since the last level change, newest last (≤ ROLLING_WINDOW). */
  readonly sinceMove: readonly boolean[]
  /** Score (0–1) of each recent finished set, newest last (≤ RECENT_SET_SCORES). */
  readonly setScores: readonly number[]
}

export const START_LEVEL: LevelState = { level: 1, peak: 1, sinceMove: [], setScores: [] }

/** Lowest level the child can be moved down to. */
export const levelFloor = (peak: Level): Level => Math.max(1, peak - 1) as Level

const rate = (oks: readonly boolean[]): number => (oks.length === 0 ? 0 : oks.filter(Boolean).length / oks.length)

/** Fold one finished set into the level state. `oks` is right/wrong per question, in order. */
export function adaptLevel(state: LevelState, oks: readonly boolean[]): LevelState {
  if (oks.length === 0) return state
  const sinceMove = [...state.sinceMove, ...oks].slice(-ROLLING_WINDOW)
  const setScores = [...state.setScores, rate(oks)].slice(-RECENT_SET_SCORES)
  const full = sinceMove.length >= ROLLING_WINDOW
  if (full && rate(sinceMove) >= UP_RATE && state.level < 3) {
    const level = (state.level + 1) as Level
    return { level, peak: Math.max(state.peak, level) as Level, sinceMove: [], setScores }
  }
  const lastTwoFailed = setScores.length >= 2 && setScores.slice(-2).every((s) => s < FAIL_SET_RATE)
  if (full && rate(sinceMove) <= DOWN_RATE && lastTwoFailed && state.level > levelFloor(state.peak)) {
    return { level: (state.level - 1) as Level, peak: state.peak, sinceMove: [], setScores }
  }
  return { ...state, sinceMove, setScores }
}
