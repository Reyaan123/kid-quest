import { describe, expect, it } from 'vitest'
import { groupBySubject, markFor, masteryRow, monogram, previewCard } from './visuals'

describe('visuals', () => {
  it('classifies results', () => {
    expect(markFor(4, 5, 4)).toBe('pass')
    expect(markFor(3, 5, 4)).toBe('close')
    expect(markFor(1, 5, 4)).toBe('miss')
    expect(markFor(0, 0, 4)).toBe('miss')
  })

  it('groups newest-first log by subject, oldest to newest, max 10', () => {
    const log = Array.from({ length: 12 }, (_, i) => ({ subject: 'math', correct: i === 0 ? 0 : 5, total: 5 }))
    const [g] = groupBySubject(log, 4)
    expect(g?.marks).toHaveLength(10)
    expect(g?.marks[9]).toBe('miss')
  })

  it('renders squares and escapes text', () => {
    const html = masteryRow({ subject: 'x', marks: ['pass', 'close'] }, '<b>Math</b>')
    expect(html).toContain('&lt;b&gt;Math')
    expect(html.match(/<i class="sq/g)).toHaveLength(10)
    expect(html).toContain('1/2')
  })

  it('renders monograms and previews safely', () => {
    expect(monogram('sam', 'dragon')).toContain('mono--blue')
    const p = previewCard({ title: '<i>', text: '', questions: [{ prompt: 'a', choices: ['x', 'y'], correct: 1 }] })
    expect(p).toContain('&lt;i&gt;')
    expect(p).toContain('is-correct')
  })
})
