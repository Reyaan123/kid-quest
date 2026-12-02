/** HTML builders for the practice screen (kept separate from the practice flow). */
import { icon } from '../shared/art'
import { esc } from '../shared/dom'
import type { Question } from '../logic/types'
import { extraIcon, starRow } from './kidArt'
import { choiceFace, promptHtml, visualHtml } from './visuals'
import type { QuestOutcome } from './model'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

export function questionHtml(q: Question, canSpeak: boolean): string {
  const choices = q.choices
    .map((c, i) => {
      const face = choiceFace(c)
      const label = face.label ? ` aria-label="${esc(face.label)}"` : ''
      return `<button class="opt ${face.isShape ? 'opt--shape' : ''}" data-choice="${esc(c)}"${label} role="radio" aria-checked="false"><span class="opt-letter">${LETTERS[i] ?? ''}</span><span class="opt-text">${face.inner}</span></button>`
    })
    .join('')
  return `
    ${q.passage ? `<p class="passage">${esc(q.passage)}</p>` : ''}
    ${q.visual ? visualHtml(q.visual) : ''}
    <h2 class="prompt">${promptHtml(q.prompt)}</h2>
    ${canSpeak ? `<div class="hear-row"><button class="btn btn--soft btn--sm" data-hear>${extraIcon('speaker', 18)}Hear it</button></div>` : ''}
    <div class="opts" role="radiogroup" aria-label="Answers">${choices}</div>`
}

export function lessonIntroHtml(title: string, text: string, teacher: string): string {
  const paragraphs = text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${esc(p)}</p>`)
    .join('')
  return `
    <p class="tag">Read this first</p>
    <h2 class="lesson-title">${esc(title)}</h2>
    ${teacher ? `<p class="muted">Assigned by ${esc(teacher)}</p>` : ''}
    <div class="lesson-text">${paragraphs || '<p>Let’s see what you know.</p>'}</div>
    <button class="btn btn--primary btn--block" data-start>Start</button>`
}

export interface ResultCopy {
  readonly headline: string
  readonly detail: string
}

export function resultCopy(outcome: QuestOutcome, needed: number): ResultCopy {
  if (outcome.tooFast) {
    return { headline: 'Take your time', detail: 'Take your time — that was too fast to count.' }
  }
  if (outcome.unrewarded) {
    const headline = outcome.passed ? 'Nice work' : 'Almost there'
    return { headline, detail: 'You earned stars on this device. Connect to the internet to earn screen time.' }
  }
  if (outcome.rejected) {
    return { headline: 'Saved on this device', detail: 'We couldn’t save the reward. Ask a parent to check the app.' }
  }
  if (!outcome.passed) {
    return { headline: 'Almost there', detail: `You need ${needed} right to earn screen time. Try again.` }
  }
  if (outcome.queued) return { headline: 'Nice work', detail: 'Will sync when online. Your screen time arrives once you are connected.' }
  if (outcome.secondsAwarded > 0) {
    const detail = outcome.capped ? 'You reached today’s screen time limit, but you still earned stars.' : 'The Play tab is open.'
    return { headline: 'Nice work', detail }
  }
  return { headline: 'Nice work', detail: 'You reached today’s screen time limit, but you still earned stars.' }
}

const stat = (value: string, label: string) => `<div class="result-stat"><b>${value}</b><span>${label}</span></div>`

export function resultHtml(outcome: QuestOutcome, correct: number, total: number, needed: number): string {
  const copy = resultCopy(outcome, needed)
  const goPlay = outcome.passed && outcome.secondsAwarded > 0
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0
  const minutes = Math.round(outcome.secondsAwarded / 60)
  return `
    <div class="result-badge ${outcome.passed ? 'is-pass' : ''}">${icon(outcome.passed ? 'check' : 'spark', 32)}</div>
    <h2 class="prompt">${esc(copy.headline)}</h2>
    <div class="result-stars" role="img" aria-label="${outcome.stars} of 3 stars">${starRow(outcome.stars)}</div>
    <div class="result-stats">${stat(`${correct}/${total}`, 'Correct')}${stat(`${accuracy}%`, 'Accuracy')}${stat(outcome.queued ? 'Pending' : outcome.unrewarded || outcome.tooFast ? '0' : `+${minutes}`, 'Minutes earned')}</div>
    <p class="result-detail">${esc(copy.detail)}</p>
    ${outcome.queued ? `<p><span class="chip chip--warn">${extraIcon('cloud', 16)}Will sync when online</span></p>` : ''}
    <div class="result-actions">
      <button class="btn btn--outline" data-again>${outcome.passed ? 'Practice more' : 'Try again'}</button>
      <button class="btn btn--primary" data-next>${goPlay ? `${icon('game', 18)}Go to Play` : 'Done'}</button>
    </div>`
}
