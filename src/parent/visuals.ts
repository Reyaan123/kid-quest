/** Pure presentational helpers for the Grown-ups app (markup strings only). All dynamic text goes through esc(). */
import { esc } from '../shared/dom'
import { asAccent, initials } from './format'

/** Colored monogram circle used as a student avatar. */
export function monogram(name: string, accent: string, size: 'sm' | 'md' | 'lg' = 'md'): string {
  return `<span class="mono mono--${asAccent(accent)} mono--${size}" aria-hidden="true">${esc(initials(name))}</span>`
}

export interface StatTile {
  readonly label: string
  readonly value: string
  readonly hint?: string
}

export function statRow(tiles: readonly StatTile[]): string {
  return `<div class="stat-row">${tiles
    .map((t) => `<div class="stat-tile"><span class="stat-label">${esc(t.label)}</span><b class="num">${esc(t.value)}</b>${
      t.hint ? `<span class="stat-hint">${esc(t.hint)}</span>` : ''}</div>`)
    .join('')}</div>`
}

export type Mark = 'pass' | 'close' | 'miss'

/** Classify one quest result: passed, close (at least half right) or missed. */
export function markFor(correct: number, total: number, passMark: number): Mark {
  if (total > 0 && correct >= Math.min(passMark, total)) return 'pass'
  return total > 0 && correct * 2 >= total ? 'close' : 'miss'
}

export interface SubjectRun {
  readonly subject: string
  readonly marks: readonly Mark[]
}

/** Group quest results (newest first) by subject, keeping the 10 most recent marks, oldest to newest. */
export function groupBySubject(
  log: readonly { subject: string; correct: number; total: number }[],
  passMark: number,
): SubjectRun[] {
  const map = new Map<string, Mark[]>()
  for (const q of log) {
    const marks = map.get(q.subject) ?? []
    if (marks.length < 10) marks.push(markFor(q.correct, q.total, passMark))
    map.set(q.subject, marks)
  }
  return [...map].map(([subject, marks]) => ({ subject, marks: [...marks].reverse() }))
}

const MARK_LABEL: Record<Mark, string> = { pass: 'passed', close: 'close', miss: 'not passed' }

export function masteryRow(run: SubjectRun, label: string): string {
  const passed = run.marks.filter((m) => m === 'pass').length
  const squares = Array.from({ length: 10 }, (_, i) => {
    const m = run.marks[i - (10 - run.marks.length)]
    return `<i class="sq ${m ? `sq--${m}` : ''}" title="${m ? MARK_LABEL[m] : 'not attempted'}"></i>`
  }).join('')
  return `<div class="mastery-row"><span class="mastery-name">${esc(label)}</span>
    <span class="squares" role="img" aria-label="${passed} of ${run.marks.length} recent quests passed">${squares}</span>
    <span class="mastery-count num">${passed}/${run.marks.length}</span></div>`
}

export function emptyState(title: string, text: string, action = ''): string {
  return `<div class="empty-state"><h2>${esc(title)}</h2><p class="muted">${esc(text)}</p>${action}</div>`
}

export interface PreviewDraft {
  readonly title: string
  readonly text: string
  readonly questions: readonly { prompt: string; choices: readonly string[]; correct: number }[]
}

/** Live "student preview" card for the lesson builder. */
export function previewCard(d: PreviewDraft): string {
  const q = d.questions[0]
  const choices = q
    ? q.choices.map((c, i) => `<li class="pv-choice${i === q.correct ? ' is-correct' : ''}">${esc(c || `Answer ${i + 1}`)}</li>`).join('')
    : ''
  return `<div class="pv-label">Student preview</div>
    <h3 class="pv-title">${esc(d.title || 'Untitled lesson')}</h3>
    ${d.text.trim() ? `<p class="pv-text">${esc(d.text.trim().slice(0, 220))}${d.text.trim().length > 220 ? '...' : ''}</p>` : '<p class="muted small">The reading text appears here.</p>'}
    ${q ? `<div class="pv-q"><div class="muted small">Question 1 of ${d.questions.length}</div><p class="pv-prompt">${esc(q.prompt || 'Your question appears here.')}</p><ul class="pv-choices">${choices}</ul></div>`
      : '<p class="muted small">Add a question to see how it looks.</p>'}`
}
