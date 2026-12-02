import { describe, expect, it } from 'vitest'
import { makeMath, makePattern, makeSpelling } from '../logic/questions'
import { seededRng } from '../logic/testing'
import { describeVisual, parseShapeToken, parseVisual, splitBlank } from './tokens'
import { choiceFace, promptHtml, visualHtml } from './visuals'

describe('parseVisual', () => {
  it('parses dot sums with operators', () => {
    expect(parseVisual('dots:2 + dots:3')).toEqual([
      { kind: 'dots', count: 2 },
      { kind: 'op', text: '+' },
      { kind: 'dots', count: 3 },
    ])
  })

  it('parses shape patterns with a trailing blank', () => {
    const items = parseVisual('shape:circle:orange shape:square:sky ?')
    expect(items[0]).toEqual({ kind: 'shape', shape: 'circle', color: 'orange' })
    expect(items[2]).toEqual({ kind: 'blank' })
  })

  it('parses number sequences into tiles', () => {
    expect(parseVisual('2 4 6 8 ?').map((i) => i.kind)).toEqual(['num', 'num', 'num', 'num', 'blank'])
  })

  it('caps huge dot counts', () => {
    expect(parseVisual('dots:999')[0]).toEqual({ kind: 'dots', count: 20 })
  })

  it('treats unknown shapes and colours as plain text', () => {
    expect(parseShapeToken('shape:hexagon:orange')).toBeNull()
    expect(parseShapeToken('shape:circle:pink')).toBeNull()
    expect(parseVisual('shape:circle:pink')[0]).toEqual({ kind: 'num', text: 'shape:circle:pink' })
  })

  it('describes visuals for screen readers', () => {
    expect(describeVisual(parseVisual('dots:1 + dots:3'))).toBe('1 dot, plus, 3 dots')
    expect(describeVisual(parseVisual('shape:circle:sun ?'))).toBe('yellow circle, what comes next')
  })
})

describe('rendering', () => {
  it('shows shape choices with a spoken colour', () => {
    const face = choiceFace('shape:circle:orange')
    expect(face.isShape).toBe(true)
    expect(face.label).toBe('orange circle')
    expect(face.inner).toContain('<svg')
  })

  it('escapes text choices', () => {
    expect(choiceFace('<b>x</b>').inner).toBe('&lt;b&gt;x&lt;/b&gt;')
  })

  it('renders the blank as a gap and escapes teacher text', () => {
    const html = promptHtml('The <i>sun</i> is _____ today')
    expect(html).toContain('class="gap"')
    expect(html).toContain('&lt;i&gt;sun&lt;/i&gt;')
    expect(html).not.toContain('<i>')
    expect(splitBlank('a _____ b')).toEqual(['a ', ' b'])
  })

  it('escapes visual text it does not recognise', () => {
    expect(visualHtml('<script>')).not.toContain('<script>')
  })

  it('renders every visual the question generators emit', () => {
    const rng = seededRng(7)
    for (const level of [1, 2, 3] as const) {
      for (let i = 0; i < 30; i++) {
        for (const q of [makeMath(rng, level), makePattern(rng, level), makeSpelling(rng)]) {
          if (q.visual) expect(visualHtml(q.visual)).toContain('class="visual"')
          for (const c of q.choices) expect(choiceFace(c).inner.length).toBeGreaterThan(0)
        }
      }
    }
  })
})
