import { describe, expect, it } from 'vitest'
import { seededRng } from '../logic/testing'
import { dealPairs, pairsSize, press, solved, toggleBoard, toggleSpec } from './pairsLogic'

describe('pairs', () => {
  it('uses a 3 × 4 board for K–1 and 4 × 4 otherwise', () => {
    expect(pairsSize(1)).toMatchObject({ cols: 3, rows: 4, pairs: 6 })
    expect(pairsSize(3)).toMatchObject({ cols: 4, rows: 4, pairs: 8 })
  })
  it('deals every face exactly twice', () => {
    const board = dealPairs(seededRng(1), 8)
    expect(board).toHaveLength(16)
    for (const f of new Set(board)) expect(board.filter((x) => x === f)).toHaveLength(2)
  })
})

describe('toggle', () => {
  it('grows the board with the level', () => {
    expect(toggleSpec(1).size).toBe(3)
    expect(toggleSpec(8).size).toBe(3)
    expect(toggleSpec(9).size).toBe(4)
    expect(toggleSpec(21).size).toBe(5)
  })
  it('a press flips the cell and its neighbours only', () => {
    const b = press(Array(9).fill(false), 4, 3)
    expect(b).toEqual([false, true, false, true, true, true, false, true, false])
    expect(press(Array(9).fill(false), 0, 3).filter(Boolean)).toHaveLength(3)
  })
  it('boards are never already solved and are always solvable', () => {
    const rng = seededRng(5)
    for (const level of [1, 3, 8, 20]) {
      const board = toggleBoard(rng, level)
      expect(solved(board)).toBe(false)
      // Brute force on 3 × 3 (512 press sets) proves solvability.
      if (toggleSpec(level).size === 3) {
        let found = false
        for (let mask = 0; mask < 512 && !found; mask++) {
          let b = board
          for (let i = 0; i < 9; i++) if (mask & (1 << i)) b = press(b, i, 3)
          found = solved(b)
        }
        expect(found).toBe(true)
      }
    }
  })
})
