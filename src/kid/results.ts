/**
 * Results (K4, DESIGN 15.6): the score, one honest outcome line, the jar filling by exactly the
 * minutes granted, the streak row, and Go play / Do another set.
 */
import type { Question } from '../logic/types'
import { esc, find, html } from '../shared/dom'
import { Check, ChevronDown, icon, X } from '../shared/icons'
import { sound } from '../shared/sound'
import { animateJar, button, jar, streakRow } from '../shared/ui'
import { goLearn, goPlay, type App, type QuestSource } from './app'
import type { QuestDetail } from './cache'
import { minutesText } from './copy'
import { mountFrame } from './frame'
import type { QuestOutcome } from './model'
import { subjectLine } from './practiceView'

export interface SetSummary {
  readonly source: QuestSource
  readonly lessonTitle: string | null
  readonly questions: readonly Question[]
  readonly detail: readonly QuestDetail[]
  readonly correct: number
  readonly total: number
  readonly balanceBefore: number
}

/** DESIGN 3.4 results lines. Never mentions minutes that weren't granted. */
export function outcomeLine(o: QuestOutcome | null, correct: number, total: number, passMark: number, cap: number): string {
  if (!o) return 'This set couldn’t be saved, so it didn’t add minutes.'
  if (o.tooFast) return 'That was too quick to count. Take your time and try another set.'
  if (o.unrewarded) return 'This set was practice only, so it doesn’t add minutes.'
  if (o.rejected) return 'This set couldn’t be saved, so it didn’t add minutes.'
  if (!o.passed) return `You need ${Math.min(passMark, total)} right to add minutes. Have another go.`
  if (o.queued) return 'That’s a pass. Your minutes will be added when this device is online again.'
  const added = Math.floor(o.secondsAwarded / 60)
  if (o.capped && added > 0) return `That’s a pass. ${minutesText(added)} added. That’s today’s ${cap}-minute limit.`
  if (o.capped || added === 0) return `That’s a pass. Today’s ${cap} minutes are already earned, so this one doesn’t add any. It counts for your streak.`
  return `${correct === total ? 'Every one right.' : 'That’s a pass.'} ${minutesText(added)} added to your jar.`
}

function answersList(s: SetSummary): string {
  const rows = s.detail
    .map((d, i) => {
      const q = s.questions[i]
      const mark = d.ok ? `<span class="kid-mark kid-mark--right">${icon(Check, { size: 16, label: 'Right' })}</span>` : `<span class="kid-mark kid-mark--wrong">${icon(X, { size: 16, label: 'Wrong' })}</span>`
      const picked = d.ok ? `You picked ${d.a}` : `You picked ${d.a} · Answer ${d.c}`
      return `<li class="kid-answer">${mark}<div><p class="k-body">${esc(q?.prompt ?? d.q)}</p><p class="k-small ink-2">${esc(picked)}</p></div></li>`
    })
    .join('')
  return `
    <details class="kid-details kid-answers">
      <summary class="kid-details__summary"><span>See my answers</span>${icon(ChevronDown, { size: 20 })}</summary>
      <ol class="kid-answers__list" role="list">${rows}</ol>
    </details>`
}

export interface ResultsHandle {
  settle(outcome: QuestOutcome | null): void
  cleanup(): void
}

export function renderResults(app: App, s: SetSummary): ResultsHandle {
  const m = app.store.model()
  const cap = m.settings.dailyMaxMinutes
  const view = html(`
    <div class="kid-results">
      ${subjectLine(s.source, s.lessonTitle)}
      <h1 class="k-title-lg tnum" tabindex="-1">${s.correct} of ${s.total} right</h1>
      <p class="k-body kid-results__line" role="status" data-line>Saving…</p>
      <div class="kid-results__jar" data-jar>${jar({ balance: s.balanceBefore / 60, cap, size: 'results', seconds: s.balanceBefore })}</div>
      <div class="kid-results__streak" data-streak></div>
      <div class="btn-stack kid-results__actions" data-actions hidden></div>
      ${answersList(s)}
    </div>`)
  const { cleanup } = mountFrame(app, view, { pageClass: 'kid-page--narrow' })
  find<HTMLElement>(view, 'h1').focus({ preventScroll: true })
  const abort = new AbortController()
  // Saving can take up to 4 s; after that the store settles for "saved, will sync".
  const slow = window.setTimeout(() => {
    const line = view.querySelector('[data-line]')
    if (line && line.textContent === 'Saving…') line.textContent = 'Saving… This is taking a moment.'
  }, 4000)

  const actions = () => {
    const now = app.store.model()
    const canGo = now.playState.canPlay && now.balanceSeconds > 0
    const again = { label: 'Do another set', size: 'L' as const, block: true, attrs: { 'data-again': '' } }
    const markup = canGo
      ? button({ ...again, label: 'Go play', variant: 'primary', attrs: { 'data-go': '' } }) + button({ ...again, variant: 'secondary' })
      : button({ ...again, variant: 'primary' }) + button({ label: 'Back to practice', variant: 'secondary', size: 'L', block: true, attrs: { 'data-back': '' } })
    const box = find(view, '[data-actions]')
    box.innerHTML = markup
    box.hidden = false
    box.querySelector('[data-go]')?.addEventListener('click', () => goPlay(app))
    box.querySelector('[data-again]')?.addEventListener('click', () => app.go({ name: 'practice', source: s.source }))
    box.querySelector('[data-back]')?.addEventListener('click', () => goLearn(app))
  }

  const fill = (outcome: QuestOutcome) => {
    const after = app.store.model().balanceSeconds
    const added = Math.floor(outcome.secondsAwarded / 60)
    if (added <= 0 || after <= s.balanceBefore) return
    const jarEl = find(view, '[data-jar]')
    const from = Math.floor(s.balanceBefore / 60)
    const to = Math.floor(after / 60)
    const number = jarEl.querySelector<HTMLElement>('[data-jar-number]')
    void animateJar(jarEl, {
      from,
      to,
      cap,
      signal: abort.signal,
      onTick: (i) => sound.tick(i),
      onFrame: (minutes) => {
        if (number) number.textContent = minutes >= to ? String(to) : `${from} → ${minutes}`
      },
    })
  }

  return {
    settle(outcome) {
      window.clearTimeout(slow)
      const now = app.store.model()
      find(view, '[data-line]').textContent = outcomeLine(outcome, s.correct, s.total, now.settings.passMark, cap)
      find(view, '[data-streak]').innerHTML = now.streakWeek.length ? `<p class="k-row">${now.streakDays === 1 ? '1 day in a row' : `${now.streakDays} days in a row`}</p>${streakRow(now.streakDays, [...now.streakWeek], now.settings.difficulty === 1)}` : ''
      if (outcome?.passed && !outcome.tooFast && !outcome.rejected) sound.play('pass')
      else sound.play('noPass')
      if (outcome) fill(outcome)
      actions()
    },
    cleanup() {
      window.clearTimeout(slow)
      abort.abort()
      cleanup()
    },
  }
}
