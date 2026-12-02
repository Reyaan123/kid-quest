import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { contrast, parseColor, readBlock, resolveToken } from './contrast'

/** DESIGN.md Design v2 colour: every pair that may carry text or meaningful graphics, with its minimum ratio. */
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
    ['--primary', bg, TEXT],
    ['--jar-ink', bg, TEXT],
    ['--success', bg, TEXT],
    ['--danger', bg, TEXT],
  ]),
  ['--line-strong', '--surface', GRAPHIC],
  ['--line-strong', '--bg', GRAPHIC],
  ['--ink-2', '--primary-tint', TEXT],
  ['--ink-2', '--jar-tint', TEXT],
  ['--primary', '--primary-tint', TEXT],
  ['--on-primary', '--primary-fill', TEXT],
  ['--on-primary', '--primary-press', TEXT],
  ['--ink', '--primary-tint', TEXT],
  ['--ink', '--success-tint', TEXT],
  ['--ink', '--danger-tint', TEXT],
  ['--ink', '--jar-tint', TEXT],
  ['--ink', '--jar', TEXT],
  ['--jar-ink', '--jar-tint', TEXT],
  ['--success', '--success-tint', TEXT],
  ['--on-status', '--success', TEXT],
  ['--danger', '--danger-tint', TEXT],
  ['--on-status', '--danger', TEXT],
  ['#ffffff', '--danger-fill', TEXT],
  ['--math', '--surface', TEXT],
  ['--math', '--math-tint', TEXT],
  ['--words', '--surface', TEXT],
  ['--words', '--words-tint', TEXT],
  ['--reading', '--surface', TEXT],
  ['--reading', '--reading-tint', TEXT],
  ['--logic', '--surface', TEXT],
  ['--logic', '--logic-tint', TEXT],
  ...['math', 'words', 'reading', 'logic'].map((s): Pair => ['#ffffff', `--${s}-fill`, TEXT]),
  ...['teal', 'pink', 'slate', 'purple'].map((c): Pair => [`--play-${c}`, '--surface', GRAPHIC]),
  ...['blue', 'purple', 'teal', 'green', 'gold', 'red'].map((c): Pair => ['#ffffff', `--avatar-${c}`, TEXT]),
  ['--night-ink', '--night', TEXT],
  ['--night-ink-2', '--night', TEXT],
  ['--night-focus', '--night', GRAPHIC],
  ['--jar', '--night', GRAPHIC],
  ['--demo-ink', '--demo-bg', TEXT],
  ['--toast-ink', '--toast-bg', TEXT],
  ['--toast-action', '--toast-bg', TEXT],
]

const DARK_PAIRS: Pair[] = [
  ...['--bg', '--surface', '--sunken'].flatMap((bg): Pair[] => [
    ['--ink', bg, TEXT],
    ['--ink-2', bg, TEXT],
    ['--ink-3', bg, TEXT],
    ['--primary', bg, TEXT],
    ['--jar-ink', bg, TEXT],
    ['--success', bg, TEXT],
    ['--danger', bg, TEXT],
    ['--math', bg, TEXT],
    ['--words', bg, TEXT],
    ['--reading', bg, TEXT],
    ['--logic', bg, TEXT],
  ]),
  ['--line-strong', '--surface', GRAPHIC],
  ['--line-strong', '--bg', GRAPHIC],
  ['--primary', '--primary-tint', TEXT],
  ['--on-primary', '--primary-fill', TEXT],
  ['--on-primary', '--primary-press', TEXT],
  ['--jar-ink', '--jar-tint', TEXT],
  ['--success', '--success-tint', TEXT],
  ['--danger', '--danger-tint', TEXT],
  ['--on-status', '--success', TEXT],
  ['--on-status', '--danger', TEXT],
  ['#ffffff', '--danger-fill', TEXT],
  ['--ink', '--primary-tint', TEXT],
  ['--ink', '--jar-tint', TEXT],
  ['--ink-2', '--primary-tint', TEXT],
  ['--demo-ink', '--demo-bg', TEXT],
  ['--toast-ink', '--toast-bg', TEXT],
  ['--toast-action', '--toast-bg', TEXT],
]

describe('contrast helpers', () => {
  it('computes the WCAG ratio for black on white', () => {
    expect(contrast('#000', '#ffffff')).toBeCloseTo(21, 5)
  })

  it('parses rgba and rejects unknown formats', () => {
    expect(parseColor('rgba(21, 24, 28, 0.48)')).toEqual([21, 24, 28])
    expect(() => parseColor('tomato')).toThrow()
  })

  it('matches the ratio DESIGN.md publishes for label on cell (iOS black on white)', () => {
    expect(contrast(resolveToken(light, '--ink'), resolveToken(light, '--surface'))).toBeCloseTo(21, 1)
  })
})

describe('tokens.css light pairs meet Design v2 AA', () => {
  it.each(LIGHT_PAIRS)('%s on %s >= %s', (fg, bg, min) => {
    expect(contrast(color(light, fg), color(light, bg))).toBeGreaterThanOrEqual(min)
  })
})

describe('tokens.css dark pairs meet Design v2 AA', () => {
  it.each(DARK_PAIRS)('%s on %s >= %s', (fg, bg, min) => {
    expect(contrast(color(dark, fg), color(dark, bg))).toBeGreaterThanOrEqual(min)
  })

  it('keeps the forced-dark and system-dark blocks identical', () => {
    expect(darkMedia).toEqual(darkForced)
  })
})
