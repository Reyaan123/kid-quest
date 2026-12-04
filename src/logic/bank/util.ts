/** Small helpers shared by the bank generators. All take an injected RNG so sets are reproducible. */
import type { Rng } from '../types'

/** Integer in [min, max]. */
export function int(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1))
}

export function one<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new Error('Cannot pick from an empty list')
  return items[Math.floor(rng() * items.length)] as T
}

/** Fisher–Yates on a copy. */
export function mix<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = out[i] as T
    out[i] = out[j] as T
    out[j] = tmp
  }
  return out
}

/**
 * Fixed pool of 40 first names (PRODUCT 14.4): varied backgrounds, no famous people.
 * Stories avoid gendered pronouns where they can, so any name fits any role.
 */
export const NAMES: readonly string[] = [
  'Ana', 'Ben', 'Chen', 'Dara', 'Eli', 'Femi', 'Gus', 'Hana', 'Ivan', 'Jada',
  'Kofi', 'Lena', 'Mateo', 'Nia', 'Omar', 'Priya', 'Quinn', 'Rosa', 'Sami', 'Tomas',
  'Uma', 'Vik', 'Wren', 'Xavi', 'Yara', 'Zane', 'Aiko', 'Bilal', 'Cora', 'Dev',
  'Esme', 'Finn', 'Gita', 'Hugo', 'Isla', 'Jonah', 'Kira', 'Leo', 'Maya', 'Noor',
]

export const name = (rng: Rng): string => one(rng, NAMES)

/** Two different names. */
export function twoNames(rng: Rng): [string, string] {
  const a = name(rng)
  let b = name(rng)
  for (let guard = 0; b === a && guard < 10; guard++) b = name(rng)
  return [a, b === a ? (NAMES[(NAMES.indexOf(a) + 1) % NAMES.length] as string) : b]
}

/** Text used for minus, times and divide in prompts (DESIGN 4.2). */
export const MINUS = '−'
export const TIMES = '×'
export const DIVIDE = '÷'

/** "1 ten", "2 tens": the count with a correctly pluralised noun. */
export const plural = (n: number, noun: string, many = `${noun}s`): string => `${n} ${n === 1 ? noun : many}`
/** "is" or "are" to match a count. */
export const isAre = (n: number): string => (n === 1 ? 'is' : 'are')
/** "fills" or "fill" to match a count ("1 more fills the frame", "2 more fill it"). */
export const verbS = (n: number, verb: string): string => (n === 1 ? `${verb}s` : verb)
