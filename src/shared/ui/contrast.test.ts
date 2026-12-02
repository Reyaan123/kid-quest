import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { contrast, parseColor, readBlock, resolveToken } from './contrast'

/** DESIGN.md 5.3: every pair that may carry text or meaningful graphics, with its minimum ratio. */
const TEXT = 4.5
const GRAPHIC = 3

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8')
const light = readBlock(css, ':root')
const darkForced = readBlock(css, ":root[data-theme='dark']")
const darkMedia = readBlock(css, ":root[data-app='parent']:not([data-theme='light'])")
const dark = { ...light, ...darkForced }

type Pair = readonly [fg: string, bg: string, min: number]

function color(tokens: Record<string, string>, ref: string): string {
  return ref.startsWith('--') ? resolveToken(tokens, ref) : ref
}

const LIGHT_PAIRS: Pair[] = [
  ...['--surface', '--bg', '--sunken'].flatMap((bg): Pair[] => [
    ['--ink', bg, TEXT],
    ['--ink-2', bg, TEXT],
    ['--ink-3', bg, TEXT],
    ['--line-strong', bg, GRAPHIC],
    ['--primary', bg, TEXT],
  ]),
  ['--ink-2', '--primary-tint', TEXT],
  ['--ink-2', '--jar-tint', TEXT],
  ['--line-strong', '--primary-tint', GRAPHIC],
  ['--primary', '--primary-tint', TEXT],
  ['--on-primary', '--primary', TEXT],
  ['--on-primary', '--primary-press', TEXT],
  ['--ink', '--primary-tint', TEXT],
  ['--ink', '--success-tint', TEXT],
  ['--ink', '--danger-tint', TEXT],
  ['--ink', '--jar-tint', TEXT],
  ['--ink', '--jar', TEXT],
  ['--jar-ink', '--surface', TEXT],
  ['--jar-ink', '--bg', TEXT],
  ['--jar-ink', '--jar-tint', TEXT],
  ['--jar-edge', '--surface', GRAPHIC],
  ['--success', '--surface', TEXT],
  ['--success', '--bg', TEXT],
  ['--success', '--success-tint', TEXT],
  ['--on-status', '--success', TEXT],
  ['--danger', '--surface', TEXT],
  ['--danger', '--bg', TEXT],
  ['--danger', '--danger-tint', TEXT],
  ['--on-status', '--danger', TEXT],
  ['--reading', '--surface', TEXT],
  ['--reading', '--reading-tint', TEXT],
  ['--logic', '--surface', TEXT],
  ['--logic', '--logic-tint', TEXT],
  ['--words', '--words-tint', TEXT],
  ['--math', '--math-tint', TEXT],
  ...['blue', 'purple', 'teal', 'green', 'gold', 'red'].map((c): Pair => ['#ffffff', `--avatar-${c}`, TEXT]),
  ['--night-ink', '--night', TEXT],
  ['--night-ink-2', '--night', TEXT],
  ['--night-focus', '--night', GRAPHIC],
  ['--jar', '--night', GRAPHIC],
  ['--demo-ink', '--demo-bg', TEXT],
  ['--toast-ink', '--toast-bg', TEXT],
]

const DARK_PAIRS: Pair[] = [
  ...['--bg', '--surface', '--sunken'].flatMap((bg): Pair[] => [
    ['--ink', bg, TEXT],
    ['--ink-2', bg, TEXT],
    ['--ink-3', bg, TEXT],
    ['--primary', bg, TEXT],
  ]),
  ['--line-strong', '--surface', GRAPHIC],
  ['--line-strong', '--bg', GRAPHIC],
  ['--primary', '--primary-tint', TEXT],
  ['--on-primary', '--primary', TEXT],
  ['--on-primary', '--primary-press', TEXT],
  ['--jar-ink', '--surface', TEXT],
  ['--jar-ink', '--jar-tint', TEXT],
  ['--success', '--surface', TEXT],
  ['--success', '--success-tint', TEXT],
  ['--danger', '--surface', TEXT],
  ['--danger', '--danger-tint', TEXT],
  ['--on-status', '--success', TEXT],
  ['--on-status', '--danger', TEXT],
  ['--ink', '--primary-tint', TEXT],
  ['--ink', '--jar-tint', TEXT],
  ['--ink-2', '--primary-tint', TEXT],
  ['--demo-ink', '--demo-bg', TEXT],
  ['--toast-ink', '--toast-bg', TEXT],
]

describe('contrast helpers', () => {
  it('computes the WCAG ratio for black on white', () => {
    expect(contrast('#000', '#ffffff')).toBeCloseTo(21, 5)
  })

  it('parses rgba and rejects unknown formats', () => {
    expect(parseColor('rgba(21, 24, 28, 0.48)')).toEqual([21, 24, 28])
    expect(() => parseColor('tomato')).toThrow()
  })

  it('matches the ratio DESIGN.md publishes for ink on surface', () => {
    expect(contrast(resolveToken(light, '--ink'), resolveToken(light, '--surface'))).toBeCloseTo(17.81, 1)
  })
})

describe('tokens.css light pairs meet DESIGN 5.3', () => {
  it.each(LIGHT_PAIRS)('%s on %s >= %s', (fg, bg, min) => {
    expect(contrast(color(light, fg), color(light, bg))).toBeGreaterThanOrEqual(min)
  })
})

describe('tokens.css dark pairs meet DESIGN 5.3', () => {
  it.each(DARK_PAIRS)('%s on %s >= %s', (fg, bg, min) => {
    expect(contrast(color(dark, fg), color(dark, bg))).toBeGreaterThanOrEqual(min)
  })

  it('keeps the forced-dark and system-dark blocks identical', () => {
    expect(darkMedia).toEqual(darkForced)
  })
})
